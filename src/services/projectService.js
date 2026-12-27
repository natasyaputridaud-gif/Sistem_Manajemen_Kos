'use strict';

/** Layanan data proyek: baca, sinkronisasi jadwal, agregasi progress, statistik. */

const db = require('../db');
const { hitungCPM } = require('./scheduleService');
const { hariIni } = require('./calendar');

function clampProgress(nilai) {
  const n = Math.round(Number(nilai) || 0);
  return Math.max(0, Math.min(100, n));
}

function statusDariProgress(progress) {
  if (progress >= 100) return 'selesai';
  if (progress > 0) return 'berjalan';
  return 'belum';
}

/* ---------------- Ambil data ---------------- */

function ambilKamar() {
  return db.prepare('SELECT id, nomor, tipe FROM rooms ORDER BY nomor COLLATE NOCASE').all();
}

function ambilProyek(id) {
  return db
    .prepare(
      `SELECT p.*, r.nomor AS room_nomor, r.tipe AS room_tipe
         FROM projects p
         LEFT JOIN rooms r ON r.id = p.room_id
        WHERE p.id = ?`
    )
    .get(id);
}

function daftarProyek() {
  return db
    .prepare(
      `SELECT p.*, r.nomor AS room_nomor,
              (SELECT COUNT(*) FROM activities a WHERE a.project_id = p.id) AS jumlah_aktivitas,
              (SELECT COUNT(*) FROM activities a
                WHERE a.project_id = p.id
                  AND NOT EXISTS (SELECT 1 FROM activities c WHERE c.parent_id = a.id)) AS jumlah_daun,
              (SELECT COUNT(*) FROM milestones m WHERE m.project_id = p.id) AS jumlah_milestone,
              (SELECT COUNT(*) FROM milestones m WHERE m.project_id = p.id AND m.status = 'tercapai') AS milestone_tercapai
         FROM projects p
         LEFT JOIN rooms r ON r.id = p.room_id
        ORDER BY CASE p.status
                   WHEN 'berjalan' THEN 0
                   WHEN 'tertunda' THEN 1
                   WHEN 'perencanaan' THEN 2
                   ELSE 3
                 END, p.start_date DESC, p.project_code COLLATE NOCASE`
    )
    .all();
}

function ambilAktivitas(projectId) {
  return db
    .prepare(
      `SELECT a.*, p.activity_code AS parent_code, p.activity_name AS parent_name
         FROM activities a
         LEFT JOIN activities p ON p.id = a.parent_id
        WHERE a.project_id = ?
        ORDER BY a.activity_code COLLATE NOCASE, a.id`
    )
    .all(projectId);
}

/** Susun daftar aktivitas menjadi urutan WBS (depth-first) dengan kedalaman. */
function susunWbs(rows) {
  const peta = new Map(rows.map((r) => [r.id, { ...r, anak: [] }]));
  const akar = [];
  for (const n of peta.values()) {
    if (n.parent_id != null && peta.has(n.parent_id)) peta.get(n.parent_id).anak.push(n);
    else akar.push(n);
  }
  const urut = (arr) =>
    arr.sort(
      (a, b) =>
        String(a.activity_code).localeCompare(String(b.activity_code), 'id', { numeric: true }) ||
        a.id - b.id
    );
  const hasil = [];
  const telusur = (arr, depth) => {
    urut(arr);
    for (const n of arr) {
      const salinan = { ...n };
      delete salinan.anak;
      hasil.push({ ...salinan, depth, punya_anak: n.anak.length > 0 });
      telusur(n.anak, depth + 1);
    }
  };
  telusur(akar, 0);
  return hasil;
}

function ambilDependencies(projectId) {
  return db
    .prepare(
      `SELECT d.*,
              p.activity_code AS pred_code, p.activity_name AS pred_name,
              s.activity_code AS succ_code, s.activity_name AS succ_name
         FROM activity_dependencies d
         JOIN activities p ON p.id = d.predecessor_id
         JOIN activities s ON s.id = d.successor_id
        WHERE p.project_id = ? AND s.project_id = ?
        ORDER BY p.activity_code COLLATE NOCASE, s.activity_code COLLATE NOCASE`
    )
    .all(projectId, projectId);
}

function ambilMilestones(projectId) {
  return db
    .prepare(
      `SELECT m.*, a.activity_code, a.activity_name
         FROM milestones m
         LEFT JOIN activities a ON a.id = m.activity_id
        WHERE m.project_id = ?
        ORDER BY m.target_date, m.id`
    )
    .all(projectId);
}

function ambilResources() {
  return db
    .prepare(
      `SELECT r.*,
              (SELECT COUNT(*) FROM activity_resources ar WHERE ar.resource_id = r.id) AS jumlah_penggunaan
         FROM resources r
        ORDER BY r.resource_type COLLATE NOCASE, r.resource_name COLLATE NOCASE`
    )
    .all();
}

function ambilPenggunaanResource(projectId) {
  return db
    .prepare(
      `SELECT ar.*, a.activity_code, a.activity_name,
              r.resource_name, r.resource_type, r.unit
         FROM activity_resources ar
         JOIN activities a ON a.id = ar.activity_id
         JOIN resources r ON r.id = ar.resource_id
        WHERE a.project_id = ?
        ORDER BY a.activity_code COLLATE NOCASE, r.resource_name COLLATE NOCASE`
    )
    .all(projectId);
}

/** Daftar id aktivitas daun (tidak punya subaktivitas) dari sekumpulan baris. */
function idAktivitasDaun(rows) {
  const ids = new Set(rows.map((r) => r.id));
  const induk = new Set(
    rows.filter((r) => r.parent_id != null && ids.has(r.parent_id)).map((r) => r.parent_id)
  );
  return new Set(rows.filter((r) => !induk.has(r.id)).map((r) => r.id));
}

/* ---------------- Sinkronisasi jadwal ---------------- */

/**
 * Hitung CPM lalu simpan hasil jadwal, progress induk, progress proyek,
 * tanggal selesai proyek, dan status otomatis ke database.
 */
function terapkanJadwal(projectId) {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!project) return { ok: false, pesan: 'Proyek tidak ditemukan.' };

  const rows = db.prepare('SELECT * FROM activities WHERE project_id = ?').all(projectId);
  const deps = ambilDependencies(projectId);
  const cpm = hitungCPM({ project, activities: rows, dependencies: deps });
  if (!cpm.ok) return cpm;

  const petaCpm = new Map(cpm.hasil.map((h) => [h.id, h]));
  const petaBaris = new Map(rows.map((r) => [r.id, r]));
  const anak = new Map();
  for (const a of rows) {
    const pid = a.parent_id != null && petaBaris.has(a.parent_id) ? a.parent_id : null;
    if (pid !== null) {
      if (!anak.has(pid)) anak.set(pid, []);
      anak.get(pid).push(a);
    }
  }

  const info = new Map();
  const hitungNode = (a) => {
    const daftarAnak = anak.get(a.id) || [];
    if (!daftarAnak.length) {
      const h = petaCpm.get(a.id);
      const progress = clampProgress(a.progress);
      info.set(a.id, {
        duration: h.duration,
        progress,
        start_date: h.es_date,
        end_date: h.ef_date,
        status: statusDariProgress(progress),
        daun: true,
      });
      return info.get(a.id);
    }
    const anakInfo = daftarAnak.map(hitungNode);
    const totalDur = anakInfo.reduce((s, x) => s + x.duration, 0);
    const progress =
      totalDur > 0
        ? Math.round(anakInfo.reduce((s, x) => s + x.duration * x.progress, 0) / totalDur)
        : Math.round(anakInfo.reduce((s, x) => s + x.progress, 0) / anakInfo.length);
    const mulaian = anakInfo.map((x) => x.start_date).filter(Boolean).sort();
    const selesaian = anakInfo.map((x) => x.end_date).filter(Boolean).sort();
    info.set(a.id, {
      duration: totalDur,
      progress,
      start_date: mulaian[0] || null,
      end_date: selesaian[selesaian.length - 1] || null,
      status: statusDariProgress(progress),
      daun: false,
    });
    return info.get(a.id);
  };
  rows.forEach(hitungNode);

  db.exec('BEGIN');
  try {
    const ubahAktivitas = db.prepare(
      `UPDATE activities
          SET duration = ?, start_date = ?, end_date = ?, progress = ?, status = ?,
              updated_at = datetime('now')
        WHERE id = ?`
    );
    for (const a of rows) {
      const x = info.get(a.id);
      ubahAktivitas.run(x.duration, x.start_date, x.end_date, x.progress, x.status, a.id);
    }

    const daun = rows.filter((a) => info.get(a.id).daun);
    const totalDur = daun.reduce((s, a) => s + info.get(a.id).duration, 0);
    const progressProyek =
      totalDur > 0
        ? Math.round(
            daun.reduce((s, a) => s + info.get(a.id).duration * info.get(a.id).progress, 0) / totalDur
          )
        : 0;

    let status = project.status;
    let endDate = project.start_date;
    if (daun.length) {
      const selesaian = daun.map((a) => info.get(a.id).end_date).filter(Boolean).sort();
      if (selesaian.length) endDate = selesaian[selesaian.length - 1];
      if (progressProyek >= 100) status = 'selesai';
      else if (status === 'selesai') status = 'berjalan';
      else if (progressProyek > 0 && status === 'perencanaan') status = 'berjalan';
    }

    db.prepare(
      `UPDATE projects
          SET progress = ?, end_date = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?`
    ).run(progressProyek, endDate, status, projectId);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return cpm;
}

/* ---------------- Data jadwal (untuk CPM, Gantt, Network) ---------------- */

function dataJadwal(projectId) {
  const project = ambilProyek(projectId);
  if (!project) return null;

  const rows = ambilAktivitas(projectId);
  const wbs = susunWbs(rows);
  const deps = ambilDependencies(projectId);
  const milestone = ambilMilestones(projectId);
  const cpm = hitungCPM({ project, activities: rows, dependencies: deps });
  const petaCpm = new Map((cpm.hasil || []).map((h) => [h.id, h]));
  const hari = hariIni();

  const petaNode = new Map(rows.map((r) => [r.id, { ...r, anak: [] }]));
  const akar = [];
  for (const n of petaNode.values()) {
    if (n.parent_id != null && petaNode.has(n.parent_id)) petaNode.get(n.parent_id).anak.push(n);
    else akar.push(n);
  }
  const info = new Map();
  const hitungNode = (node) => {
    if (!node.anak.length) {
      const h = petaCpm.get(node.id);
      const progress = clampProgress(node.progress);
      info.set(node.id, {
        duration: h ? h.duration : Number(node.duration) || 0,
        progress,
        start_date: h ? h.es_date : node.start_date,
        end_date: h ? h.ef_date : node.end_date,
        daun: true,
      });
      return info.get(node.id);
    }
    const anakInfo = node.anak.map(hitungNode);
    const totalDur = anakInfo.reduce((s, x) => s + x.duration, 0);
    const progress =
      totalDur > 0
        ? Math.round(anakInfo.reduce((s, x) => s + x.duration * x.progress, 0) / totalDur)
        : Math.round(anakInfo.reduce((s, x) => s + x.progress, 0) / anakInfo.length);
    const mulaian = anakInfo.map((x) => x.start_date).filter(Boolean).sort();
    const selesaian = anakInfo.map((x) => x.end_date).filter(Boolean).sort();
    const x = {
      duration: totalDur,
      progress,
      start_date: mulaian[0] || null,
      end_date: selesaian[selesaian.length - 1] || null,
      daun: false,
    };
    info.set(node.id, x);
    return x;
  };
  akar.forEach(hitungNode);

  const aktivitas = wbs.map((w) => {
    const h = petaCpm.get(w.id);
    const inf =
      info.get(w.id) || {
        duration: w.duration,
        progress: w.progress,
        start_date: w.start_date,
        end_date: w.end_date,
        daun: !w.punya_anak,
      };
    const daun = !w.punya_anak;
    const terlambat = daun && inf.progress < 100 && !!inf.end_date && inf.end_date < hari;
    return {
      id: w.id,
      parent_id: w.parent_id,
      activity_code: w.activity_code,
      activity_name: w.activity_name,
      description: w.description,
      depth: w.depth,
      punya_anak: w.punya_anak,
      daun,
      duration: inf.duration,
      progress: inf.progress,
      status: w.status,
      start_date: inf.start_date,
      end_date: inf.end_date,
      terlambat,
      es: h ? h.es : null,
      ef: h ? h.ef : null,
      ls: h ? h.ls : null,
      lf: h ? h.lf : null,
      total_float: h ? h.total_float : null,
      free_float: h ? h.free_float : null,
      critical: h ? h.critical : false,
      es_date: h ? h.es_date : null,
      ef_date: h ? h.ef_date : null,
      ls_date: h ? h.ls_date : null,
      lf_date: h ? h.lf_date : null,
    };
  });

  const dependencies = deps.map((d) => ({
    id: d.id,
    predecessor_id: d.predecessor_id,
    successor_id: d.successor_id,
    dependency_type: d.dependency_type,
    lag: d.lag,
    pred_code: d.pred_code,
    succ_code: d.succ_code,
    pred_name: d.pred_name,
    succ_name: d.succ_name,
    critical: !!(
      petaCpm.get(d.predecessor_id)?.critical && petaCpm.get(d.successor_id)?.critical
    ),
  }));

  const nodes = aktivitas
    .filter((a) => a.daun)
    .map((a) => ({
      id: a.id,
      kode: a.activity_code,
      nama: a.activity_name,
      duration: a.duration,
      es_date: a.es_date,
      ef_date: a.ef_date,
      ls_date: a.ls_date,
      lf_date: a.lf_date,
      total_float: a.total_float,
      free_float: a.free_float,
      critical: a.critical,
    }));
  const edges = dependencies.map((d) => ({
    id: d.id,
    from: d.predecessor_id,
    to: d.successor_id,
    type: d.dependency_type,
    lag: d.lag,
    critical: d.critical,
  }));

  const milestoneJadwal = milestone.map((m) => ({
    id: m.id,
    milestone_name: m.milestone_name,
    description: m.description,
    target_date: m.target_date,
    status: m.status,
    activity_id: m.activity_id,
    activity_code: m.activity_code || null,
    activity_name: m.activity_name || null,
  }));

  const daunList = aktivitas.filter((a) => a.daun);
  const ringkasan = {
    jumlahAktivitas: aktivitas.length,
    jumlahDaun: daunList.length,
    selesai: daunList.filter((a) => a.progress >= 100).length,
    berjalan: daunList.filter((a) => a.progress > 0 && a.progress < 100).length,
    belum: daunList.filter((a) => a.progress <= 0).length,
    terlambat: daunList.filter((a) => a.terlambat).length,
    kritis: daunList.filter((a) => a.critical).length,
    milestone: milestoneJadwal.length,
    milestoneTercapai: milestoneJadwal.filter((m) => m.status === 'tercapai').length,
  };

  return {
    ok: cpm.ok,
    pesan: cpm.pesan || null,
    project: {
      id: project.id,
      project_code: project.project_code,
      project_name: project.project_name,
      start_date: project.start_date,
      end_date: project.end_date,
      status: project.status,
      progress: project.progress,
    },
    mulai: cpm.mulai || project.start_date,
    total_durasi: cpm.ok ? cpm.total_durasi : null,
    jalur_kritis: cpm.ok ? cpm.jalur_kritis : [],
    hasil: cpm.ok ? cpm.hasil : [],
    aktivitas,
    dependencies,
    milestones: milestoneJadwal,
    network: { nodes, edges },
    ringkasan,
  };
}

function dataDetailProyek(id) {
  const jadwal = dataJadwal(id);
  if (!jadwal) return null;
  return {
    proyek: ambilProyek(id),
    jadwal,
    aktivitas: jadwal.aktivitas,
    milestones: jadwal.milestones,
    dependencies: jadwal.dependencies,
    penggunaan: ambilPenggunaanResource(id),
    resources: ambilResources(),
    kamar: ambilKamar(),
  };
}

/* ---------------- Statistik dashboard ---------------- */

function statistikProyek() {
  const semua = db.prepare('SELECT status, progress FROM projects').all();
  const hitung = (s) => semua.filter((p) => p.status === s).length;
  const progress = semua.length
    ? Math.round(semua.reduce((s, p) => s + Number(p.progress || 0), 0) / semua.length)
    : 0;
  const hari = hariIni();

  const syaratDaun = `NOT EXISTS (SELECT 1 FROM activities c WHERE c.parent_id = a.id)`;
  const daftarBerjalan = db
    .prepare(
      `SELECT a.id, a.activity_code, a.activity_name, a.progress, a.end_date,
              p.id AS project_id, p.project_code, p.project_name
         FROM activities a
         JOIN projects p ON p.id = a.project_id
        WHERE a.progress > 0 AND a.progress < 100 AND ${syaratDaun}
        ORDER BY a.end_date, a.activity_code COLLATE NOCASE
        LIMIT 8`
    )
    .all();
  const jumlahBerjalan = db
    .prepare(
      `SELECT COUNT(*) AS n FROM activities a
        WHERE a.progress > 0 AND a.progress < 100 AND ${syaratDaun}`
    )
    .get().n;

  const daftarTerlambat = db
    .prepare(
      `SELECT a.id, a.activity_code, a.activity_name, a.progress, a.end_date,
              p.id AS project_id, p.project_code, p.project_name
         FROM activities a
         JOIN projects p ON p.id = a.project_id
        WHERE a.progress < 100 AND a.end_date IS NOT NULL AND a.end_date < ? AND ${syaratDaun}
        ORDER BY a.end_date, a.activity_code COLLATE NOCASE
        LIMIT 8`
    )
    .all(hari);
  const jumlahTerlambat = db
    .prepare(
      `SELECT COUNT(*) AS n FROM activities a
        WHERE a.progress < 100 AND a.end_date IS NOT NULL AND a.end_date < ? AND ${syaratDaun}`
    )
    .get(hari).n;

  return {
    total: semua.length,
    berjalan: hitung('berjalan'),
    selesai: hitung('selesai'),
    tertunda: hitung('tertunda'),
    perencanaan: hitung('perencanaan'),
    progress,
    aktivitasBerjalan: { jumlah: jumlahBerjalan, daftar: daftarBerjalan },
    aktivitasTerlambat: { jumlah: jumlahTerlambat, daftar: daftarTerlambat },
  };
}

module.exports = {
  clampProgress,
  statusDariProgress,
  ambilKamar,
  ambilProyek,
  daftarProyek,
  ambilAktivitas,
  susunWbs,
  ambilDependencies,
  ambilMilestones,
  ambilResources,
  ambilPenggunaanResource,
  idAktivitasDaun,
  terapkanJadwal,
  dataJadwal,
  dataDetailProyek,
  statistikProyek,
};
