'use strict';

/**
 * Layanan penjadwalan (Critical Path Method).
 * Murni perhitungan: tidak menyentuh database.
 *
 * Aturan:
 * - Aktivitas induk (punya subaktivitas) tidak ikut CPM.
 * - Hari kerja mengikuti kalender.js (Senin-Sabtu, Minggu & hari libur libur).
 * - Durasi, lag, dan float dihitung dalam hari kerja.
 * - ES/EF/LS/LF dihitung dalam "offset hari kerja" dari tanggal mulai proyek
 *   (hari kerja pertama pada/atau setelah project.start_date).
 * - Mendukung dependency FS, SS, FF, SF beserta lag (lag boleh negatif).
 */

const {
  keDate,
  formatTanggal,
  hariKerjaBerikut,
  offsetKeTanggal,
} = require('./calendar');

const JENIS_DEPENDENCY = ['FS', 'SS', 'FF', 'SF'];

/** Urutkan node secara topologis. Mengembalikan null bila ada siklus. */
function urutTopologis(nodeIds, dependencies) {
  const masuk = new Map(nodeIds.map((id) => [id, 0]));
  const keluar = new Map(nodeIds.map((id) => [id, []]));
  for (const d of dependencies) {
    if (!masuk.has(d.predecessor_id) || !masuk.has(d.successor_id)) continue;
    keluar.get(d.predecessor_id).push(d.successor_id);
    masuk.set(d.successor_id, masuk.get(d.successor_id) + 1);
  }
  const antrean = nodeIds.filter((id) => masuk.get(id) === 0);
  const urutan = [];
  while (antrean.length) {
    const id = antrean.shift();
    urutan.push(id);
    for (const s of keluar.get(id)) {
      masuk.set(s, masuk.get(s) - 1);
      if (masuk.get(s) === 0) antrean.push(s);
    }
  }
  if (urutan.length !== nodeIds.length) return null;
  return urutan;
}

/** Apakah graf dependency membentuk siklus? */
function adaSiklus(nodeIds, dependencies) {
  return urutTopologis(nodeIds, dependencies) === null;
}

/**
 * Hitung CPM.
 * @param {object} param
 * @param {{start_date:string}} param.project
 * @param {Array} param.activities baris tabel activities
 * @param {Array} param.dependencies baris {predecessor_id, successor_id, dependency_type, lag}
 */
function hitungCPM({ project, activities, dependencies = [] }) {
  const mulaiDate = keDate(project?.start_date);
  if (!mulaiDate) {
    return { ok: false, pesan: 'Tanggal mulai proyek tidak valid.' };
  }
  const mulai = hariKerjaBerikut(mulaiDate);

  const ids = new Set(activities.map((a) => a.id));
  const idInduk = new Set(
    activities
      .filter((a) => a.parent_id != null && ids.has(a.parent_id))
      .map((a) => a.parent_id)
  );

  const daun = activities
    .filter((a) => !idInduk.has(a.id))
    .map((a) => ({
      id: a.id,
      kode: a.activity_code,
      nama: a.activity_name,
      durasi: Number(a.duration),
    }));

  if (!daun.length) {
    return {
      ok: true,
      mulai: formatTanggal(mulai),
      total_durasi: 0,
      hasil: [],
      jalur_kritis: [],
      pesan: null,
    };
  }

  for (const a of daun) {
    if (!Number.isFinite(a.durasi) || a.durasi < 1) {
      return {
        ok: false,
        pesan: `Durasi aktivitas ${a.kode} harus minimal 1 hari kerja.`,
      };
    }
  }

  const peta = new Map(daun.map((a) => [a.id, a]));
  const nodeIds = daun.map((a) => a.id);

  // Validasi dependency: node harus aktivitas daun dan berasal dari data yang sama.
  const deps = [];
  const kunci = new Set();
  for (const d of dependencies) {
    const pred = d.predecessor_id;
    const succ = d.successor_id;
    if (!peta.has(pred) || !peta.has(succ)) continue;
    if (pred === succ) {
      return { ok: false, pesan: 'Aktivitas tidak boleh bergantung pada dirinya sendiri.' };
    }
    if (!JENIS_DEPENDENCY.includes(d.dependency_type)) {
      return { ok: false, pesan: 'Jenis ketergantungan tidak dikenal.' };
    }
    const k = `${pred}->${succ}`;
    if (kunci.has(k)) continue;
    kunci.add(k);
    const lag = Number.isInteger(Number(d.lag)) ? Number(d.lag) : 0;
    deps.push({
      predecessor_id: pred,
      successor_id: succ,
      dependency_type: d.dependency_type,
      lag,
    });
  }

  const urutan = urutTopologis(nodeIds, deps);
  if (!urutan) {
    return {
      ok: false,
      pesan: 'Terdapat circular dependency. Perbaiki hubungan ketergantungan terlebih dahulu.',
    };
  }

  const sebelum = new Map(nodeIds.map((id) => [id, []]));
  const sesudah = new Map(nodeIds.map((id) => [id, []]));
  for (const d of deps) {
    sebelum.get(d.successor_id).push(d);
    sesudah.get(d.predecessor_id).push(d);
  }

  const durasi = (id) => peta.get(id).durasi;

  /* ---------- Forward pass: ES & EF ---------- */
  const es = new Map();
  const ef = new Map();
  for (const id of urutan) {
    let nilai = 0;
    for (const d of sebelum.get(id)) {
      const p = d.predecessor_id;
      const lag = d.lag;
      if (d.dependency_type === 'FS') nilai = Math.max(nilai, ef.get(p) + lag);
      else if (d.dependency_type === 'SS') nilai = Math.max(nilai, es.get(p) + lag);
      else if (d.dependency_type === 'FF') nilai = Math.max(nilai, ef.get(p) + lag - durasi(id));
      else if (d.dependency_type === 'SF') nilai = Math.max(nilai, es.get(p) + lag - durasi(id));
    }
    es.set(id, nilai);
    ef.set(id, nilai + durasi(id));
  }

  const totalDurasi = Math.max(...urutan.map((id) => ef.get(id)));

  /* ---------- Backward pass: LS & LF ---------- */
  const ls = new Map();
  const lf = new Map();
  for (const id of [...urutan].reverse()) {
    const keluar = sesudah.get(id);
    let nilaiLF = totalDurasi;
    for (const d of keluar) {
      const s = d.successor_id;
      const lag = d.lag;
      const dp = durasi(id);
      if (d.dependency_type === 'FS') nilaiLF = Math.min(nilaiLF, ls.get(s) - lag);
      else if (d.dependency_type === 'SS') nilaiLF = Math.min(nilaiLF, ls.get(s) - lag + dp);
      else if (d.dependency_type === 'FF') nilaiLF = Math.min(nilaiLF, lf.get(s) - lag);
      else if (d.dependency_type === 'SF') nilaiLF = Math.min(nilaiLF, lf.get(s) - lag + dp);
    }
    lf.set(id, nilaiLF);
    ls.set(id, nilaiLF - durasi(id));
  }

  /* ---------- Float & jalur kritis ---------- */
  const tanggal = (offset) => formatTanggal(offsetKeTanggal(mulai, offset));

  const hasil = [];
  for (const id of nodeIds) {
    const a = peta.get(id);
    const keluar = sesudah.get(id);
    const totalFloat = ls.get(id) - es.get(id);
    let freeFloat;
    if (!keluar.length) {
      freeFloat = totalFloat;
    } else {
      freeFloat = Infinity;
      for (const d of keluar) {
        const s = d.successor_id;
        const lag = d.lag;
        let longgar;
        if (d.dependency_type === 'FS') longgar = es.get(s) - ef.get(id) - lag;
        else if (d.dependency_type === 'SS') longgar = es.get(s) - es.get(id) - lag;
        else if (d.dependency_type === 'FF') longgar = ef.get(s) - ef.get(id) - lag;
        else longgar = ef.get(s) - es.get(id) - lag; // SF
        freeFloat = Math.min(freeFloat, longgar);
      }
      if (!Number.isFinite(freeFloat)) freeFloat = totalFloat;
    }
    hasil.push({
      id,
      activity_code: a.kode,
      activity_name: a.nama,
      duration: a.durasi,
      es: es.get(id),
      ef: ef.get(id),
      ls: ls.get(id),
      lf: lf.get(id),
      total_float: totalFloat,
      free_float: freeFloat,
      critical: totalFloat <= 0,
      es_date: tanggal(es.get(id)),
      ef_date: tanggal(ef.get(id) - 1),
      ls_date: tanggal(ls.get(id)),
      lf_date: tanggal(lf.get(id) - 1),
    });
  }

  // Urutkan hasil sesuai urutan topologis agar mudah dibaca.
  const urutanHasil = new Map(urutan.map((id, i) => [id, i]));
  hasil.sort((a, b) => urutanHasil.get(a.id) - urutanHasil.get(b.id));

  /* ---------- Rangkaian jalur kritis ---------- */
  const kritisIds = new Set(hasil.filter((h) => h.critical).map((h) => h.id));
  const keluarKritis = new Map(nodeIds.map((id) => [id, []]));
  const punyaMasukKritis = new Set();
  for (const d of deps) {
    if (kritisIds.has(d.predecessor_id) && kritisIds.has(d.successor_id)) {
      keluarKritis.get(d.predecessor_id).push(d.successor_id);
      punyaMasukKritis.add(d.successor_id);
    }
  }
  const jalurKritis = [];
  const mulaiJalur = [...urutan].filter((id) => kritisIds.has(id) && !punyaMasukKritis.has(id));
  const telusuri = (id, jalur) => {
    if (jalurKritis.length >= 20) return;
    const lanjut = keluarKritis.get(id) || [];
    if (!lanjut.length) {
      jalurKritis.push(jalur.slice());
      return;
    }
    for (const s of lanjut) {
      jalur.push(peta.get(s).kode);
      telusuri(s, jalur);
      jalur.pop();
    }
  };
  for (const id of mulaiJalur) {
    telusuri(id, [peta.get(id).kode]);
  }

  return {
    ok: true,
    mulai: formatTanggal(mulai),
    total_durasi: totalDurasi,
    hasil,
    jalur_kritis: jalurKritis,
    pesan: null,
  };
}

module.exports = { hitungCPM, adaSiklus, urutTopologis, JENIS_DEPENDENCY };
