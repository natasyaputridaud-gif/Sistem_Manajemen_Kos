'use strict';

const { esc, layout, kartuStatistik, kosong } = require('./layout');
const { modalKonfirmasiMarkup } = require('./admin');

/* ---------------- Helper tampilan ---------------- */

function tglPendek(iso) {
  if (!iso) return '-';
  const s = String(iso).slice(0, 10);
  const [y, m, d] = s.split('-');
  if (!y || !m || !d) return esc(s);
  return `${d}/${m}/${y}`;
}

function jsonAman(nilai) {
  return JSON.stringify(nilai)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function batangProgress(nilai) {
  const n = Math.max(0, Math.min(100, Math.round(Number(nilai) || 0)));
  return `<div class="progress-wrap">
    <div class="progress" role="progressbar" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="100"><span style="width:${n}%"></span></div>
    <small>${n}%</small>
  </div>`;
}

function badgeStatusProyek(status) {
  const label = {
    perencanaan: 'Perencanaan',
    berjalan: 'Berjalan',
    tertunda: 'Tertunda',
    selesai: 'Selesai',
  }[status] || status;
  const kelas = {
    perencanaan: 'badge-info',
    berjalan: 'badge-proses',
    tertunda: 'badge-terlambat',
    selesai: 'badge-selesai',
  }[status] || 'badge-info';
  return `<span class="badge ${kelas}">${esc(label)}</span>`;
}

function badgeStatusAktivitas(a) {
  if (a.terlambat) return '<span class="badge badge-terlambat">Terlambat</span>';
  if (a.progress >= 100) return '<span class="badge badge-selesai">Selesai</span>';
  if (a.progress > 0) return '<span class="badge badge-proses">Berjalan</span>';
  return '<span class="badge badge-info">Belum</span>';
}

function modalProyek({ id, judul, formAttr, isi, labelSimpan = 'Simpan', lebar = false }) {
  return `<div class="modal-latar" id="${esc(id)}" hidden>
    <div class="modal${lebar ? ' modal-lebar' : ''}" role="dialog" aria-modal="true" aria-labelledby="${esc(id)}-judul">
      <div class="modal-kepala">
        <h2 id="${esc(id)}-judul">${esc(judul)}</h2>
        <button type="button" class="tombol-ikon modal-tutup" data-tutup aria-label="Tutup">✕</button>
      </div>
      <form class="modal-isi" ${formAttr} novalidate>
        <div class="pesanan-error" data-pesanan-error hidden></div>
        ${isi}
        <div class="modal-aksi">
          <button type="button" class="tombol tombol-sekunder" data-tutup>Batal</button>
          <button type="submit" class="tombol tombol-utama">${esc(labelSimpan)}</button>
        </div>
      </form>
    </div>
  </div>`;
}

function opsiKamar(kamar, terpilih = null) {
  const daftar = kamar
    .map(
      (r) =>
        `<option value="${r.id}"${String(terpilih) === String(r.id) ? ' selected' : ''}>${esc(r.nomor)} — ${esc(r.tipe)}</option>`
    )
    .join('');
  return `<option value="">— Tidak terkait kamar —</option>${daftar}`;
}

function isiFormProyek(proyek, kamar) {
  const p = proyek || {};
  return `
    <input type="hidden" name="id" value="${p.id ? esc(p.id) : ''}">
    <div class="isian-ganda">
      <label class="isian"><span>Kode proyek <b class="wajib">*</b></span>
        <input name="project_code" required maxlength="30" placeholder="cth. PRJ-001" value="${esc(p.project_code || '')}"></label>
      <label class="isian"><span>Jenis proyek <b class="wajib">*</b></span>
        <input name="project_type" required maxlength="60" list="daftar-jenis-proyek" placeholder="cth. Renovasi Kamar" value="${esc(p.project_type || '')}">
        <datalist id="daftar-jenis-proyek">
          <option value="Renovasi Kamar"><option value="Perbaikan Fasilitas"><option value="Pemeliharaan Bangunan">
          <option value="Pengadaan Perlengkapan"><option value="Pengecatan"><option value="Perbaikan Instalasi">
          <option value="Pengembangan Fasilitas">
        </datalist></label>
    </div>
    <label class="isian"><span>Nama proyek <b class="wajib">*</b></span>
      <input name="project_name" required maxlength="150" placeholder="cth. Renovasi Kamar A1" value="${esc(p.project_name || '')}"></label>
    <div class="isian-ganda">
      <label class="isian"><span>Tanggal mulai <b class="wajib">*</b></span>
        <input name="start_date" type="date" required value="${esc(p.start_date || '')}">
        <small class="teks-bantu">Hari kerja: Senin–Sabtu; Minggu dan hari libur nasional libur.</small></label>
      <label class="isian"><span>Status</span>
        <select name="status">
          ${['perencanaan', 'berjalan', 'tertunda', 'selesai']
            .map(
              (s) =>
                `<option value="${s}"${(p.status || 'perencanaan') === s ? ' selected' : ''}>${
                  { perencanaan: 'Perencanaan', berjalan: 'Berjalan', tertunda: 'Tertunda', selesai: 'Selesai' }[s]
                }</option>`
            )
            .join('')}
        </select></label>
    </div>
    <div class="isian-ganda">
      <label class="isian"><span>Lokasi</span>
        <input name="location" maxlength="150" placeholder="cth. Lantai 1" value="${esc(p.location || '')}"></label>
      <label class="isian"><span>Kamar terkait (opsional)</span>
        <select name="room_id">${opsiKamar(kamar, p.room_id)}</select></label>
    </div>
    <label class="isian"><span>Deskripsi</span>
      <textarea name="description" rows="3" placeholder="Tujuan dan ruang lingkup proyek">${esc(p.description || '')}</textarea></label>`;
}

function dataProyekEdit(p) {
  return esc(
    JSON.stringify({
      id: p.id,
      project_code: p.project_code,
      project_name: p.project_name,
      project_type: p.project_type,
      location: p.location,
      room_id: p.room_id,
      start_date: p.start_date,
      status: p.status,
      description: p.description,
    })
  );
}

function opsiAktivitas(aktivitas, { terpilih = null, kosong = '— Tanpa induk —', hanyaDaun = false } = {}) {
  const daftar = aktivitas.filter((a) => !hanyaDaun || a.daun);
  const opsi = daftar
    .map(
      (a) =>
        `<option value="${a.id}"${String(terpilih) === String(a.id) ? ' selected' : ''}>${'· '.repeat(a.depth)}${esc(
          a.activity_code
        )} — ${esc(a.activity_name)}</option>`
    )
    .join('');
  return `<option value="">${esc(kosong)}</option>${opsi}`;
}

/* ================= Daftar proyek (dashboard SIMKOS) ================= */

function halamanDaftarProyek({ user, stats, proyek, kamar }) {
  const daftarBerjalan = stats.aktivitasBerjalan.daftar.length
    ? `<ul class="daftar-sederhana">${stats.aktivitasBerjalan.daftar
        .map(
          (a) =>
            `<li><a href="/admin/proyek/${a.project_id}"><strong>${esc(a.activity_code)}</strong> ${esc(
              a.activity_name
            )}</a><span class="teks-redup">${esc(a.project_code)} · ${a.progress}% · selesai ${tglPendek(
              a.end_date
            )}</span></li>`
        )
        .join('')}</ul>`
    : `<p class="teks-bantu">Belum ada aktivitas yang sedang berjalan.</p>`;

  const daftarTerlambat = stats.aktivitasTerlambat.daftar.length
    ? `<ul class="daftar-sederhana">${stats.aktivitasTerlambat.daftar
        .map(
          (a) =>
            `<li><a href="/admin/proyek/${a.project_id}"><strong>${esc(a.activity_code)}</strong> ${esc(
              a.activity_name
            )}</a><span class="teks-redup">${esc(a.project_code)} · ${a.progress}% · lewat ${tglPendek(
              a.end_date
            )}</span></li>`
        )
        .join('')}</ul>`
    : `<p class="teks-bantu">Tidak ada aktivitas yang terlambat.</p>`;

  const baris = proyek
    .map(
      (p) => `<tr data-proyek='${dataProyekEdit(p)}' data-id="${p.id}">
        <td data-label="Kode"><strong>${esc(p.project_code)}</strong></td>
        <td data-label="Proyek">${esc(p.project_name)}
          <br><span class="teks-redup">${esc(p.project_type)}${p.room_nomor ? ` · Kamar ${esc(p.room_nomor)}` : ''}</span></td>
        <td data-label="Jadwal">${tglPendek(p.start_date)}<br><span class="teks-redup">s/d ${tglPendek(p.end_date)}</span></td>
        <td data-label="Status">${badgeStatusProyek(p.status)}</td>
        <td data-label="Progress">${batangProgress(p.progress)}</td>
        <td data-label="Aktivitas">${p.jumlah_daun} aktivitas<br><span class="teks-redup">${p.jumlah_milestone} milestone</span></td>
        <td data-label="Aksi" class="kolom-aksi">
          <a class="tombol tombol-kecil tombol-utama" href="/admin/proyek/${p.id}">Detail</a>
          <button type="button" class="tombol tombol-kecil tombol-sekunder" data-ubah-proyek>Ubah</button>
          <button type="button" class="tombol tombol-kecil tombol-bahaya" data-hapus-proyek>Hapus</button>
        </td>
      </tr>`
    )
    .join('');

  const tabel = proyek.length
    ? `<div class="kartu kartu-tanpa-padat">
        <div class="tabel-bungkus">
          <table class="tabel">
            <thead>
              <tr><th>Kode</th><th>Proyek</th><th>Jadwal</th><th>Status</th><th>Progress</th><th>Aktivitas</th><th>Aksi</th></tr>
            </thead>
            <tbody>${baris}</tbody>
          </table>
        </div>
      </div>`
    : kosong({
        pesan: 'Belum ada proyek pengelolaan kos. Tambahkan proyek pertama.',
        aksiHtml:
          '<button type="button" class="tombol tombol-utama" data-tambah-proyek>Tambah proyek pertama</button>',
      });

  const modalTambah = modalProyek({
    id: 'modal-proyek',
    judul: 'Tambah proyek',
    formAttr: 'data-form-proyek="proyek"',
    isi: isiFormProyek(null, kamar),
    lebar: true,
  });

  const body = `
  <div class="kepala-halaman">
    <div>
      <h1>Manajemen proyek</h1>
      <p class="teks-bantu">Rencanakan, jadwalkan, dan pantau kegiatan pengelolaan serta pengembangan kos.</p>
    </div>
    <div class="aksi-cepat">
      <a class="tombol tombol-sekunder" href="/admin/sumberdaya">Sumber daya</a>
      <button type="button" class="tombol tombol-utama" data-tambah-proyek>+ Tambah proyek</button>
    </div>
  </div>

  <div class="grid-statistik">
    ${kartuStatistik({ label: 'Total proyek', nilai: stats.total, ikon: '📋', warna: 'netral' })}
    ${kartuStatistik({ label: 'Proyek aktif', nilai: stats.berjalan, ikon: '🔨', warna: 'aksen' })}
    ${kartuStatistik({ label: 'Proyek selesai', nilai: stats.selesai, ikon: '✅', warna: 'positif' })}
    ${kartuStatistik({ label: 'Proyek tertunda', nilai: stats.tertunda, ikon: '⏸️', warna: 'aksen' })}
    ${kartuStatistik({ label: 'Progress keseluruhan', nilai: `${stats.progress}%`, ikon: '📈', warna: 'netral' })}
  </div>

  <div class="grid-dua">
    <div class="kartu">
      <h2 class="kartu-judul">Aktivitas sedang berjalan (${stats.aktivitasBerjalan.jumlah})</h2>
      ${daftarBerjalan}
    </div>
    <div class="kartu">
      <h2 class="kartu-judul">Aktivitas terlambat (${stats.aktivitasTerlambat.jumlah})</h2>
      ${daftarTerlambat}
    </div>
  </div>

  <h2 class="judul-bagian">Daftar proyek</h2>
  ${tabel}
  ${modalTambah}
  ${modalKonfirmasiMarkup()}`;

  return layout({
    title: 'Manajemen proyek',
    user,
    active: 'proyek',
    body,
    scripts: '<script src="/proyek.js"></script>',
  });
}

/* ================= Detail proyek ================= */

function halamanDetailProyek({
  user,
  proyek,
  aktivitas,
  milestones,
  dependencies,
  penggunaan,
  resources,
  kamar = [],
  jadwal,
}) {
  const hariIni = new Date().toISOString().slice(0, 10);

  /* ----- Info ringkas ----- */
  const infoProyek = `<div class="kartu">
    <div class="detail-grid">
      <div><span>Jenis proyek</span><strong>${esc(proyek.project_type)}</strong></div>
      <div><span>Lokasi</span><strong>${esc(proyek.location) || '-'}</strong></div>
      <div><span>Kamar terkait</span><strong>${proyek.room_nomor ? `${esc(proyek.room_nomor)} (${esc(proyek.room_tipe)})` : '-'}</strong></div>
      <div><span>Tanggal mulai</span><strong>${tglPendek(proyek.start_date)}</strong></div>
      <div><span>Tanggal selesai (CPM)</span><strong>${tglPendek(proyek.end_date)}</strong></div>
      <div><span>Total durasi</span><strong>${jadwal.ok ? `${jadwal.total_durasi} hari kerja` : '-'}</strong></div>
    </div>
    <div class="detail-progress">
      <span>Progress proyek</span>${batangProgress(jadwal.project.progress)}
    </div>
    ${proyek.description ? `<p class="teks-bantu">${esc(proyek.description)}</p>` : ''}
  </div>`;

  const peringatan = jadwal.ok
    ? ''
    : `<div class="alert alert-error" role="alert">Jadwal belum dapat dihitung: ${esc(jadwal.pesan)}</div>`;

  /* ----- Tab: Aktivitas / WBS ----- */
  const barisAktivitas = aktivitas
    .map((a) => {
      const data = esc(
        JSON.stringify({
          id: a.id,
          parent_id: a.parent_id,
          activity_code: a.activity_code,
          activity_name: a.activity_name,
          description: a.description,
          duration: a.duration,
          progress: a.progress,
          punya_anak: a.punya_anak,
        })
      );
      const nama = `<span class="wbs-nama" style="padding-left:${a.depth * 18}px">${
        a.depth > 0 ? '<span class="wbs-garis" aria-hidden="true">└</span> ' : ''
      }${esc(a.activity_name)}</span>${
        a.punya_anak ? ' <span class="badge badge-info">Induk</span>' : ''
      }${a.critical ? ' <span class="badge badge-kritis">Kritis</span>' : ''}`;
      return `<tr data-aktivitas='${data}'>
        <td data-label="Kode"><strong>${esc(a.activity_code)}</strong></td>
        <td data-label="Aktivitas">${nama}${
          a.description ? `<br><span class="teks-redup">${esc(a.description)}</span>` : ''
        }</td>
        <td data-label="Durasi">${a.duration} hari</td>
        <td data-label="Mulai">${tglPendek(a.start_date)}</td>
        <td data-label="Selesai">${tglPendek(a.end_date)}</td>
        <td data-label="Progress">${batangProgress(a.progress)}</td>
        <td data-label="Status">${badgeStatusAktivitas(a)}</td>
        <td data-label="Aksi" class="kolom-aksi">
          <button type="button" class="tombol tombol-kecil tombol-sekunder" data-edit-aktivitas>Ubah</button>
          <button type="button" class="tombol tombol-kecil tombol-sekunder" data-tambah-aktivitas data-parent="${a.id}">+ Sub</button>
          <button type="button" class="tombol tombol-kecil tombol-bahaya" data-hapus-aktivitas>Hapus</button>
        </td>
      </tr>`;
    })
    .join('');

  const tabelAktivitas = aktivitas.length
    ? `<div class="tabel-bungkus">
        <table class="tabel">
          <thead><tr><th>Kode</th><th>Aktivitas (WBS)</th><th>Durasi</th><th>Mulai</th><th>Selesai</th><th>Progress</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>${barisAktivitas}</tbody>
        </table>
      </div>`
    : kosong({
        pesan: 'Belum ada aktivitas. Tambahkan aktivitas pertama untuk menyusun WBS.',
        aksiHtml:
          '<button type="button" class="tombol tombol-utama" data-tambah-aktivitas>+ Tambah aktivitas</button>',
      });

  const modalAktivitas = modalProyek({
    id: 'modal-aktivitas',
    judul: 'Tambah aktivitas',
    formAttr: `data-form-proyek="aktivitas" data-project-id="${proyek.id}"`,
    lebar: true,
    isi: `
      <input type="hidden" name="id" value="">
      <div class="isian-ganda">
        <label class="isian"><span>Kode aktivitas <b class="wajib">*</b></span>
          <input name="activity_code" required maxlength="30" placeholder="cth. 1.1 atau T1"></label>
        <label class="isian"><span>Aktivitas induk (WBS)</span>
          <select name="parent_id" data-parent-select>${opsiAktivitas(aktivitas)}</select></label>
      </div>
      <label class="isian"><span>Nama aktivitas <b class="wajib">*</b></span>
        <input name="activity_name" required maxlength="150" placeholder="cth. Bongkar keramik lama"></label>
      <label class="isian"><span>Deskripsi</span>
        <textarea name="description" rows="2" placeholder="Rincian pekerjaan"></textarea></label>
      <div class="isian-ganda">
        <label class="isian"><span>Durasi (hari kerja) <b class="wajib">*</b></span>
          <input name="duration" type="number" min="1" max="3650" step="1" required value="1" data-input-durasi></label>
        <label class="isian"><span>Progress (%)</span>
          <input name="progress" type="number" min="0" max="100" step="1" value="0" data-input-progress></label>
      </div>
      <p class="teks-bantu" data-catatan-induk hidden>Durasi dan progress aktivitas induk dihitung otomatis dari subaktivitasnya.</p>
      <p class="teks-bantu">Aktivitas tanpa subaktivitas diproses dalam CPM. Progress menentukan status otomatis (Belum / Berjalan / Selesai).</p>`,
  });

  /* ----- Tab: Milestone ----- */
  const barisMilestone = milestones
    .map((m) => {
      const data = esc(
        JSON.stringify({
          id: m.id,
          milestone_name: m.milestone_name,
          description: m.description,
          target_date: m.target_date,
          activity_id: m.activity_id,
          status: m.status,
        })
      );
      return `<tr data-milestone='${data}'>
        <td data-label="Milestone"><strong>${esc(m.milestone_name)}</strong>${
          m.description ? `<br><span class="teks-redup">${esc(m.description)}</span>` : ''
        }</td>
        <td data-label="Target">${tglPendek(m.target_date)}</td>
        <td data-label="Aktivitas terkait">${m.activity_code ? `${esc(m.activity_code)} — ${esc(m.activity_name)}` : '-'}</td>
        <td data-label="Status">${
          m.status === 'tercapai'
            ? '<span class="badge badge-selesai">Tercapai</span>'
            : m.target_date < hariIni
            ? '<span class="badge badge-terlambat">Belum (lewat target)</span>'
            : '<span class="badge badge-info">Belum</span>'
        }</td>
        <td data-label="Aksi" class="kolom-aksi">
          <button type="button" class="tombol tombol-kecil tombol-sekunder" data-edit-milestone>Ubah</button>
          <button type="button" class="tombol tombol-kecil tombol-bahaya" data-hapus-milestone>Hapus</button>
        </td>
      </tr>`;
    })
    .join('');

  const tabelMilestone = milestones.length
    ? `<div class="tabel-bungkus"><table class="tabel">
        <thead><tr><th>Milestone</th><th>Target</th><th>Aktivitas terkait</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${barisMilestone}</tbody></table></div>`
    : kosong({
        pesan: 'Belum ada milestone untuk proyek ini.',
        aksiHtml: '<button type="button" class="tombol tombol-utama" data-tambah-milestone>+ Tambah milestone</button>',
      });

  const modalMilestone = modalProyek({
    id: 'modal-milestone',
    judul: 'Tambah milestone',
    formAttr: `data-form-proyek="milestone" data-project-id="${proyek.id}"`,
    isi: `
      <input type="hidden" name="id" value="">
      <label class="isian"><span>Nama milestone <b class="wajib">*</b></span>
        <input name="milestone_name" required maxlength="150" placeholder="cth. Rangkaian listrik selesai"></label>
      <label class="isian"><span>Deskripsi</span>
        <textarea name="description" rows="2"></textarea></label>
      <div class="isian-ganda">
        <label class="isian"><span>Target tanggal <b class="wajib">*</b></span>
          <input name="target_date" type="date" required></label>
        <label class="isian"><span>Status</span>
          <select name="status">
            <option value="belum">Belum</option><option value="tercapai">Tercapai</option>
          </select></label>
      </div>
      <label class="isian"><span>Aktivitas terkait (opsional)</span>
        <select name="activity_id">${opsiAktivitas(aktivitas, { kosong: '— Tidak terkait aktivitas —' })}</select></label>`,
  });

  /* ----- Tab: Dependency ----- */
  const labelDependency = { FS: 'FS (Selesai → Mulai)', SS: 'SS (Mulai → Mulai)', FF: 'FF (Selesai → Selesai)', SF: 'SF (Mulai → Selesai)' };
  const barisDependency = dependencies
    .map((d) => {
      const data = esc(
        JSON.stringify({
          id: d.id,
          predecessor_id: d.predecessor_id,
          successor_id: d.successor_id,
          dependency_type: d.dependency_type,
          lag: d.lag,
        })
      );
      return `<tr data-dependency='${data}'>
        <td data-label="Predecessor"><strong>${esc(d.pred_code)}</strong> — ${esc(d.pred_name)}</td>
        <td data-label="Jenis">${labelDependency[d.dependency_type] || esc(d.dependency_type)}</td>
        <td data-label="Lag">${d.lag} hari</td>
        <td data-label="Successor"><strong>${esc(d.succ_code)}</strong> — ${esc(d.succ_name)}</td>
        <td data-label="Aksi" class="kolom-aksi">
          <button type="button" class="tombol tombol-kecil tombol-sekunder" data-edit-dependency>Ubah</button>
          <button type="button" class="tombol tombol-kecil tombol-bahaya" data-hapus-dependency>Hapus</button>
        </td>
      </tr>`;
    })
    .join('');

  const tabelDependency = dependencies.length
    ? `<div class="tabel-bungkus"><table class="tabel">
        <thead><tr><th>Predecessor</th><th>Jenis</th><th>Lag</th><th>Successor</th><th>Aksi</th></tr></thead>
        <tbody>${barisDependency}</tbody></table></div>`
    : kosong({
        pesan: 'Belum ada ketergantungan aktivitas.',
        aksiHtml: '<button type="button" class="tombol tombol-utama" data-tambah-dependency>+ Tambah ketergantungan</button>',
      });

  const opsiJenisDependency = ['FS', 'SS', 'FF', 'SF']
    .map((j) => `<option value="${j}">${labelDependency[j]}</option>`)
    .join('');

  const modalDependency = modalProyek({
    id: 'modal-dependency',
    judul: 'Tambah ketergantungan',
    formAttr: `data-form-proyek="dependency" data-project-id="${proyek.id}"`,
    isi: `
      <input type="hidden" name="id" value="">
      <label class="isian"><span>Aktivitas predecessor (pendahulu) <b class="wajib">*</b></span>
        <select name="predecessor_id" required>${opsiAktivitas(aktivitas, { kosong: '— Pilih aktivitas —', hanyaDaun: true })}</select></label>
      <div class="isian-ganda">
        <label class="isian"><span>Jenis hubungan</span>
          <select name="dependency_type">${opsiJenisDependency}</select></label>
        <label class="isian"><span>Lag (hari kerja)</span>
          <input name="lag" type="number" step="1" value="0" title="Boleh negatif untuk lead"></label>
      </div>
      <label class="isian"><span>Aktivitas successor (lanjutan) <b class="wajib">*</b></span>
        <select name="successor_id" required>${opsiAktivitas(aktivitas, { kosong: '— Pilih aktivitas —', hanyaDaun: true })}</select></label>
      <p class="teks-bantu">Hanya aktivitas tanpa subaktivitas. Sistem menolak ketergantungan ganda, lintas proyek, dan circular dependency.</p>`,
  });

  /* ----- Tab: Sumber daya ----- */
  const barisPenggunaan = penggunaan
    .map((p) => {
      const data = esc(
        JSON.stringify({
          id: p.id,
          activity_id: p.activity_id,
          resource_id: p.resource_id,
          quantity: p.quantity,
          allocation: p.allocation,
          notes: p.notes,
        })
      );
      return `<tr data-penggunaan='${data}'>
        <td data-label="Aktivitas"><strong>${esc(p.activity_code)}</strong> — ${esc(p.activity_name)}</td>
        <td data-label="Sumber daya"><strong>${esc(p.resource_name)}</strong><br><span class="teks-redup">${esc(p.resource_type)}</span></td>
        <td data-label="Jumlah">${p.quantity}${p.unit ? ` ${esc(p.unit)}` : ''}</td>
        <td data-label="Alokasi">${esc(p.allocation) || '-'}</td>
        <td data-label="Catatan">${esc(p.notes) || '-'}</td>
        <td data-label="Aksi" class="kolom-aksi">
          <button type="button" class="tombol tombol-kecil tombol-sekunder" data-edit-penggunaan>Ubah</button>
          <button type="button" class="tombol tombol-kecil tombol-bahaya" data-hapus-penggunaan>Hapus</button>
        </td>
      </tr>`;
    })
    .join('');

  const tabelPenggunaan = penggunaan.length
    ? `<div class="tabel-bungkus"><table class="tabel">
        <thead><tr><th>Aktivitas</th><th>Sumber daya</th><th>Jumlah</th><th>Alokasi</th><th>Catatan</th><th>Aksi</th></tr></thead>
        <tbody>${barisPenggunaan}</tbody></table></div>`
    : kosong({
        pesan: 'Belum ada sumber daya yang dialokasikan ke aktivitas proyek ini.',
        aksiHtml:
          resources.length > 0
            ? '<button type="button" class="tombol tombol-utama" data-tambah-penggunaan>+ Tambah penggunaan sumber daya</button>'
            : '<a class="tombol tombol-utama" href="/admin/sumberdaya">Tambah sumber daya dulu</a>',
      });

  const opsiResource = resources.length
    ? resources
        .map(
          (r) =>
            `<option value="${r.id}">${esc(r.resource_name)} — ${esc(r.resource_type)}${r.unit ? ` (${esc(r.unit)})` : ''}</option>`
        )
        .join('')
    : '<option value="">— Belum ada sumber daya —</option>';

  const modalPenggunaan = modalProyek({
    id: 'modal-penggunaan',
    judul: 'Tambah penggunaan sumber daya',
    formAttr: `data-form-proyek="penggunaan" data-project-id="${proyek.id}"`,
    isi: `
      <input type="hidden" name="id" value="">
      <label class="isian" data-baris-aktivitas><span>Aktivitas <b class="wajib">*</b></span>
        <select name="activity_id" required>${opsiAktivitas(aktivitas, { kosong: '— Pilih aktivitas —' })}</select></label>
      <label class="isian" data-baris-resource><span>Sumber daya <b class="wajib">*</b></span>
        <select name="resource_id" required>${opsiResource}</select></label>
      <div class="isian-ganda">
        <label class="isian"><span>Jumlah <b class="wajib">*</b></span>
          <input name="quantity" type="number" min="0" step="0.01" value="1" required></label>
        <label class="isian"><span>Alokasi</span>
          <input name="allocation" maxlength="150" placeholder="cth. 2 orang x 3 hari"></label>
      </div>
      <label class="isian"><span>Catatan</span>
        <textarea name="notes" rows="2" placeholder="Keterangan tambahan"></textarea></label>`,
  });

  /* ----- Tab: CPM ----- */
  const barisCpm = jadwal.hasil
    .map(
      (h) => `<tr${h.critical ? ' class="baris-kritis"' : ''}>
        <td data-label="Kode"><strong>${esc(h.activity_code)}</strong></td>
        <td data-label="Nama aktivitas">${esc(h.activity_name)}</td>
        <td data-label="Durasi">${h.duration} hari</td>
        <td data-label="ES">${tglPendek(h.es_date)}</td>
        <td data-label="EF">${tglPendek(h.ef_date)}</td>
        <td data-label="LS">${tglPendek(h.ls_date)}</td>
        <td data-label="LF">${tglPendek(h.lf_date)}</td>
        <td data-label="Total Float">${h.total_float} hari</td>
        <td data-label="Free Float">${h.free_float} hari</td>
        <td data-label="Jalur Kritis">${
          h.critical ? '<span class="badge badge-kritis">Ya</span>' : '<span class="badge badge-info">Tidak</span>'
        }</td>
      </tr>`
    )
    .join('');

  const isiCpm = jadwal.ok
    ? jadwal.hasil.length
      ? `<div class="cpm-ringkas">
          <div class="cpm-kotak"><span>Total durasi proyek</span><strong>${jadwal.total_durasi} hari kerja</strong></div>
          <div class="cpm-kotak"><span>Mulai kerja</span><strong>${tglPendek(jadwal.mulai)}</strong></div>
          <div class="cpm-kotak"><span>Aktivitas kritis</span><strong>${jadwal.ringkasan.kritis}</strong></div>
        </div>
        <div class="jalur-kritis"><strong>Jalur kritis:</strong> ${
          jadwal.jalur_kritis.length
            ? jadwal.jalur_kritis.map((j) => `<span class="chip-kritis">${j.map(esc).join(' → ')}</span>`).join(' ')
            : '<span class="teks-redup">-</span>'
        }</div>
        <div class="tabel-bungkus"><table class="tabel tabel-cpm">
          <thead><tr><th>Kode Aktivitas</th><th>Nama Aktivitas</th><th>Durasi</th><th>ES</th><th>EF</th><th>LS</th><th>LF</th><th>Total Float</th><th>Free Float</th><th>Jalur Kritis</th></tr></thead>
          <tbody>${barisCpm}</tbody>
        </table></div>
        <p class="teks-bantu">ES/EF/LS/LF berupa tanggal hari kerja. Float dan lag dihitung dalam hari kerja. Aktivitas induk tidak dihitung dalam CPM.</p>`
      : '<p class="teks-bantu">Belum ada aktivitas daun untuk dihitung.</p>'
    : `<div class="alert alert-error">${esc(jadwal.pesan)}</div>`;

  /* ----- Tab: Gantt ----- */
  const legenda = `<div class="legenda">
    <span><i class="warna warna-normal"></i>Normal</span>
    <span><i class="warna warna-kritis"></i>Kritis</span>
    <span><i class="warna warna-selesai"></i>Selesai</span>
    <span><i class="warna warna-berjalan"></i>Berjalan</span>
    <span><i class="warna warna-terlambat"></i>Terlambat</span>
    <span><i class="warna warna-milestone"></i>Milestone</span>
  </div>`;

  const paneGantt = jadwal.ok
    ? `<div class="gantt-alat">
        <div class="segmen" role="group" aria-label="Skala waktu Gantt">
          <button type="button" class="segmen-tombol aktif" data-skala="harian">Harian</button>
          <button type="button" class="segmen-tombol" data-skala="mingguan">Mingguan</button>
          <button type="button" class="segmen-tombol" data-skala="bulanan">Bulanan</button>
        </div>
        <button type="button" class="tombol tombol-kecil tombol-sekunder" data-gulir-gantt>Gulir ke hari ini</button>
      </div>
      ${legenda}
      <div class="gantt-bungkus" id="gantt"></div>
      <div class="gantt-detail" id="gantt-detail" hidden></div>`
    : `<div class="alert alert-error">${esc(jadwal.pesan)}</div>`;

  /* ----- Tab: Network ----- */
  const paneNetwork = jadwal.ok
    ? `<div class="gantt-alat">
        <div class="segmen" role="group" aria-label="Zoom network diagram">
          <button type="button" class="segmen-tombol" data-zoom="masuk" aria-label="Perbesar">+</button>
          <button type="button" class="segmen-tombol" data-zoom="keluar" aria-label="Perkecil">−</button>
          <button type="button" class="segmen-tombol" data-zoom="reset">Reset</button>
        </div>
        <span class="teks-bantu">Tarik diagram untuk menggeser. Garis merah menunjukkan jalur kritis.</span>
      </div>
      <div class="network-bungkus" id="network"></div>`
    : `<div class="alert alert-error">${esc(jadwal.pesan)}</div>`;

  /* ----- Tab: Laporan ----- */
  const akarWbs = aktivitas.filter((a) => a.depth === 0);
  const ringkasan = jadwal.ringkasan;
  const kritisList = aktivitas.filter((a) => a.daun && a.critical);
  const terlambatList = aktivitas.filter((a) => a.terlambat);

  const rekapResource = new Map();
  for (const p of penggunaan) {
    const k = p.resource_id;
    if (!rekapResource.has(k)) {
      rekapResource.set(k, {
        nama: p.resource_name,
        jenis: p.resource_type,
        unit: p.unit,
        jumlah: 0,
        aktivitas: 0,
      });
    }
    const r = rekapResource.get(k);
    r.jumlah += Number(p.quantity) || 0;
    r.aktivitas += 1;
  }

  const paneLaporan = `
    <div class="aksi-cepat laporan-alat">
      <button type="button" class="tombol tombol-sekunder" data-cetak>Cetak laporan</button>
    </div>
    <div class="grid-statistik">
      ${kartuStatistik({ label: 'Aktivitas daun', nilai: ringkasan.jumlahDaun, ikon: '🧱', warna: 'netral' })}
      ${kartuStatistik({ label: 'Selesai', nilai: ringkasan.selesai, ikon: '✅', warna: 'positif' })}
      ${kartuStatistik({ label: 'Berjalan', nilai: ringkasan.berjalan, ikon: '🔨', warna: 'aksen' })}
      ${kartuStatistik({ label: 'Terlambat', nilai: ringkasan.terlambat, ikon: '⚠️', warna: 'aksen' })}
      ${kartuStatistik({ label: 'Milestone tercapai', nilai: `${ringkasan.milestoneTercapai}/${ringkasan.milestone}`, ikon: '🏁', warna: 'netral' })}
    </div>

    <div class="grid-dua">
      <div class="kartu">
        <h3 class="kartu-judul">Progress per kelompok WBS</h3>
        ${
          akarWbs.length
            ? akarWbs
                .map(
                  (a) =>
                    `<div class="laporan-baris"><span>${esc(a.activity_code)} — ${esc(a.activity_name)}</span>${batangProgress(a.progress)}</div>`
                )
                .join('')
            : '<p class="teks-bantu">Belum ada aktivitas.</p>'
        }
      </div>
      <div class="kartu">
        <h3 class="kartu-judul">Milestone</h3>
        ${
          milestones.length
            ? `<ul class="daftar-sederhana">${milestones
                .map(
                  (m) =>
                    `<li><strong>${esc(m.milestone_name)}</strong><span class="teks-redup">Target ${tglPendek(
                      m.target_date
                    )} · ${m.status === 'tercapai' ? 'Tercapai' : 'Belum'}</span></li>`
                )
                .join('')}</ul>`
            : '<p class="teks-bantu">Belum ada milestone.</p>'
        }
      </div>
    </div>

    <div class="grid-dua">
      <div class="kartu">
        <h3 class="kartu-judul">Aktivitas jalur kritis (${kritisList.length})</h3>
        ${
          kritisList.length
            ? `<ul class="daftar-sederhana">${kritisList
                .map(
                  (a) =>
                    `<li><strong>${esc(a.activity_code)}</strong> ${esc(a.activity_name)}<span class="teks-redup">${tglPendek(
                      a.start_date
                    )} – ${tglPendek(a.end_date)} · ${a.duration} hari</span></li>`
                )
                .join('')}</ul>`
            : '<p class="teks-bantu">Tidak ada aktivitas kritis.</p>'
        }
      </div>
      <div class="kartu">
        <h3 class="kartu-judul">Aktivitas terlambat (${terlambatList.length})</h3>
        ${
          terlambatList.length
            ? `<ul class="daftar-sederhana">${terlambatList
                .map(
                  (a) =>
                    `<li><strong>${esc(a.activity_code)}</strong> ${esc(a.activity_name)}<span class="teks-redup">Progress ${a.progress}% · lewat ${tglPendek(
                      a.end_date
                    )}</span></li>`
                )
                .join('')}</ul>`
            : '<p class="teks-bantu">Tidak ada aktivitas terlambat.</p>'
        }
      </div>
    </div>

    <div class="kartu">
      <h3 class="kartu-judul">Penggunaan sumber daya</h3>
      ${
        rekapResource.size
          ? `<div class="tabel-bungkus"><table class="tabel">
              <thead><tr><th>Sumber daya</th><th>Jenis</th><th>Jumlah dialokasikan</th><th>Dipakai aktivitas</th></tr></thead>
              <tbody>${[...rekapResource.values()]
                .map(
                  (r) =>
                    `<tr><td data-label="Sumber daya"><strong>${esc(r.nama)}</strong></td><td data-label="Jenis">${esc(
                      r.jenis
                    )}</td><td data-label="Jumlah">${r.jumlah}${r.unit ? ` ${esc(r.unit)}` : ''}</td><td data-label="Aktivitas">${r.aktivitas}</td></tr>`
                )
                .join('')}</tbody>
            </table></div>`
          : '<p class="teks-bantu">Belum ada sumber daya yang dialokasikan.</p>'
      }
    </div>`;

  /* ----- Rangkaian halaman ----- */
  const body = `
  <div class="kepala-halaman">
    <div>
      <a href="/admin/proyek" class="tautan-kembali">← Daftar proyek</a>
      <h1>${esc(proyek.project_name)}</h1>
      <p class="teks-bantu"><span class="kode-chip">${esc(proyek.project_code)}</span> ${badgeStatusProyek(
    proyek.status
  )} <span class="teks-redup">· ${esc(proyek.project_type)}</span></p>
    </div>
    <div class="aksi-cepat">
      <button type="button" class="tombol tombol-sekunder" data-ubah-proyek data-proyek='${dataProyekEdit(proyek)}'>Ubah proyek</button>
      <button type="button" class="tombol tombol-utama" data-tambah-aktivitas>+ Tambah aktivitas</button>
    </div>
  </div>

  ${infoProyek}
  ${peringatan}

  <div class="tab-nav" role="tablist" aria-label="Bagian proyek">
    <button type="button" class="tab-tombol aktif" role="tab" data-tab="aktivitas">Aktivitas &amp; WBS</button>
    <button type="button" class="tab-tombol" role="tab" data-tab="milestone">Milestone</button>
    <button type="button" class="tab-tombol" role="tab" data-tab="dependency">Ketergantungan</button>
    <button type="button" class="tab-tombol" role="tab" data-tab="sumberdaya">Sumber daya</button>
    <button type="button" class="tab-tombol" role="tab" data-tab="cpm">CPM</button>
    <button type="button" class="tab-tombol" role="tab" data-tab="gantt">Gantt Chart</button>
    <button type="button" class="tab-tombol" role="tab" data-tab="network">Network Diagram</button>
    <button type="button" class="tab-tombol" role="tab" data-tab="laporan">Laporan</button>
  </div>

  <section class="tab-pane aktif" data-pane="aktivitas" role="tabpanel">
    <div class="kartu">
      <div class="kepala-kartu">
        <h2 class="kartu-judul">Struktur aktivitas (Work Breakdown Structure)</h2>
        <button type="button" class="tombol tombol-kecil tombol-utama" data-tambah-aktivitas>+ Tambah aktivitas</button>
      </div>
      <p class="teks-bantu">Gunakan "+ Sub" untuk menambah subaktivitas. Progress induk dihitung dari bobot durasi subaktivitas.</p>
      ${tabelAktivitas}
    </div>
  </section>

  <section class="tab-pane" data-pane="milestone" role="tabpanel">
    <div class="kartu">
      <div class="kepala-kartu">
        <h2 class="kartu-judul">Milestone proyek</h2>
        <button type="button" class="tombol tombol-kecil tombol-utama" data-tambah-milestone>+ Tambah milestone</button>
      </div>
      ${tabelMilestone}
    </div>
  </section>

  <section class="tab-pane" data-pane="dependency" role="tabpanel">
    <div class="kartu">
      <div class="kepala-kartu">
        <h2 class="kartu-judul">Ketergantungan aktivitas</h2>
        <button type="button" class="tombol tombol-kecil tombol-utama" data-tambah-dependency>+ Tambah ketergantungan</button>
      </div>
      <p class="teks-bantu">Jenis: FS (Finish to Start), SS (Start to Start), FF (Finish to Finish), SF (Start to Finish). Jika dependency berubah, CPM, Gantt, dan Network dihitung ulang otomatis.</p>
      ${tabelDependency}
    </div>
  </section>

  <section class="tab-pane" data-pane="sumberdaya" role="tabpanel">
    <div class="kartu">
      <div class="kepala-kartu">
        <h2 class="kartu-judul">Alokasi sumber daya aktivitas</h2>
        <div class="aksi-cepat">
          <a class="tombol tombol-kecil tombol-sekunder" href="/admin/sumberdaya">Kelola sumber daya</a>
          <button type="button" class="tombol tombol-kecil tombol-utama" data-tambah-penggunaan>+ Tambah penggunaan</button>
        </div>
      </div>
      ${tabelPenggunaan}
    </div>
  </section>

  <section class="tab-pane" data-pane="cpm" role="tabpanel">
    <div class="kartu">
      <h2 class="kartu-judul">Hasil perhitungan Critical Path Method (CPM)</h2>
      ${isiCpm}
    </div>
  </section>

  <section class="tab-pane" data-pane="gantt" role="tabpanel">
    <div class="kartu">
      <h2 class="kartu-judul">Gantt Chart</h2>
      ${paneGantt}
    </div>
  </section>

  <section class="tab-pane" data-pane="network" role="tabpanel">
    <div class="kartu">
      <h2 class="kartu-judul">Network Diagram (Activity on Node)</h2>
      ${paneNetwork}
    </div>
  </section>

  <section class="tab-pane" data-pane="laporan" role="tabpanel">
    <div class="kartu laporan-kepala">
      <h2 class="kartu-judul">Laporan perkembangan proyek</h2>
      <p class="teks-bantu">${esc(proyek.project_name)} · ${esc(proyek.project_code)} · dicetak dari data aktual</p>
    </div>
    ${paneLaporan}
  </section>

  <script type="application/json" id="data-jadwal">${jsonAman(jadwal)}</script>

  ${modalProyek({
    id: 'modal-proyek',
    judul: 'Ubah proyek',
    formAttr: 'data-form-proyek="proyek"',
    isi: isiFormProyek(proyek, kamar),
    lebar: true,
  })}
  ${modalAktivitas}
  ${modalMilestone}
  ${modalDependency}
  ${modalPenggunaan}
  ${modalKonfirmasiMarkup()}`;

  return layout({
    title: proyek.project_name,
    user,
    active: 'proyek',
    body,
    scripts: '<script src="/proyek.js"></script>',
  });
}

/* ================= Sumber daya global ================= */

function halamanSumberDaya({ user, resources }) {
  const baris = resources
    .map((r) => {
      const data = esc(
        JSON.stringify({
          id: r.id,
          resource_name: r.resource_name,
          resource_type: r.resource_type,
          unit: r.unit,
          availability: r.availability,
          description: r.description,
        })
      );
      return `<tr data-resource='${data}'>
        <td data-label="Nama"><strong>${esc(r.resource_name)}</strong></td>
        <td data-label="Jenis">${esc(r.resource_type)}</td>
        <td data-label="Satuan">${esc(r.unit) || '-'}</td>
        <td data-label="Ketersediaan">${r.availability}</td>
        <td data-label="Keterangan">${esc(r.description) || '-'}</td>
        <td data-label="Dipakai">${r.jumlah_penggunaan} aktivitas</td>
        <td data-label="Aksi" class="kolom-aksi">
          <button type="button" class="tombol tombol-kecil tombol-sekunder" data-edit-resource>Ubah</button>
          <button type="button" class="tombol tombol-kecil tombol-bahaya" data-hapus-resource>Hapus</button>
        </td>
      </tr>`;
    })
    .join('');

  const tabel = resources.length
    ? `<div class="kartu kartu-tanpa-padat"><div class="tabel-bungkus"><table class="tabel">
        <thead><tr><th>Nama</th><th>Jenis</th><th>Satuan</th><th>Ketersediaan</th><th>Keterangan</th><th>Dipakai</th><th>Aksi</th></tr></thead>
        <tbody>${baris}</tbody></table></div></div>`
    : kosong({
        pesan: 'Belum ada sumber daya. Tambahkan tenaga kerja, material, atau peralatan.',
        aksiHtml: '<button type="button" class="tombol tombol-utama" data-tambah-resource>Tambah sumber daya pertama</button>',
      });

  const modalResource = modalProyek({
    id: 'modal-resource',
    judul: 'Tambah sumber daya',
    formAttr: 'data-form-proyek="resource"',
    isi: `
      <input type="hidden" name="id" value="">
      <div class="isian-ganda">
        <label class="isian"><span>Nama sumber daya <b class="wajib">*</b></span>
          <input name="resource_name" required maxlength="150" placeholder="cth. Tukang bangunan"></label>
        <label class="isian"><span>Jenis <b class="wajib">*</b></span>
          <input name="resource_type" required maxlength="60" list="daftar-jenis-resource" placeholder="cth. Tenaga kerja">
          <datalist id="daftar-jenis-resource">
            <option value="Tenaga kerja"><option value="Tukang bangunan"><option value="Teknisi listrik">
            <option value="Material bangunan"><option value="Cat"><option value="Peralatan renovasi">
            <option value="Perlengkapan kamar">
          </datalist></label>
      </div>
      <div class="isian-ganda">
        <label class="isian"><span>Satuan</span>
          <input name="unit" maxlength="30" placeholder="cth. orang, sak, unit"></label>
        <label class="isian"><span>Ketersediaan</span>
          <input name="availability" type="number" min="0" step="1" value="0"></label>
      </div>
      <label class="isian"><span>Keterangan</span>
        <textarea name="description" rows="2"></textarea></label>`,
  });

  const body = `
  <div class="kepala-halaman">
    <div>
      <a href="/admin/proyek" class="tautan-kembali">← Manajemen proyek</a>
      <h1>Sumber daya</h1>
      <p class="teks-bantu">Daftar sumber daya global yang dapat dipakai di semua proyek.</p>
    </div>
    <button type="button" class="tombol tombol-utama" data-tambah-resource>+ Tambah sumber daya</button>
  </div>

  ${tabel}
  ${modalResource}
  ${modalKonfirmasiMarkup()}`;

  return layout({
    title: 'Sumber daya',
    user,
    active: 'proyek',
    body,
    scripts: '<script src="/proyek.js"></script>',
  });
}

module.exports = { halamanDaftarProyek, halamanDetailProyek, halamanSumberDaya };
