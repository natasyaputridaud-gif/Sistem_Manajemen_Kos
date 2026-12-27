'use strict';

/* Interaksi modul manajemen proyek (SIMKOS): modal, tab, Gantt Chart, Network Diagram. */
(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const MS_HARI = 86400000;
  const NAMA_BULAN_PANJANG = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];

  function escHtml(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function keDate(iso) {
    if (!iso) return null;
    const s = String(iso).slice(0, 10);
    const [y, m, d] = s.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(Date.UTC(y, m - 1, d));
  }

  function tambahHari(date, n) {
    return new Date(date.getTime() + n * MS_HARI);
  }

  function selisihHari(a, b) {
    return Math.round((b.getTime() - a.getTime()) / MS_HARI);
  }

  function tglPendek(iso) {
    if (!iso) return '-';
    const s = String(iso).slice(0, 10);
    const [y, m, d] = s.split('-');
    if (!y || !m || !d) return escHtml(s);
    return `${d}/${m}/${y}`;
  }

  function pendek(teks, n) {
    const s = String(teks ?? '');
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function resetError(form) {
    const box = form.querySelector('[data-pesanan-error]');
    if (box) {
      box.hidden = true;
      box.textContent = '';
    }
  }

  /* ================= Modal: proyek ================= */

  const modalProyek = document.getElementById('modal-proyek');

  function bukaModalProyek(data) {
    if (!modalProyek) return;
    const form = modalProyek.querySelector('form');
    form.reset();
    resetError(form);
    const judul = modalProyek.querySelector('h2');
    if (data) {
      judul.textContent = 'Ubah proyek';
      form.elements.id.value = data.id;
      form.elements.project_code.value = data.project_code || '';
      form.elements.project_name.value = data.project_name || '';
      form.elements.project_type.value = data.project_type || '';
      form.elements.location.value = data.location || '';
      form.elements.room_id.value = data.room_id ? String(data.room_id) : '';
      form.elements.start_date.value = String(data.start_date || '').slice(0, 10);
      form.elements.status.value = data.status || 'perencanaan';
      form.elements.description.value = data.description || '';
    } else {
      judul.textContent = 'Tambah proyek';
      form.elements.id.value = '';
    }
    bukaModal(modalProyek);
  }

  /* ================= Modal: aktivitas / WBS ================= */

  const modalAktivitas = document.getElementById('modal-aktivitas');

  function semuaAktivitas() {
    return $$('tr[data-aktivitas]').map((tr) => {
      try {
        return JSON.parse(tr.dataset.aktivitas);
      } catch {
        return null;
      }
    }).filter(Boolean);
  }

  function bukaModalAktivitas(data, parentId) {
    if (!modalAktivitas) return;
    const form = modalAktivitas.querySelector('form');
    form.reset();
    resetError(form);
    const judul = modalAktivitas.querySelector('h2');
    const select = form.elements.parent_id;
    Array.from(select.options).forEach((o) => {
      o.disabled = false;
    });
    const inputDurasi = form.querySelector('[data-input-durasi]');
    const inputProgress = form.querySelector('[data-input-progress]');
    const catatan = form.querySelector('[data-catatan-induk]');

    if (data) {
      judul.textContent = `Ubah aktivitas ${data.activity_code}`;
      form.elements.id.value = data.id;
      form.elements.activity_code.value = data.activity_code || '';
      form.elements.activity_name.value = data.activity_name || '';
      form.elements.description.value = data.description || '';
      inputDurasi.value = data.duration;
      inputProgress.value = data.progress;
      select.value = data.parent_id ? String(data.parent_id) : '';

      const induk = !!data.punya_anak;
      inputDurasi.readOnly = induk;
      inputProgress.readOnly = induk;
      if (catatan) catatan.hidden = !induk;

      // Nonaktifkan diri sendiri dan keturunannya sebagai calon induk.
      const turunan = new Set([data.id]);
      let berubah = true;
      const baris = semuaAktivitas();
      while (berubah) {
        berubah = false;
        for (const a of baris) {
          if (a.parent_id != null && turunan.has(Number(a.parent_id)) && !turunan.has(Number(a.id))) {
            turunan.add(Number(a.id));
            berubah = true;
          }
        }
      }
      Array.from(select.options).forEach((o) => {
        if (o.value && turunan.has(Number(o.value))) o.disabled = true;
      });
    } else {
      judul.textContent = 'Tambah aktivitas';
      form.elements.id.value = '';
      inputDurasi.readOnly = false;
      inputProgress.readOnly = false;
      if (catatan) catatan.hidden = true;
      select.value = parentId ? String(parentId) : '';
    }
    bukaModal(modalAktivitas);
  }

  /* ================= Modal: milestone ================= */

  const modalMilestone = document.getElementById('modal-milestone');

  function bukaModalMilestone(data) {
    if (!modalMilestone) return;
    const form = modalMilestone.querySelector('form');
    form.reset();
    resetError(form);
    modalMilestone.querySelector('h2').textContent = data ? 'Ubah milestone' : 'Tambah milestone';
    if (data) {
      form.elements.id.value = data.id;
      form.elements.milestone_name.value = data.milestone_name || '';
      form.elements.description.value = data.description || '';
      form.elements.target_date.value = String(data.target_date || '').slice(0, 10);
      form.elements.status.value = data.status || 'belum';
      form.elements.activity_id.value = data.activity_id ? String(data.activity_id) : '';
    } else {
      form.elements.id.value = '';
    }
    bukaModal(modalMilestone);
  }

  /* ================= Modal: dependency ================= */

  const modalDependency = document.getElementById('modal-dependency');

  function bukaModalDependency(data) {
    if (!modalDependency) return;
    const form = modalDependency.querySelector('form');
    form.reset();
    resetError(form);
    modalDependency.querySelector('h2').textContent = data
      ? 'Ubah ketergantungan'
      : 'Tambah ketergantungan';
    if (data) {
      form.elements.id.value = data.id;
      form.elements.predecessor_id.value = String(data.predecessor_id);
      form.elements.successor_id.value = String(data.successor_id);
      form.elements.dependency_type.value = data.dependency_type || 'FS';
      form.elements.lag.value = data.lag ?? 0;
    } else {
      form.elements.id.value = '';
    }
    bukaModal(modalDependency);
  }

  /* ================= Modal: penggunaan resource ================= */

  const modalPenggunaan = document.getElementById('modal-penggunaan');

  function bukaModalPenggunaan(data) {
    if (!modalPenggunaan) return;
    const form = modalPenggunaan.querySelector('form');
    form.reset();
    resetError(form);
    modalPenggunaan.querySelector('h2').textContent = data
      ? 'Ubah penggunaan sumber daya'
      : 'Tambah penggunaan sumber daya';
    const barisAktivitas = form.querySelector('[data-baris-aktivitas]');
    const barisResource = form.querySelector('[data-baris-resource]');
    if (data) {
      form.elements.id.value = data.id;
      form.elements.activity_id.value = String(data.activity_id);
      form.elements.resource_id.value = String(data.resource_id);
      form.elements.quantity.value = data.quantity;
      form.elements.allocation.value = data.allocation || '';
      form.elements.notes.value = data.notes || '';
      if (barisAktivitas) barisAktivitas.hidden = true;
      if (barisResource) barisResource.hidden = true;
    } else {
      form.elements.id.value = '';
      if (barisAktivitas) barisAktivitas.hidden = false;
      if (barisResource) barisResource.hidden = false;
    }
    bukaModal(modalPenggunaan);
  }

  /* ================= Modal: resource (halaman sumber daya) ================= */

  const modalResource = document.getElementById('modal-resource');

  function bukaModalResource(data) {
    if (!modalResource) return;
    const form = modalResource.querySelector('form');
    form.reset();
    resetError(form);
    modalResource.querySelector('h2').textContent = data ? 'Ubah sumber daya' : 'Tambah sumber daya';
    if (data) {
      form.elements.id.value = data.id;
      form.elements.resource_name.value = data.resource_name || '';
      form.elements.resource_type.value = data.resource_type || '';
      form.elements.unit.value = data.unit || '';
      form.elements.availability.value = data.availability;
      form.elements.description.value = data.description || '';
    } else {
      form.elements.id.value = '';
    }
    bukaModal(modalResource);
  }

  /* ================= Klik pembuka modal & kontrol tab ================= */

  document.addEventListener('click', (e) => {
    const tombol = e.target.closest('button');
    if (tombol) {
      if (tombol.matches('[data-tambah-proyek]')) {
        bukaModalProyek(null);
        return;
      }
      if (tombol.matches('[data-ubah-proyek]')) {
        const tr = tombol.closest('tr');
        const mentah = tombol.dataset.proyek || (tr ? tr.dataset.proyek : null);
        if (mentah) {
          try {
            bukaModalProyek(JSON.parse(mentah));
          } catch {
            tampilkanToast('Data proyek tidak dapat dibaca.', 'galat');
          }
        }
        return;
      }
      if (tombol.matches('[data-tambah-aktivitas]')) {
        bukaModalAktivitas(null, tombol.dataset.parent || null);
        return;
      }
      if (tombol.matches('[data-edit-aktivitas]')) {
        const tr = tombol.closest('tr');
        if (tr) bukaModalAktivitas(JSON.parse(tr.dataset.aktivitas));
        return;
      }
      if (tombol.matches('[data-tambah-milestone]')) {
        bukaModalMilestone(null);
        return;
      }
      if (tombol.matches('[data-edit-milestone]')) {
        const tr = tombol.closest('tr');
        if (tr) bukaModalMilestone(JSON.parse(tr.dataset.milestone));
        return;
      }
      if (tombol.matches('[data-tambah-dependency]')) {
        bukaModalDependency(null);
        return;
      }
      if (tombol.matches('[data-edit-dependency]')) {
        const tr = tombol.closest('tr');
        if (tr) bukaModalDependency(JSON.parse(tr.dataset.dependency));
        return;
      }
      if (tombol.matches('[data-tambah-penggunaan]')) {
        bukaModalPenggunaan(null);
        return;
      }
      if (tombol.matches('[data-edit-penggunaan]')) {
        const tr = tombol.closest('tr');
        if (tr) bukaModalPenggunaan(JSON.parse(tr.dataset.penggunaan));
        return;
      }
      if (tombol.matches('[data-tambah-resource]')) {
        bukaModalResource(null);
        return;
      }
      if (tombol.matches('[data-edit-resource]')) {
        const tr = tombol.closest('tr');
        if (tr) bukaModalResource(JSON.parse(tr.dataset.resource));
        return;
      }
    }

    const tab = e.target.closest('[data-tab]');
    if (tab) {
      const nama = tab.dataset.tab;
      if (history.replaceState) history.replaceState(null, '', '#' + nama);
      aktifkanTab(nama);
      return;
    }

    const skala = e.target.closest('[data-skala]');
    if (skala) {
      ganttSkala = skala.dataset.skala;
      $$('[data-skala]').forEach((b) => b.classList.toggle('aktif', b === skala));
      gambarGantt();
      return;
    }

    if (e.target.closest('[data-gulir-gantt]')) {
      gulirGanttKeHariIni();
      return;
    }

    const zoom = e.target.closest('[data-zoom]');
    if (zoom) {
      ubahZoomNet(zoom.dataset.zoom);
      return;
    }

    if (e.target.closest('[data-cetak]')) {
      window.print();
      return;
    }

    if (e.target.closest('[data-tutup-detail-gantt]')) {
      const detail = document.getElementById('gantt-detail');
      if (detail) detail.hidden = true;
      $$('#gantt [data-bar-aktivitas]').forEach((b) => b.classList.remove('terpilih'));
      return;
    }

    const bar = e.target.closest('[data-bar-aktivitas]');
    if (bar) {
      tampilkanDetailAktivitas(Number(bar.dataset.barAktivitas));
      return;
    }

    const milestoneBar = e.target.closest('[data-bar-milestone]');
    if (milestoneBar) {
      tampilkanDetailMilestone(Number(milestoneBar.dataset.barMilestone));
    }
  });

  /* ================= Submit form modal proyek ================= */

  function endpointForm(form, nilai) {
    const jenis = form.dataset.formProyek;
    if (jenis === 'proyek') {
      return nilai.id ? [`/api/proyek/${nilai.id}`, 'PUT'] : ['/api/proyek', 'POST'];
    }
    if (jenis === 'aktivitas') {
      return nilai.id
        ? [`/api/aktivitas/${nilai.id}`, 'PUT']
        : [`/api/proyek/${form.dataset.projectId}/aktivitas`, 'POST'];
    }
    if (jenis === 'milestone') {
      return nilai.id
        ? [`/api/milestone/${nilai.id}`, 'PUT']
        : [`/api/proyek/${form.dataset.projectId}/milestone`, 'POST'];
    }
    if (jenis === 'dependency') {
      return nilai.id
        ? [`/api/dependency/${nilai.id}`, 'PUT']
        : [`/api/proyek/${form.dataset.projectId}/dependency`, 'POST'];
    }
    if (jenis === 'penggunaan') {
      return nilai.id
        ? [`/api/activity-resources/${nilai.id}`, 'PUT']
        : [`/api/aktivitas/${nilai.activity_id}/resource`, 'POST'];
    }
    if (jenis === 'resource') {
      return nilai.id ? [`/api/sumberdaya/${nilai.id}`, 'PUT'] : ['/api/sumberdaya', 'POST'];
    }
    return [null, null];
  }

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form-proyek]');
    if (!form) return;
    e.preventDefault();

    const modal = form.closest('.modal-latar');
    const nilai = Object.fromEntries(new FormData(form).entries());
    const jenis = form.dataset.formProyek;

    if (jenis === 'penggunaan' && !nilai.id) {
      if (!nilai.activity_id) {
        tampilkanError(form, 'Aktivitas wajib dipilih.');
        return;
      }
      if (!nilai.resource_id) {
        tampilkanError(form, 'Sumber daya wajib dipilih dan harus terdaftar.');
        return;
      }
    }

    const [url, method] = endpointForm(form, nilai);
    if (!url) return;

    const tombolSimpan = form.querySelector('button[type=submit]');
    if (tombolSimpan) tombolSimpan.disabled = true;
    try {
      const hasil = await kirimApi(url, { method, body: nilai });
      if (!hasil.ok) {
        tampilkanError(form, hasil.pesan || 'Data gagal disimpan.');
        return;
      }
      sessionStorage.setItem('toast-sukses', hasil.pesan);
      tutupModal(modal);
      window.location.reload();
    } catch (err) {
      if (err.message !== 'unauthorized') tampilkanError(form, 'Terjadi kesalahan. Coba lagi.');
    } finally {
      if (tombolSimpan) tombolSimpan.disabled = false;
    }
  });

  /* ================= Aksi hapus ================= */

  async function jalankanHapus(url, pesanKonfirmasi) {
    const setuju = await konfirmasi(pesanKonfirmasi);
    if (!setuju) return;
    try {
      const hasil = await kirimApi(url, { method: 'DELETE' });
      if (hasil.ok) {
        sessionStorage.setItem('toast-sukses', hasil.pesan);
        window.location.reload();
      } else {
        tampilkanToast(hasil.pesan || 'Data gagal dihapus.', 'galat');
      }
    } catch (err) {
      if (err.message !== 'unauthorized') tampilkanToast('Terjadi kesalahan. Coba lagi.', 'galat');
    }
  }

  document.addEventListener('click', async (e) => {
    const tombol = e.target.closest('button');
    if (!tombol) return;

    if (tombol.matches('[data-hapus-proyek]')) {
      const tr = tombol.closest('tr');
      if (!tr || !tr.dataset.proyek) return;
      const data = JSON.parse(tr.dataset.proyek);
      await jalankanHapus(
        `/api/proyek/${data.id}`,
        `Hapus proyek ${data.project_code} — ${data.project_name}? Seluruh aktivitas, milestone, dan ketergantungannya ikut terhapus. Tindakan ini tidak bisa dibatalkan.`
      );
      return;
    }

    if (tombol.matches('[data-hapus-aktivitas]')) {
      const tr = tombol.closest('tr');
      if (!tr) return;
      const data = JSON.parse(tr.dataset.aktivitas);
      await jalankanHapus(
        `/api/aktivitas/${data.id}`,
        `Hapus aktivitas ${data.activity_code} — ${data.activity_name}? Ketergantungan dan penggunaan sumber dayanya ikut terhapus.`
      );
      return;
    }

    if (tombol.matches('[data-hapus-milestone]')) {
      const tr = tombol.closest('tr');
      if (!tr) return;
      const data = JSON.parse(tr.dataset.milestone);
      await jalankanHapus(`/api/milestone/${data.id}`, `Hapus milestone "${data.milestone_name}"?`);
      return;
    }

    if (tombol.matches('[data-hapus-dependency]')) {
      const tr = tombol.closest('tr');
      if (!tr) return;
      const data = JSON.parse(tr.dataset.dependency);
      await jalankanHapus(
        `/api/dependency/${data.id}`,
        'Hapus ketergantungan ini? Jadwal CPM akan dihitung ulang.'
      );
      return;
    }

    if (tombol.matches('[data-hapus-penggunaan]')) {
      const tr = tombol.closest('tr');
      if (!tr) return;
      const data = JSON.parse(tr.dataset.penggunaan);
      await jalankanHapus(
        `/api/activity-resources/${data.id}`,
        'Hapus penggunaan sumber daya ini dari aktivitas?'
      );
      return;
    }

    if (tombol.matches('[data-hapus-resource]')) {
      const tr = tombol.closest('tr');
      if (!tr) return;
      const data = JSON.parse(tr.dataset.resource);
      await jalankanHapus(`/api/sumberdaya/${data.id}`, `Hapus sumber daya "${data.resource_name}"?`);
    }
  });

  /* ================= Data jadwal ================= */

  let jadwal = null;
  const elJadwal = document.getElementById('data-jadwal');
  if (elJadwal) {
    try {
      jadwal = JSON.parse(elJadwal.textContent);
    } catch {
      jadwal = null;
    }
  }

  /* ================= Tab ================= */

  function aktifkanTab(nama) {
    const tombol = $$('[data-tab]');
    const pane = $$('[data-pane]');
    if (!tombol.some((b) => b.dataset.tab === nama)) return;
    tombol.forEach((b) => {
      const aktif = b.dataset.tab === nama;
      b.classList.toggle('aktif', aktif);
      b.setAttribute('aria-selected', aktif ? 'true' : 'false');
    });
    pane.forEach((p) => p.classList.toggle('aktif', p.dataset.pane === nama));
    if (nama === 'gantt') pastikanGantt();
    if (nama === 'network') pastikanNetwork();
  }

  /* ================= Gantt Chart ================= */

  const SKALA = { harian: 30, mingguan: 10, bulanan: 3.2 };
  const TINGGI_BARIS = 34;
  const TINGGI_KEPALA = 48;
  let ganttSkala = 'harian';
  let ganttTerpasang = false;
  let ganttAwal = null;

  function pastikanGantt() {
    if (ganttTerpasang || !jadwal) return;
    ganttTerpasang = true;
    gambarGantt();
  }

  function kelompokKepala(awal, jumlahHari, px, kunciDari, labelDari) {
    const sel = [];
    let i = 0;
    while (i < jumlahHari) {
      const d = tambahHari(awal, i);
      const kunci = kunciDari(d);
      const label = labelDari(d);
      let n = 0;
      while (i + n < jumlahHari && kunciDari(tambahHari(awal, i + n)) === kunci) n += 1;
      sel.push({ label, lebar: n * px });
      i += n;
    }
    return sel;
  }

  function gambarGantt() {
    const wadah = document.getElementById('gantt');
    if (!wadah || !jadwal) return;

    const aktivitas = (jadwal.aktivitas || []).filter((a) => a.start_date && a.end_date);
    const milestones = jadwal.milestones || [];
    if (!aktivitas.length && !milestones.length) {
      wadah.innerHTML = '<p class="teks-bantu">Belum ada data jadwal untuk ditampilkan di Gantt Chart.</p>';
      return;
    }

    const px = SKALA[ganttSkala] || SKALA.harian;
    let awal = null;
    let akhir = null;
    const sertakan = (iso) => {
      const d = keDate(iso);
      if (!d) return;
      if (!awal || d < awal) awal = d;
      if (!akhir || d > akhir) akhir = d;
    };
    aktivitas.forEach((a) => {
      sertakan(a.start_date);
      sertakan(a.end_date);
    });
    milestones.forEach((m) => sertakan(m.target_date));
    if (!awal || !akhir) {
      wadah.innerHTML = '<p class="teks-bantu">Belum ada tanggal jadwal untuk ditampilkan.</p>';
      return;
    }
    awal = tambahHari(awal, -2);
    akhir = tambahHari(akhir, 2);
    ganttAwal = awal;
    const jumlahHari = Math.max(1, selisihHari(awal, akhir) + 1);
    const lebar = Math.max(320, jumlahHari * px);

    /* ---- Kepala timeline ---- */
    const kunciBulan = (d) => `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    const labelBulan = (d) => `${NAMA_BULAN_PANJANG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    const kunciTahun = (d) => String(d.getUTCFullYear());
    const labelTahun = (d) => String(d.getUTCFullYear());
    let kepalaAtas = [];
    let kepalaBawah = [];

    if (ganttSkala === 'harian') {
      kepalaAtas = kelompokKepala(awal, jumlahHari, px, kunciBulan, labelBulan);
      for (let j = 0; j < jumlahHari; j += 1) {
        const d = tambahHari(awal, j);
        const hari = d.getUTCDay();
        kepalaBawah.push({
          label: String(d.getUTCDate()),
          lebar: px,
          kelas: hari === 0 ? 'libur' : hari === 6 ? 'sabtu' : '',
        });
      }
    } else if (ganttSkala === 'mingguan') {
      kepalaAtas = kelompokKepala(awal, jumlahHari, px, kunciBulan, labelBulan);
      for (let j = 0; j < jumlahHari; j += 7) {
        const d = tambahHari(awal, j);
        const n = Math.min(7, jumlahHari - j);
        kepalaBawah.push({
          label: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`,
          lebar: n * px,
          kelas: '',
        });
      }
    } else {
      kepalaAtas = kelompokKepala(awal, jumlahHari, px, kunciTahun, labelTahun);
      kepalaBawah = kelompokKepala(awal, jumlahHari, px, kunciBulan, (d) => {
        const nm = NAMA_BULAN_PANJANG[d.getUTCMonth()];
        return px < 5 ? nm.slice(0, 3) : nm;
      });
    }

    /* ---- Baris kiri & kanan ---- */
    const baris = [];
    const petaBar = new Map();
    let ySekarang = 0;

    for (const a of aktivitas) {
      const mulai = keDate(a.start_date);
      const selesai = keDate(a.end_date);
      if (!mulai || !selesai) continue;
      const kiri = selisihHari(awal, mulai) * px;
      const lebarBar = Math.max(6, (selisihHari(mulai, selesai) + 1) * px);
      const y = ySekarang;
      petaBar.set(a.id, { x: kiri, w: lebarBar, y: y + TINGGI_BARIS / 2 });

      let kelas = 'bar bar-normal';
      if (a.punya_anak) kelas = 'bar bar-induk';
      else if (a.progress >= 100) kelas = 'bar bar-selesai';
      else if (a.terlambat) kelas = 'bar bar-terlambat';
      else if (a.progress > 0) kelas = 'bar bar-berjalan';
      if (a.critical && !a.punya_anak) kelas += ' bar-kritis';

      const progres = Math.max(0, Math.min(100, Number(a.progress) || 0));
      const judulBar = `${a.activity_code} — ${a.activity_name}\nDurasi: ${a.duration} hari kerja\n${tglPendek(
        a.start_date
      )} s/d ${tglPendek(a.end_date)}\nProgress: ${progres}%${a.critical ? '\nJalur kritis' : ''}${
        a.terlambat ? '\nTerlambat' : ''
      }`;
      const labelBar = (selisihHari(mulai, selesai) + 1) * px >= 58 ? `${escHtml(a.activity_code)} · ${progres}%` : '';

      baris.push({
        tinggi: TINGGI_BARIS,
        kiri: `<div class="gantt-baris-kiri" style="height:${TINGGI_BARIS}px">
          <span class="gantt-nama" style="padding-left:${8 + (a.depth || 0) * 12}px" title="${escHtml(
          a.activity_code + ' — ' + a.activity_name
        )}">${escHtml(a.activity_code)} · ${escHtml(a.activity_name)}</span>
          <span class="gantt-durasi">${a.duration}h</span>
        </div>`,
        kanan: `<div class="gantt-baris" style="height:${TINGGI_BARIS}px">
          <button type="button" class="${kelas}" style="left:${kiri}px;width:${lebarBar}px" data-bar-aktivitas="${
          a.id
        }" title="${escHtml(judulBar)}" aria-label="${escHtml('Lihat detail ' + a.activity_name)}">
            <span class="bar-progress" style="width:${progres}%"></span>
            ${labelBar ? `<span class="bar-teks">${labelBar}</span>` : ''}
          </button>
        </div>`,
      });
      ySekarang += TINGGI_BARIS;
    }

    if (milestones.length) {
      baris.push({
        tinggi: 26,
        kiri: '<div class="gantt-baris-kiri gantt-pemisah">Milestone</div>',
        kanan: '<div class="gantt-baris gantt-pemisah"></div>',
      });
      ySekarang += 26;
      for (const m of milestones) {
        const d = keDate(m.target_date);
        if (!d) continue;
        const x = selisihHari(awal, d) * px + px / 2;
        const tercapai = m.status === 'tercapai';
        const lewat = !tercapai && m.target_date < new Date().toISOString().slice(0, 10);
        const kelas = `milestone-tanda${tercapai ? ' tercapai' : ''}${lewat ? ' lewat' : ''}`;
        baris.push({
          tinggi: TINGGI_BARIS,
          kiri: `<div class="gantt-baris-kiri" style="height:${TINGGI_BARIS}px">
            <span class="gantt-nama gantt-nama-milestone" title="${escHtml(m.milestone_name)}">🏁 ${escHtml(
            m.milestone_name
          )}</span>
            <span class="gantt-durasi">${tglPendek(m.target_date)}</span>
          </div>`,
          kanan: `<div class="gantt-baris" style="height:${TINGGI_BARIS}px">
            <button type="button" class="${kelas}" style="left:${x}px" data-bar-milestone="${
            m.id
          }" title="${escHtml(
            `Milestone: ${m.milestone_name}\nTarget: ${tglPendek(m.target_date)}\nStatus: ${
              tercapai ? 'Tercapai' : 'Belum'
            }`
          )}" aria-label="${escHtml('Lihat detail milestone ' + m.milestone_name)}"></button>
          </div>`,
        });
        ySekarang += TINGGI_BARIS;
      }
    }

    const tinggiIsi = ySekarang;

    /* ---- Garis ketergantungan ---- */
    const elemenPanah = [];
    for (const d of jadwal.dependencies || []) {
      const p = petaBar.get(d.predecessor_id);
      const s = petaBar.get(d.successor_id);
      if (!p || !s) continue;
      let fx = p.x + p.w;
      let tx = s.x;
      if (d.dependency_type === 'SS') {
        fx = p.x;
        tx = s.x;
      } else if (d.dependency_type === 'FF') {
        fx = p.x + p.w;
        tx = s.x + s.w;
      } else if (d.dependency_type === 'SF') {
        fx = p.x;
        tx = s.x + s.w;
      }
      const fy = p.y;
      const ty = s.y;
      let jalur;
      if (tx >= fx + 8) {
        if (Math.abs(fy - ty) < 2) {
          jalur = `M ${fx} ${fy} L ${tx} ${ty}`;
        } else {
          const mx = fx + 8;
          jalur = `M ${fx} ${fy} L ${mx} ${fy} L ${mx} ${ty} L ${tx} ${ty}`;
        }
      } else {
        const mx = fx + 8;
        const my = ty + (ty >= fy ? -TINGGI_BARIS / 2 : TINGGI_BARIS / 2);
        jalur = `M ${fx} ${fy} L ${mx} ${fy} L ${mx} ${my} L ${tx - 8} ${my} L ${tx - 8} ${ty} L ${tx} ${ty}`;
      }
      const kritis = d.critical ? ' kritis' : '';
      elemenPanah.push(
        `<path d="${jalur}" class="gantt-panah${kritis}" marker-end="url(#panah-gantt${
          d.critical ? '-kritis' : ''
        })"></path>`
      );
      const lx = (fx + tx) / 2;
      const ly = (fy + ty) / 2 - 5;
      const labelLag = `${d.dependency_type}${d.lag ? (d.lag > 0 ? '+' : '') + d.lag : ''}`;
      elemenPanah.push(`<text x="${lx}" y="${ly}" class="gantt-label-panah">${escHtml(labelLag)}</text>`);
    }

    const svg = `<svg class="gantt-svg" width="${lebar}" height="${tinggiIsi}" viewBox="0 0 ${lebar} ${tinggiIsi}" aria-hidden="true">
      <defs>
        <marker id="panah-gantt" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" class="panah-kepala"></path></marker>
        <marker id="panah-gantt-kritis" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" class="panah-kepala kritis"></path></marker>
      </defs>
      ${elemenPanah.join('')}
    </svg>`;

    wadah.innerHTML = `
      <div class="gantt-grid">
        <div class="gantt-kiri">
          <div class="gantt-kepala-kiri" style="height:${TINGGI_KEPALA}px">Aktivitas</div>
          ${baris.map((b) => b.kiri).join('')}
        </div>
        <div class="gantt-kanan">
          <div class="gantt-kanvas" style="width:${lebar}px">
            <div class="gantt-kepala" style="width:${lebar}px;height:${TINGGI_KEPALA}px">
              <div class="gantt-kepala-atas">${kepalaAtas
                .map((c) => `<span style="width:${c.lebar}px">${escHtml(c.label)}</span>`)
                .join('')}</div>
              <div class="gantt-kepala-bawah">${kepalaBawah
                .map(
                  (c) =>
                    `<span class="${c.kelas || ''}" style="width:${c.lebar}px">${escHtml(c.label)}</span>`
                )
                .join('')}</div>
            </div>
            <div class="gantt-isi" style="width:${lebar}px;height:${tinggiIsi}px">
              ${baris.map((b) => b.kanan).join('')}
              ${svg}
            </div>
          </div>
        </div>
      </div>`;
  }

  function gulirGanttKeHariIni() {
    const kanan = $('.gantt-kanan');
    if (!kanan || !ganttAwal) return;
    const px = SKALA[ganttSkala] || SKALA.harian;
    const hariIni = new Date();
    const today = new Date(Date.UTC(hariIni.getFullYear(), hariIni.getMonth(), hariIni.getDate()));
    const posisi = selisihHari(ganttAwal, today) * px;
    kanan.scrollTo({ left: Math.max(0, posisi - 80), behavior: 'smooth' });
  }

  function tampilkanDetailAktivitas(id) {
    const detail = document.getElementById('gantt-detail');
    if (!detail || !jadwal) return;
    const a = (jadwal.aktivitas || []).find((x) => Number(x.id) === Number(id));
    if (!a) return;
    const status = a.terlambat
      ? 'Terlambat'
      : a.progress >= 100
      ? 'Selesai'
      : a.progress > 0
      ? 'Berjalan'
      : 'Belum';
    detail.hidden = false;
    detail.innerHTML = `<div class="detail-kepala">
        <strong>${escHtml(a.activity_code)} — ${escHtml(a.activity_name)}</strong>
        <button type="button" class="tombol tombol-kecil tombol-sekunder" data-tutup-detail-gantt>Tutup</button>
      </div>
      <div class="detail-grid">
        <div><span>Durasi</span><strong>${a.duration} hari kerja</strong></div>
        <div><span>Mulai (ES)</span><strong>${tglPendek(a.es_date || a.start_date)}</strong></div>
        <div><span>Selesai (EF)</span><strong>${tglPendek(a.ef_date || a.end_date)}</strong></div>
        <div><span>Progress</span><strong>${a.progress}%</strong></div>
        <div><span>Total Float</span><strong>${
          a.total_float == null ? '-' : `${a.total_float} hari`
        }</strong></div>
        <div><span>Status</span><strong>${status}</strong></div>
      </div>`;
    $$('#gantt [data-bar-aktivitas]').forEach((b) =>
      b.classList.toggle('terpilih', Number(b.dataset.barAktivitas) === Number(a.id))
    );
  }

  function tampilkanDetailMilestone(id) {
    const detail = document.getElementById('gantt-detail');
    if (!detail || !jadwal) return;
    const m = (jadwal.milestones || []).find((x) => Number(x.id) === Number(id));
    if (!m) return;
    detail.hidden = false;
    detail.innerHTML = `<div class="detail-kepala">
        <strong>🏁 ${escHtml(m.milestone_name)}</strong>
        <button type="button" class="tombol tombol-kecil tombol-sekunder" data-tutup-detail-gantt>Tutup</button>
      </div>
      <div class="detail-grid">
        <div><span>Target</span><strong>${tglPendek(m.target_date)}</strong></div>
        <div><span>Status</span><strong>${m.status === 'tercapai' ? 'Tercapai' : 'Belum'}</strong></div>
        <div><span>Aktivitas terkait</span><strong>${
          m.activity_code ? `${escHtml(m.activity_code)} — ${escHtml(m.activity_name)}` : '-'
        }</strong></div>
      </div>${m.description ? `<p class="teks-bantu">${escHtml(m.description)}</p>` : ''}`;
  }

  /* ================= Network Diagram ================= */

  let networkTerpasang = false;
  let netSkala = 1;
  let netTx = 0;
  let netTy = 0;
  let netSvg = null;
  let netG = null;

  function pastikanNetwork() {
    if (networkTerpasang || !jadwal) return;
    networkTerpasang = true;
    gambarNetwork();
  }

  function terapkanTransformNet() {
    if (netG) {
      netG.setAttribute('transform', `translate(${netTx},${netTy}) scale(${netSkala})`);
    }
  }

  function ubahZoomNet(aksi) {
    if (!netSvg || !netG) return;
    if (aksi === 'reset') {
      netSkala = 1;
      netTx = 0;
      netTy = 0;
    } else {
      const faktor = aksi === 'masuk' ? 1.2 : 1 / 1.2;
      netSkala = Math.max(0.4, Math.min(2.5, netSkala * faktor));
    }
    terapkanTransformNet();
  }

  function gambarNetwork() {
    const wadah = document.getElementById('network');
    if (!wadah || !jadwal) return;
    const nodes = (jadwal.network && jadwal.network.nodes) || [];
    const edges = (jadwal.network && jadwal.network.edges) || [];
    if (!nodes.length) {
      wadah.innerHTML = '<p class="teks-bantu">Belum ada aktivitas daun untuk digambar di Network Diagram.</p>';
      return;
    }

    const indeks = new Map(nodes.map((n) => [n.id, n]));
    const keluar = new Map(nodes.map((n) => [n.id, []]));
    const masuk = new Map(nodes.map((n) => [n.id, 0]));
    for (const e of edges) {
      if (!indeks.has(e.from) || !indeks.has(e.to)) continue;
      keluar.get(e.from).push(e.to);
      masuk.set(e.to, masuk.get(e.to) + 1);
    }
    const antrean = nodes.filter((n) => masuk.get(n.id) === 0).map((n) => n.id);
    const layer = new Map(nodes.map((n) => [n.id, 0]));
    const urutan = [];
    while (antrean.length) {
      const id = antrean.shift();
      urutan.push(id);
      for (const t of keluar.get(id)) {
        layer.set(t, Math.max(layer.get(t), layer.get(id) + 1));
        masuk.set(t, masuk.get(t) - 1);
        if (masuk.get(t) === 0) antrean.push(t);
      }
    }
    for (const n of nodes) {
      if (!urutan.includes(n.id)) urutan.push(n.id);
    }

    const kelompok = new Map();
    for (const n of nodes) {
      const l = layer.get(n.id);
      if (!kelompok.has(l)) kelompok.set(l, []);
      kelompok.get(l).push(n);
    }
    for (const arr of kelompok.values()) {
      arr.sort((a, b) => String(a.kode).localeCompare(String(b.kode), 'id', { numeric: true }));
    }

    const W = 214;
    const H = 112;
    const GX = 74;
    const GY = 22;
    const PAD = 24;
    const jumlahLayer = Math.max(...kelompok.keys()) + 1;
    const maksBaris = Math.max(...Array.from(kelompok.values()).map((a) => a.length));
    const lebarIsi = PAD * 2 + jumlahLayer * W + (jumlahLayer - 1) * GX;
    const tinggiIsi = PAD * 2 + maksBaris * H + (maksBaris - 1) * GY;

    const posisi = new Map();
    for (const [l, arr] of kelompok) {
      const offsetY = ((maksBaris - arr.length) * (H + GY)) / 2;
      arr.forEach((n, i) => {
        posisi.set(n.id, { x: PAD + l * (W + GX), y: PAD + offsetY + i * (H + GY) });
      });
    }

    const jalurEdge = [];
    for (const e of edges) {
      const a = posisi.get(e.from);
      const b = posisi.get(e.to);
      if (!a || !b) continue;
      const x1 = a.x + W;
      const y1 = a.y + H / 2;
      const x2 = b.x;
      const y2 = b.y + H / 2;
      const cx = Math.max(30, Math.abs(x2 - x1) / 2);
      const d = `M ${x1} ${y1} C ${x1 + cx} ${y1}, ${x2 - cx} ${y2}, ${x2} ${y2}`;
      const kritis = e.critical ? ' kritis' : '';
      jalurEdge.push(
        `<path d="${d}" class="net-panah${kritis}" marker-end="url(#panah-net${
          e.critical ? '-kritis' : ''
        })"></path>`
      );
      const lx = (x1 + x2) / 2;
      const ly = (y1 + y2) / 2 - 6;
      jalurEdge.push(
        `<text x="${lx}" y="${ly}" class="net-label">${escHtml(
          `${e.type}${e.lag ? (e.lag > 0 ? '+' : '') + e.lag : ''}`
        )}</text>`
      );
    }

    const nodeHtml = nodes
      .map((n) => {
        const p = posisi.get(n.id);
        const kritis = n.critical ? ' kritis' : '';
        const judul = `${n.kode} — ${n.nama}\nDurasi: ${n.duration} hari kerja\nES: ${tglPendek(
          n.es_date
        )}  EF: ${tglPendek(n.ef_date)}\nLS: ${tglPendek(n.ls_date)}  LF: ${tglPendek(
          n.lf_date
        )}\nTotal Float: ${n.total_float} hari\nFree Float: ${n.free_float} hari`;
        return `<g class="net-node${kritis}" transform="translate(${p.x},${p.y})">
          <title>${escHtml(judul)}</title>
          <rect width="${W}" height="${H}" rx="10" class="net-kotak"></rect>
          <path d="M 0 10 Q 0 0 10 0 L ${W - 10} 0 Q ${W} 0 ${W} 10 L ${W} 26 L 0 26 Z" class="net-kepala"></path>
          <text x="10" y="18" class="net-kode">${escHtml(n.kode)}${
          n.critical ? ' • KRITIS' : ''
        }</text>
          <text x="10" y="43" class="net-nama">${escHtml(pendek(n.nama, 30))}</text>
          <text x="10" y="59" class="net-info">Durasi: ${n.duration} hari kerja</text>
          <text x="10" y="73" class="net-info">ES: ${tglPendek(n.es_date)}   EF: ${tglPendek(
          n.ef_date
        )}</text>
          <text x="10" y="87" class="net-info">LS: ${tglPendek(n.ls_date)}   LF: ${tglPendek(
          n.lf_date
        )}</text>
          <text x="10" y="101" class="net-info">Total Float: ${n.total_float} hari</text>
        </g>`;
      })
      .join('');

    wadah.innerHTML = `<svg class="net-svg" id="net-svg" viewBox="0 0 ${lebarIsi} ${tinggiIsi}" preserveAspectRatio="xMinYMin meet" role="img" aria-label="Network diagram proyek">
      <defs>
        <marker id="panah-net" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" class="panah-kepala"></path></marker>
        <marker id="panah-net-kritis" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" class="panah-kepala kritis"></path></marker>
      </defs>
      <g id="net-g">
        ${jalurEdge.join('')}
        ${nodeHtml}
      </g>
    </svg>`;

    netSvg = document.getElementById('net-svg');
    netG = document.getElementById('net-g');
    netSkala = 1;
    netTx = 0;
    netTy = 0;
    terapkanTransformNet();
    pasangGeserNet();
  }

  function pasangGeserNet() {
    if (!netSvg) return;
    let geser = null;
    const skalaLayar = () => {
      const rect = netSvg.getBoundingClientRect();
      const vb = netSvg.viewBox.baseVal;
      if (!vb || !vb.width || !vb.height) return 1;
      return Math.min(rect.width / vb.width, rect.height / vb.height) || 1;
    };
    netSvg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      geser = { x: e.clientX, y: e.clientY, tx: netTx, ty: netTy };
      if (netSvg.setPointerCapture) netSvg.setPointerCapture(e.pointerId);
      netSvg.classList.add('menggeser');
    });
    netSvg.addEventListener('pointermove', (e) => {
      if (!geser) return;
      const s = skalaLayar();
      netTx = geser.tx + (e.clientX - geser.x) / s;
      netTy = geser.ty + (e.clientY - geser.y) / s;
      terapkanTransformNet();
    });
    const selesai = () => {
      geser = null;
      netSvg.classList.remove('menggeser');
    };
    netSvg.addEventListener('pointerup', selesai);
    netSvg.addEventListener('pointercancel', selesai);
    netSvg.addEventListener('pointerleave', selesai);
  }

  /* ================= Tab awal ================= */

  const hashAwal = window.location.hash.replace('#', '');
  if (hashAwal && $$('[data-tab]').some((b) => b.dataset.tab === hashAwal)) {
    aktifkanTab(hashAwal);
  }
})();
