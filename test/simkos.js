'use strict';

/**
 * Uji integrasi end-to-end modul manajemen proyek SIMKOS.
 * Jalankan dengan server aktif:
 *   npm start          (terminal 1)
 *   npm run test:simkos (terminal 2)
 *
 * Uji membuat data sementara berawalan "UJI-" lalu membersihkannya sendiri.
 */

const BASE = process.env.BASE_URL || 'http://localhost:3000';

let lulus = 0;
const gagal = [];

function cek(nama, kondisi, detail = '') {
  if (kondisi) {
    lulus += 1;
    console.log(`  ✓ ${nama}`);
  } else {
    gagal.push(nama);
    console.log(`  ✗ ${nama}${detail ? ` — ${detail}` : ''}`);
  }
}

function dekodeAtribut(teks) {
  return String(teks)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function buatKlien() {
  const cookie = new Map();
  async function minta(method, path, { body = null, form = null, json = false } = {}) {
    const headers = {};
    if (cookie.size) {
      headers.Cookie = Array.from(cookie.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }
    let payload;
    if (json) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body ?? {});
    } else if (form) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      payload = new URLSearchParams(form).toString();
    }
    const res = await fetch(BASE + path, { method, headers, body: payload, redirect: 'manual' });
    for (const sertifikasi of res.headers.getSetCookie?.() || []) {
      const [pasangan] = sertifikasi.split(';');
      const idx = pasangan.indexOf('=');
      const kunci = pasangan.slice(0, idx).trim();
      const nilai = pasangan.slice(idx + 1).trim();
      if (nilai === '' || sertifikasi.includes('Max-Age=0')) cookie.delete(kunci);
      else cookie.set(kunci, nilai);
    }
    const teks = await res.text();
    let data = null;
    try {
      data = JSON.parse(teks);
    } catch {
      data = null;
    }
    return { status: res.status, teks, data, lokasi: res.headers.get('location') };
  }
  return {
    get: (p) => minta('GET', p),
    login: (username, password) => minta('POST', '/login', { form: { username, password } }),
    post: (p, body) => minta('POST', p, { body, json: true }),
    put: (p, body) => minta('PUT', p, { body, json: true }),
    del: (p) => minta('DELETE', p),
    logout: () => minta('POST', '/logout', { form: {} }),
  };
}

function ambilJadwalHalaman(html) {
  const m = html.match(/<script type="application\/json" id="data-jadwal">([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

function ambilAtributData(html, nama) {
  const pola = new RegExp(`data-${nama}='([^']+)'`, 'g');
  const hasil = [];
  for (const m of html.matchAll(pola)) {
    try {
      hasil.push(JSON.parse(dekodeAtribut(m[1])));
    } catch {
      /* abaikan */
    }
  }
  return hasil;
}

function cariAktivitas(jadwal, kode) {
  return (jadwal.aktivitas || []).find((a) => a.activity_code === kode);
}

function cariHasil(jadwal, kode) {
  return (jadwal.hasil || []).find((h) => h.activity_code === kode);
}

async function bersihkanDataUji(pemilik) {
  const halProyek = await pemilik.get('/admin/proyek');
  const proyekUji = ambilAtributData(halProyek.teks, 'proyek').filter(
    (p) => typeof p.project_code === 'string' && p.project_code.toUpperCase().startsWith('UJI-')
  );
  for (const p of proyekUji) await pemilik.del(`/api/proyek/${p.id}`);

  const halSumber = await pemilik.get('/admin/sumberdaya');
  const resourceUji = ambilAtributData(halSumber.teks, 'resource').filter((r) =>
    String(r.resource_name || '').startsWith('Tukang Uji')
  );
  for (const r of resourceUji) await pemilik.del(`/api/sumberdaya/${r.id}`);
  return { proyek: proyekUji.length, resource: resourceUji.length };
}

async function main() {
  /* ================= Autentikasi & persiapan ================= */
  console.log('\n[Persiapan]');
  const tamu = buatKlien();
  const penghuni = buatKlien();
  const pemilik = buatKlien();

  const masukPemilik = await pemilik.login('admin', 'admin123');
  cek('Login pemilik sukses', masukPemilik.status === 302 && masukPemilik.lokasi === '/admin');
  const masukPenghuni = await penghuni.login('budi', 'budi123');
  cek('Login penghuni sukses', masukPenghuni.status === 302 && masukPenghuni.lokasi === '/penghuni');

  const sisa = await bersihkanDataUji(pemilik);
  console.log(`  (info) sisa data uji dibersihkan: ${sisa.proyek} proyek, ${sisa.resource} sumber daya`);

  /* ================= CRUD proyek ================= */
  console.log('\n[Proyek]');
  const proyek1 = await pemilik.post('/api/proyek', {
    project_code: 'UJI-01',
    project_name: 'Renovasi Uji',
    project_type: 'Renovasi Kamar',
    location: 'Lantai Uji',
    room_id: '',
    start_date: '2026-01-05',
    status: 'perencanaan',
    description: 'Proyek uji otomatis SIMKOS.',
  });
  const id1 = proyek1.data?.id;
  cek('Tambah proyek sukses', proyek1.status === 200 && proyek1.data?.ok === true && Number.isInteger(id1) && proyek1.teks.includes('Proyek berhasil ditambahkan.'));

  const ganda = await pemilik.post('/api/proyek', {
    project_code: 'uji-01',
    project_name: 'Duplikat',
    project_type: 'Renovasi Kamar',
    room_id: '',
    start_date: '2026-01-05',
  });
  cek('Kode proyek ganda ditolak', ganda.status === 400 && ganda.teks.includes('Kode proyek sudah dipakai.'));

  const tanggalBuruk = await pemilik.post('/api/proyek', {
    project_code: 'UJI-X',
    project_name: 'Tanggal Buruk',
    project_type: 'Renovasi Kamar',
    room_id: '',
    start_date: '2026-02-30',
  });
  cek('Tanggal mulai tidak valid ditolak', tanggalBuruk.status === 400 && tanggalBuruk.teks.includes('Format tanggal mulai proyek tidak valid.'));

  const tanpaNama = await pemilik.post('/api/proyek', {
    project_code: 'UJI-Y',
    project_name: '',
    project_type: 'Renovasi Kamar',
    room_id: '',
    start_date: '2026-01-05',
  });
  cek('Nama proyek kosong ditolak', tanpaNama.status === 400 && tanpaNama.teks.includes('Nama proyek wajib diisi.'));

  const proyek2 = await pemilik.post('/api/proyek', {
    project_code: 'UJI-02',
    project_name: 'Proyek Pembanding',
    project_type: 'Perbaikan Fasilitas',
    location: '',
    room_id: '',
    start_date: '2026-01-05',
    status: 'perencanaan',
    description: '',
  });
  const id2 = proyek2.data?.id;
  cek('Tambah proyek kedua sukses', proyek2.status === 200 && Number.isInteger(id2));

  const daftarHal = await pemilik.get('/admin/proyek');
  cek('Halaman manajemen proyek terbuka', daftarHal.status === 200);
  cek('Daftar memuat proyek UJI-01', daftarHal.teks.includes('UJI-01') && daftarHal.teks.includes('Renovasi Uji'));
  cek(
    'Dashboard proyek menampilkan 7 indikator',
    ['Total proyek', 'Proyek aktif', 'Proyek selesai', 'Proyek tertunda', 'Progress keseluruhan', 'Aktivitas sedang berjalan', 'Aktivitas terlambat'].every(
      (teks) => daftarHal.teks.includes(teks)
    )
  );

  const dashAdmin = await pemilik.get('/admin');
  cek('Dashboard pemilik memuat ringkasan proyek', dashAdmin.status === 200 && dashAdmin.teks.includes('Proyek pengelolaan') && dashAdmin.teks.includes('Buka manajemen proyek'));

  /* ================= CRUD aktivitas & WBS ================= */
  console.log('\n[Aktivitas & WBS]');
  const t1 = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'T1',
    activity_name: 'Pekerjaan A',
    description: 'Tahap pertama',
    duration: 2,
    progress: 0,
    parent_id: '',
  });
  const idT1 = t1.data?.id;
  cek('Tambah aktivitas T1 sukses', t1.status === 200 && Number.isInteger(idT1));

  const t2 = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'T2',
    activity_name: 'Pekerjaan B',
    description: '',
    duration: 3,
    progress: 0,
    parent_id: '',
  });
  const idT2 = t2.data?.id;
  cek('Tambah aktivitas T2 sukses', t2.status === 200 && Number.isInteger(idT2));

  const kodeGanda = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 't1',
    activity_name: 'Duplikat',
    duration: 1,
    progress: 0,
    parent_id: '',
  });
  cek('Kode aktivitas ganda dalam proyek ditolak', kodeGanda.status === 400 && kodeGanda.teks.includes('Kode aktivitas sudah dipakai di proyek ini.'));

  const durasiNol = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'T0',
    activity_name: 'Durasi Nol',
    duration: 0,
    progress: 0,
    parent_id: '',
  });
  cek('Durasi 0 ditolak', durasiNol.status === 400 && durasiNol.teks.includes('Durasi aktivitas harus bilangan bulat 1 sampai 3650 hari kerja.'));

  const progressSalah = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'T9',
    activity_name: 'Progress Salah',
    duration: 1,
    progress: 120,
    parent_id: '',
  });
  cek('Progress di luar 0-100 ditolak', progressSalah.status === 400 && progressSalah.teks.includes('Progress aktivitas harus bilangan bulat 0 sampai 100.'));

  const induk = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'P',
    activity_name: 'Kelompok Pekerjaan',
    description: 'Aktivitas induk',
    duration: 1,
    progress: 0,
    parent_id: '',
  });
  const idP = induk.data?.id;
  const c1 = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'C1',
    activity_name: 'Sub C1',
    duration: 2,
    progress: 50,
    parent_id: idP,
  });
  const idC1 = c1.data?.id;
  const c2 = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'C2',
    activity_name: 'Sub C2',
    duration: 4,
    progress: 100,
    parent_id: idP,
  });
  const idC2 = c2.data?.id;
  cek('Tambah WBS induk + 2 subaktivitas sukses', induk.status === 200 && c1.status === 200 && c2.status === 200 && Number.isInteger(idP) && Number.isInteger(idC1) && Number.isInteger(idC2));

  const indukSalah = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'CX',
    activity_name: 'Induk Salah',
    duration: 1,
    progress: 0,
    parent_id: 999999,
  });
  cek('Aktivitas induk tak dikenal ditolak', indukSalah.status === 400 && indukSalah.teks.includes('Aktivitas induk tidak ditemukan pada proyek ini.'));

  const x1 = await pemilik.post(`/api/proyek/${id2}/aktivitas`, {
    activity_code: 'X1',
    activity_name: 'Aktivitas Proyek Lain',
    duration: 1,
    progress: 0,
    parent_id: '',
  });
  const idX1 = x1.data?.id;
  cek('Tambah aktivitas di proyek kedua sukses', x1.status === 200 && Number.isInteger(idX1));

  // Progress induk = Σ(durasi sub × progress sub) / Σ durasi sub
  let jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Jadwal proyek dapat diambil', !!jadwal && jadwal.ok === true);
  const pJadwal = cariAktivitas(jadwal, 'P');
  cek('WBS: P menjadi induk berdurasi 6', pJadwal?.punya_anak === true && pJadwal?.duration === 6, JSON.stringify(pJadwal));
  cek('Progress induk berbobot durasi = 83', pJadwal?.progress === 83, `progress=${pJadwal?.progress}`);
  cek('Aktivitas induk tidak masuk hasil CPM', cariHasil(jadwal, 'P') === undefined && jadwal.hasil.length === 4);
  cek('Urutan WBS: P lalu anak menjorok', cariAktivitas(jadwal, 'P')?.depth === 0 && cariAktivitas(jadwal, 'C1')?.depth === 1 && cariAktivitas(jadwal, 'C2')?.depth === 1);
  cek('Status proyek otomatis berjalan', jadwal?.project?.status === 'berjalan');
  cek('Progress proyek berbobot = 45', jadwal?.project?.progress === 45, `progress=${jadwal?.project?.progress}`);
  cek('Total durasi awal = 4 hari kerja', jadwal?.total_durasi === 4);
  cek('Aktivitas selesai berstatus selesai', cariAktivitas(jadwal, 'C2')?.status === 'selesai' && cariAktivitas(jadwal, 'C1')?.status === 'berjalan');

  // Ubah induk: durasi & progress dari input diabaikan, dihitung ulang dari anak
  const ubahInduk = await pemilik.put(`/api/aktivitas/${idP}`, {
    activity_code: 'P',
    activity_name: 'Kelompok Pekerjaan',
    description: 'Aktivitas induk',
    duration: 99,
    progress: 10,
    parent_id: '',
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  const pSetelah = cariAktivitas(jadwal, 'P');
  cek('Ubah induk sukses', ubahInduk.status === 200);
  cek('Durasi & progress induk tetap dihitung dari subaktivitas', pSetelah?.duration === 6 && pSetelah?.progress === 83);

  // Siklus WBS
  const siklusWbs1 = await pemilik.put(`/api/aktivitas/${idP}`, {
    activity_code: 'P',
    activity_name: 'Kelompok Pekerjaan',
    description: '',
    duration: 1,
    progress: 0,
    parent_id: idC1,
  });
  cek('Induk tidak boleh berasal dari subaktivitasnya', siklusWbs1.status === 400 && siklusWbs1.teks.includes('Aktivitas induk tidak boleh berasal dari subaktivitasnya sendiri.'));

  const siklusWbs2 = await pemilik.put(`/api/aktivitas/${idP}`, {
    activity_code: 'P',
    activity_name: 'Kelompok Pekerjaan',
    description: '',
    duration: 1,
    progress: 0,
    parent_id: idP,
  });
  cek('Aktivitas tidak boleh menjadi induk dirinya sendiri', siklusWbs2.status === 400 && siklusWbs2.teks.includes('Aktivitas tidak dapat menjadi induk bagi dirinya sendiri.'));

  /* ================= Dependency FS/SS/FF/SF ================= */
  console.log('\n[Ketergantungan & CPM]');
  const lintasProyek = await pemilik.post(`/api/proyek/${id1}/dependency`, {
    predecessor_id: idT1,
    successor_id: idX1,
    dependency_type: 'FS',
    lag: 0,
  });
  cek('Dependency lintas proyek ditolak', lintasProyek.status === 400 && lintasProyek.teks.includes('harus berasal dari proyek yang sama'));

  const diriSendiri = await pemilik.post(`/api/proyek/${id1}/dependency`, {
    predecessor_id: idT1,
    successor_id: idT1,
    dependency_type: 'FS',
    lag: 0,
  });
  cek('Aktivitas bergantung pada diri sendiri ditolak', diriSendiri.status === 400 && diriSendiri.teks.includes('tidak boleh bergantung pada dirinya sendiri'));

  const keInduk = await pemilik.post(`/api/proyek/${id1}/dependency`, {
    predecessor_id: idT1,
    successor_id: idP,
    dependency_type: 'FS',
    lag: 0,
  });
  cek('Dependency ke aktivitas induk ditolak', keInduk.status === 400 && keInduk.teks.includes('adalah aktivitas induk'));

  const jenisSalah = await pemilik.post(`/api/proyek/${id1}/dependency`, {
    predecessor_id: idT1,
    successor_id: idT2,
    dependency_type: 'XX',
    lag: 0,
  });
  cek('Jenis dependency tidak dikenal ditolak', jenisSalah.status === 400 && jenisSalah.teks.includes('Jenis ketergantungan harus FS, SS, FF, atau SF.'));

  const tambahFs = await pemilik.post(`/api/proyek/${id1}/dependency`, {
    predecessor_id: idT1,
    successor_id: idT2,
    dependency_type: 'FS',
    lag: 0,
  });
  cek('Tambah dependency FS sukses', tambahFs.status === 200 && tambahFs.teks.includes('Ketergantungan berhasil ditambahkan.'));

  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  const depId = jadwal.dependencies[0]?.id;
  const hT1 = cariHasil(jadwal, 'T1');
  const hT2 = cariHasil(jadwal, 'T2');
  cek('FS: total durasi = 5 hari kerja', jadwal.total_durasi === 5, `total=${jadwal.total_durasi}`);
  cek('FS: T1 ES 0 EF 2; T2 ES 2 EF 5', hT1?.es === 0 && hT1?.ef === 2 && hT2?.es === 2 && hT2?.ef === 5, JSON.stringify({ hT1, hT2 }));
  cek('FS: tanggal hari kerja T1 05-06 Jan, T2 07-09 Jan', hT1?.es_date === '2026-01-05' && hT1?.ef_date === '2026-01-06' && hT2?.es_date === '2026-01-07' && hT2?.ef_date === '2026-01-09', JSON.stringify({ hT1, hT2 }));
  cek('FS: T1 & T2 kritis dengan float 0', hT1?.critical === true && hT2?.critical === true && hT1?.total_float === 0 && hT2?.free_float === 0);
  cek('Jalur kritis memuat T1 → T2', jadwal.jalur_kritis.some((j) => j.join('>') === 'T1>T2'), JSON.stringify(jadwal.jalur_kritis));

  const fsGanda = await pemilik.post(`/api/proyek/${id1}/dependency`, {
    predecessor_id: idT1,
    successor_id: idT2,
    dependency_type: 'FS',
    lag: 0,
  });
  cek('Dependency ganda ditolak', fsGanda.status === 400 && fsGanda.teks.includes('sudah ada'));

  const balik = await pemilik.post(`/api/proyek/${id1}/dependency`, {
    predecessor_id: idT2,
    successor_id: idT1,
    dependency_type: 'FS',
    lag: 0,
  });
  cek('Circular dependency ditolak', balik.status === 400 && balik.teks.includes('circular dependency'));

  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Dependency tidak bertambah setelah penolakan', jadwal.dependencies.length === 1);

  const ubahSs = await pemilik.put(`/api/dependency/${depId}`, {
    predecessor_id: idT1,
    successor_id: idT2,
    dependency_type: 'SS',
    lag: 1,
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Ubah dependency ke SS + lag 1 sukses', ubahSs.status === 200);
  const ssT2 = cariHasil(jadwal, 'T2');
  cek('SS+1: T2 ES 1 EF 4, total 4', ssT2?.es === 1 && ssT2?.ef === 4 && jadwal.total_durasi === 4, JSON.stringify({ ssT2, total: jadwal.total_durasi }));
  cek('SS+1: tanggal T2 06-08 Jan', ssT2?.es_date === '2026-01-06' && ssT2?.ef_date === '2026-01-08');

  const ubahFf = await pemilik.put(`/api/dependency/${depId}`, {
    predecessor_id: idT1,
    successor_id: idT2,
    dependency_type: 'FF',
    lag: 1,
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  const ffT2 = cariHasil(jadwal, 'T2');
  cek('Ubah dependency ke FF + lag 1 sukses', ubahFf.status === 200);
  // C2 (durasi 4, tanpa dependency) berjalan paralel sehingga total = 4 dan T2 punya float 1.
  cek('FF+1: T2 ES 0 EF 3, total 4', ffT2?.es === 0 && ffT2?.ef === 3 && jadwal.total_durasi === 4, JSON.stringify({ ffT2, total: jadwal.total_durasi }));
  cek('FF+1: T2 tidak kritis dengan total float 1', ffT2?.critical === false && ffT2?.total_float === 1 && ffT2?.free_float === 1, JSON.stringify(ffT2));

  const ubahT1 = await pemilik.put(`/api/aktivitas/${idT1}`, {
    activity_code: 'T1',
    activity_name: 'Pekerjaan A',
    description: 'Tahap pertama',
    duration: 4,
    progress: 0,
    parent_id: '',
  });
  const ubahSf = await pemilik.put(`/api/dependency/${depId}`, {
    predecessor_id: idT1,
    successor_id: idT2,
    dependency_type: 'SF',
    lag: 0,
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  const sfT2 = cariHasil(jadwal, 'T2');
  const sfT1 = cariHasil(jadwal, 'T1');
  cek('Ubah T1 durasi 4 & dependency SF sukses', ubahT1.status === 200 && ubahSf.status === 200);
  // SF lag 0: EF_T2 >= ES_T1 = 0 sehingga T2 mulai 0 selesai 3; total proyek tetap 4 (C2).
  cek('SF: T1 ES 0 EF 4, T2 ES 0 EF 3', sfT1?.es === 0 && sfT1?.ef === 4 && sfT2?.es === 0 && sfT2?.ef === 3, JSON.stringify({ sfT1, sfT2 }));
  cek('SF: T1 kritis, T2 tidak kritis dengan total float 1', sfT1?.critical === true && sfT2?.critical === false && sfT2?.total_float === 1, JSON.stringify({ sfT1, sfT2 }));

  await pemilik.put(`/api/aktivitas/${idT1}`, {
    activity_code: 'T1',
    activity_name: 'Pekerjaan A',
    description: 'Tahap pertama',
    duration: 2,
    progress: 0,
    parent_id: '',
  });
  const balikFs = await pemilik.put(`/api/dependency/${depId}`, {
    predecessor_id: idT1,
    successor_id: idT2,
    dependency_type: 'FS',
    lag: 0,
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Kembali ke FS: T2 ES 2 EF 5, total 5', balikFs.status === 200 && cariHasil(jadwal, 'T2')?.es === 2 && cariHasil(jadwal, 'T2')?.ef === 5 && jadwal.total_durasi === 5);

  /* ================= Hapus aktivitas & aturan WBS ================= */
  console.log('\n[Hapus aktivitas & aturan WBS]');
  const hapusInduk = await pemilik.del(`/api/aktivitas/${idP}`);
  cek('Aktivitas induk bersubaktivitas tidak bisa dihapus', hapusInduk.status === 400 && hapusInduk.teks.includes('masih memiliki 2 subaktivitas'));

  const subDiKetergantungan = await pemilik.post(`/api/proyek/${id1}/aktivitas`, {
    activity_code: 'T1A',
    activity_name: 'Sub di aktivitas berketergantungan',
    duration: 1,
    progress: 0,
    parent_id: idT1,
  });
  cek('Aktivitas berketergantungan tidak bisa dijadikan induk', subDiKetergantungan.status === 400 && subDiKetergantungan.teks.includes('tidak dapat dijadikan aktivitas induk'));

  const hapusC2 = await pemilik.del(`/api/aktivitas/${idC2}`);
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  const pSetelahHapus = cariAktivitas(jadwal, 'P');
  cek('Hapus subaktivitas C2 sukses', hapusC2.status === 200 && cariAktivitas(jadwal, 'C2') === undefined);
  cek('Progress induk dihitung ulang: 50% durasi 2', pSetelahHapus?.progress === 50 && pSetelahHapus?.duration === 2, JSON.stringify(pSetelahHapus));
  cek('Progress proyek dihitung ulang = 14', jadwal.project.progress === 14, `progress=${jadwal.project.progress}`);

  /* ================= Milestone ================= */
  console.log('\n[Milestone]');
  const milestone1 = await pemilik.post(`/api/proyek/${id1}/milestone`, {
    milestone_name: 'Struktur selesai',
    description: 'Seluruh pekerjaan struktur rampung',
    target_date: '2026-01-09',
    activity_id: idT2,
    status: 'belum',
  });
  cek('Tambah milestone sukses', milestone1.status === 200 && milestone1.teks.includes('Milestone berhasil ditambahkan.'));

  const milestoneKosong = await pemilik.post(`/api/proyek/${id1}/milestone`, {
    milestone_name: '',
    description: '',
    target_date: '2026-01-09',
    activity_id: '',
    status: 'belum',
  });
  cek('Nama milestone kosong ditolak', milestoneKosong.status === 400 && milestoneKosong.teks.includes('Nama milestone wajib diisi.'));

  const milestoneLintas = await pemilik.post(`/api/proyek/${id1}/milestone`, {
    milestone_name: 'Salah proyek',
    description: '',
    target_date: '2026-01-09',
    activity_id: idX1,
    status: 'belum',
  });
  cek('Milestone dengan aktivitas proyek lain ditolak', milestoneLintas.status === 400 && milestoneLintas.teks.includes('Aktivitas terkait tidak ditemukan pada proyek ini.'));

  const milestone2 = await pemilik.post(`/api/proyek/${id1}/milestone`, {
    milestone_name: 'Milestone Uji Hapus',
    description: '',
    target_date: '2026-01-12',
    activity_id: '',
    status: 'belum',
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  const m1 = jadwal.milestones.find((m) => m.milestone_name === 'Struktur selesai');
  const m2 = jadwal.milestones.find((m) => m.milestone_name === 'Milestone Uji Hapus');
  cek('Milestone tersimpan di jadwal dengan aktivitas terkait', m1?.activity_code === 'T2' && m1?.target_date === '2026-01-09' && !!m2);

  const ubahMilestone = await pemilik.put(`/api/milestone/${m1.id}`, {
    milestone_name: 'Struktur selesai',
    description: 'Seluruh pekerjaan struktur rampung',
    target_date: '2026-01-09',
    activity_id: idT2,
    status: 'tercapai',
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Ubah milestone ke tercapai sukses', ubahMilestone.status === 200 && jadwal.milestones.find((m) => m.id === m1.id)?.status === 'tercapai');

  const hapusMilestone = await pemilik.del(`/api/milestone/${m2.id}`);
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Hapus milestone sukses', hapusMilestone.status === 200 && jadwal.milestones.length === 1);

  /* ================= Resource ================= */
  console.log('\n[Sumber daya]');
  const res1 = await pemilik.post('/api/sumberdaya', {
    resource_name: 'Tukang Uji',
    resource_type: 'Tenaga kerja',
    unit: 'orang',
    availability: 2,
    description: 'Sumber daya uji otomatis',
  });
  cek('Tambah sumber daya sukses', res1.status === 200 && res1.teks.includes('Sumber daya berhasil ditambahkan.'));

  const resGanda = await pemilik.post('/api/sumberdaya', {
    resource_name: 'tukang uji',
    resource_type: 'Tenaga kerja',
    unit: 'orang',
    availability: 1,
    description: '',
  });
  cek('Nama sumber daya ganda ditolak', resGanda.status === 400 && resGanda.teks.includes('Nama sumber daya sudah dipakai.'));

  const resSalah = await pemilik.post('/api/sumberdaya', {
    resource_name: 'Sumber Salah',
    resource_type: 'Tenaga kerja',
    unit: '',
    availability: -1,
    description: '',
  });
  cek('Ketersediaan negatif ditolak', resSalah.status === 400 && resSalah.teks.includes('Ketersediaan sumber daya harus bilangan bulat 0 atau lebih.'));

  const halSumber = await pemilik.get('/admin/sumberdaya');
  cek('Halaman sumber daya terbuka dan memuat data', halSumber.status === 200 && halSumber.teks.includes('Tukang Uji'));
  const resUji = ambilAtributData(halSumber.teks, 'resource').find((r) => r.resource_name === 'Tukang Uji');
  const idRes = resUji?.id;
  cek('Dapat id sumber daya', Number.isInteger(idRes));

  const pasang1 = await pemilik.post(`/api/aktivitas/${idT1}/resource`, {
    resource_id: idRes,
    quantity: 2,
    allocation: '2 orang x 2 hari',
    notes: 'Pekerjaan struktur',
  });
  cek('Alokasi sumber daya ke T1 sukses', pasang1.status === 200 && pasang1.teks.includes('Penggunaan sumber daya berhasil ditambahkan.'));

  const pasangGanda = await pemilik.post(`/api/aktivitas/${idT1}/resource`, {
    resource_id: idRes,
    quantity: 1,
    allocation: '',
    notes: '',
  });
  cek('Alokasi ganda pada aktivitas yang sama ditolak', pasangGanda.status === 400 && pasangGanda.teks.includes('sudah dihubungkan dengan aktivitas ini'));

  const pasangTanpa = await pemilik.post(`/api/aktivitas/${idT1}/resource`, {
    resource_id: '',
    quantity: 1,
    allocation: '',
    notes: '',
  });
  cek('Alokasi tanpa sumber daya ditolak', pasangTanpa.status === 400 && pasangTanpa.teks.includes('Sumber daya wajib dipilih'));

  const pasangQtySalah = await pemilik.post(`/api/aktivitas/${idT1}/resource`, {
    resource_id: idRes,
    quantity: -2,
    allocation: '',
    notes: '',
  });
  cek('Jumlah sumber daya negatif ditolak', pasangQtySalah.status === 400 && pasangQtySalah.teks.includes('Jumlah sumber daya harus angka 0 atau lebih.'));

  const pasang2 = await pemilik.post(`/api/aktivitas/${idT2}/resource`, {
    resource_id: idRes,
    quantity: 1,
    allocation: '1 orang',
    notes: '',
  });
  cek('Alokasi sumber daya ke T2 sukses', pasang2.status === 200);

  let halamanDetail = await pemilik.get(`/admin/proyek/${id1}`);
  cek('Halaman detail proyek terbuka', halamanDetail.status === 200 && halamanDetail.teks.includes('Renovasi Uji'));
  const penggunaan = ambilAtributData(halamanDetail.teks, 'penggunaan');
  const pakaiT1 = penggunaan.find((p) => p.activity_id === idT1);
  cek('Penggunaan sumber daya tampil di detail', penggunaan.length === 2 && pakaiT1?.quantity === 2 && halamanDetail.teks.includes('Tukang Uji'));

  const ubahPakai = await pemilik.put(`/api/activity-resources/${pakaiT1.id}`, {
    quantity: 3,
    allocation: '3 orang x 2 hari',
    notes: 'Diubah',
  });
  halamanDetail = await pemilik.get(`/admin/proyek/${id1}`);
  const pakaiT1Baru = ambilAtributData(halamanDetail.teks, 'penggunaan').find((p) => p.id === pakaiT1.id);
  cek('Ubah penggunaan sumber daya sukses', ubahPakai.status === 200 && pakaiT1Baru?.quantity === 3 && halamanDetail.teks.includes('3 orang x 2 hari'));

  const hapusResTerpakai = await pemilik.del(`/api/sumberdaya/${idRes}`);
  cek('Sumber daya yang masih dipakai tidak bisa dihapus', hapusResTerpakai.status === 400 && hapusResTerpakai.teks.includes('masih dipakai oleh 2 aktivitas'));

  /* ================= Konsistensi CPM, Gantt, Network ================= */
  console.log('\n[CPM, Gantt Chart, Network Diagram, Laporan]');
  const apiJadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data;
  halamanDetail = await pemilik.get(`/admin/proyek/${id1}`);
  const jadwalHalaman = ambilJadwalHalaman(halamanDetail.teks);
  cek('API jadwal mengembalikan data CPM', apiJadwal?.ok === true && apiJadwal.data?.ok === true && apiJadwal.data.hasil.length > 0);
  cek('Detail proyek menyematkan data jadwal yang sama dengan API CPM', !!jadwalHalaman && JSON.stringify(jadwalHalaman.hasil) === JSON.stringify(apiJadwal.data.hasil) && JSON.stringify(jadwalHalaman.aktivitas) === JSON.stringify(apiJadwal.data.aktivitas));
  cek('Data Gantt memakai tanggal CPM', jadwalHalaman && cariAktivitas(jadwalHalaman, 'T1')?.start_date === cariHasil(jadwalHalaman, 'T1')?.es_date && cariAktivitas(jadwalHalaman, 'T2')?.end_date === cariHasil(jadwalHalaman, 'T2')?.ef_date);

  const net = jadwalHalaman.network;
  const nodeT1 = net.nodes.find((n) => n.kode === 'T1');
  const nodeT2 = net.nodes.find((n) => n.kode === 'T2');
  const edge = net.edges[0];
  cek(
    'Network: node memuat kode, durasi, ES/EF/LS/LF, Total Float',
    !!nodeT1 &&
      nodeT1.duration === 2 &&
      nodeT1.es_date === '2026-01-05' &&
      nodeT1.ef_date === '2026-01-06' &&
      nodeT1.ls_date === '2026-01-05' &&
      nodeT1.lf_date === '2026-01-06' &&
      nodeT1.total_float === 0 &&
      nodeT1.critical === true
  );
  cek('Network: node hanya aktivitas daun', net.nodes.length === 3 && net.nodes.every((n) => ['T1', 'T2', 'C1'].includes(n.kode)));
  cek('Network: edge = dependency FS T1→T2 dan kritis', !!edge && edge.type === 'FS' && edge.from === idT1 && edge.to === idT2 && edge.lag === 0 && edge.critical === true);
  cek('Network: node T2 ES 2 EF 5', nodeT2?.es_date === '2026-01-07' && nodeT2?.ef_date === '2026-01-09');
  cek('Detail memuat tab CPM, Gantt, Network, Laporan', ['data-tab="cpm"', 'data-tab="gantt"', 'data-tab="network"', 'data-tab="laporan"', 'data-skala="harian"', 'data-skala="mingguan"', 'data-skala="bulanan"', 'data-zoom="masuk"', 'data-zoom="keluar"', 'data-zoom="reset"', 'data-cetak'].every((t) => halamanDetail.teks.includes(t)));
  cek('Detail memuat skrip klien proyek', halamanDetail.teks.includes('<script src="/proyek.js"></script>') && halamanDetail.teks.includes('href="/proyek.css"'));
  cek('Laporan memuat jalur kritis & milestone tercapai', halamanDetail.teks.includes('Aktivitas jalur kritis') && halamanDetail.teks.includes('Struktur selesai') && halamanDetail.teks.includes('Tercapai'));
  cek('Tabel CPM memuat ES/EF/LS/LF/Total Float/Free Float', ['Total Float', 'Free Float', 'Jalur Kritis', 'T1', 'T2'].every((t) => halamanDetail.teks.includes(t)));

  const fileKlien = await fetch(BASE + '/proyek.js');
  const teksKlien = await fileKlien.text();
  cek('Berkas proyek.js & proyek.css dapat dimuat', fileKlien.status === 200 && teksKlien.includes('gambarGantt') && teksKlien.includes('gambarNetwork') && teksKlien.includes('pasangGeserNet'));
  const fileCss = await fetch(BASE + '/proyek.css');
  cek('Berkas proyek.css dapat dimuat', fileCss.status === 200);

  /* ================= Hak akses ================= */
  console.log('\n[Hak akses]');
  cek('Penghuni ditolak di halaman proyek', (await penghuni.get('/admin/proyek')).status === 403);
  cek('Penghuni ditolak di detail proyek', (await penghuni.get(`/admin/proyek/${id1}`)).status === 403);
  cek('Penghuni ditolak di halaman sumber daya', (await penghuni.get('/admin/sumberdaya')).status === 403);
  cek('Penghuni ditolak di API proyek', (await penghuni.post('/api/proyek', { project_code: 'HACK', project_name: 'X', project_type: 'X', start_date: '2026-01-05' })).status === 403);
  cek('Penghuni ditolak di API jadwal', (await penghuni.get(`/api/proyek/${id1}/jadwal`)).status === 403);
  cek('Penghuni ditolak di API aktivitas', (await penghuni.put(`/api/aktivitas/${idT1}`, { activity_code: 'T1', activity_name: 'X', duration: 1 })).status === 403);
  cek('Penghuni ditolak di API sumber daya', (await penghuni.post('/api/sumberdaya', { resource_name: 'X', resource_type: 'X' })).status === 403);
  cek('Penghuni ditolak di API dependency', (await penghuni.del(`/api/dependency/${depId}`)).status === 403);

  const tamuHalaman = await tamu.get('/admin/proyek');
  cek('Tamu di halaman proyek diarahkan ke login', tamuHalaman.status === 302 && String(tamuHalaman.lokasi).startsWith('/login'));
  cek('Tamu di API jadwal → 401', (await tamu.get(`/api/proyek/${id1}/jadwal`)).status === 401);
  cek('Tamu di API sumber daya → 401', (await tamu.post('/api/sumberdaya', { resource_name: 'X', resource_type: 'X' })).status === 401);

  /* ================= Progress otomatis & status proyek ================= */
  console.log('\n[Progress & status otomatis]');
  for (const [id, kode, nama] of [
    [idT1, 'T1', 'Pekerjaan A'],
    [idT2, 'T2', 'Pekerjaan B'],
    [idC1, 'C1', 'Sub C1'],
  ]) {
    await pemilik.put(`/api/aktivitas/${id}`, {
      activity_code: kode,
      activity_name: nama,
      description: '',
      duration: kode === 'C1' ? 2 : kode === 'T1' ? 2 : 3,
      progress: 100,
      parent_id: kode === 'C1' ? idP : '',
    });
  }
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Semua aktivitas selesai → progress proyek 100 & status selesai', jadwal.project.progress === 100 && jadwal.project.status === 'selesai', JSON.stringify(jadwal.project));
  cek('Induk ikut selesai saat semua sub selesai', cariAktivitas(jadwal, 'P')?.progress === 100 && cariAktivitas(jadwal, 'P')?.status === 'selesai');

  await pemilik.put(`/api/aktivitas/${idC1}`, {
    activity_code: 'C1',
    activity_name: 'Sub C1',
    description: '',
    duration: 2,
    progress: 20,
    parent_id: idP,
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Turunkan progress → status kembali berjalan & progress 77', jadwal.project.status === 'berjalan' && jadwal.project.progress === 77, JSON.stringify({ status: jadwal.project.status, progress: jadwal.project.progress }));
  cek('Aktivitas belum selesai lewat tanggal ditandai terlambat', cariAktivitas(jadwal, 'C1')?.terlambat === true && cariAktivitas(jadwal, 'T1')?.terlambat === false);

  /* ================= Ubah proyek & geser tanggal ================= */
  console.log('\n[Ubah proyek]');
  const ubahProyek = await pemilik.put(`/api/proyek/${id1}`, {
    project_code: 'UJI-01',
    project_name: 'Renovasi Uji Diperbarui',
    project_type: 'Renovasi Kamar',
    location: 'Lantai Uji',
    room_id: '',
    start_date: '2026-01-12',
    status: 'tertunda',
    description: 'Proyek uji otomatis SIMKOS.',
  });
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  const geserT1 = cariHasil(jadwal, 'T1');
  const geserT2 = cariHasil(jadwal, 'T2');
  cek('Ubah proyek sukses', ubahProyek.status === 200 && ubahProyek.teks.includes('Proyek berhasil diperbarui.'));
  cek('Tanggal mulai baru Senin 12 Jan menggeser jadwal CPM', jadwal.mulai === '2026-01-12' && geserT1?.es_date === '2026-01-12' && geserT2?.es_date === '2026-01-14' && geserT2?.ef_date === '2026-01-16', JSON.stringify({ mulai: jadwal.mulai, geserT1, geserT2 }));
  cek('Status tertunda pilihan pemilik dipertahankan', jadwal.project.status === 'tertunda' && jadwal.project.project_name === 'Renovasi Uji Diperbarui');

  const bentrokKode = await pemilik.put(`/api/proyek/${id1}`, {
    project_code: 'UJI-02',
    project_name: 'Renovasi Uji Diperbarui',
    project_type: 'Renovasi Kamar',
    location: '',
    room_id: '',
    start_date: '2026-01-12',
    status: 'tertunda',
    description: '',
  });
  cek('Ubah proyek ke kode terpakai ditolak', bentrokKode.status === 400 && bentrokKode.teks.includes('Kode proyek sudah dipakai.'));

  /* ================= Hapus dependency & resource ================= */
  console.log('\n[Hapus dependency & sumber daya]');
  const hapusDep = await pemilik.del(`/api/dependency/${depId}`);
  jadwal = (await pemilik.get(`/api/proyek/${id1}/jadwal`)).data?.data;
  cek('Hapus dependency sukses', hapusDep.status === 200 && jadwal.dependencies.length === 0);
  cek('Setelah dependency dihapus T2 kembali mulai bersamaan', cariHasil(jadwal, 'T2')?.es_date === '2026-01-12');

  halamanDetail = await pemilik.get(`/admin/proyek/${id1}`);
  const sisaPakai = ambilAtributData(halamanDetail.teks, 'penggunaan');
  for (const p of sisaPakai) {
    const hapus = await pemilik.del(`/api/activity-resources/${p.id}`);
    cek(`Hapus penggunaan sumber daya #${p.id} sukses`, hapus.status === 200);
  }
  const hapusRes = await pemilik.del(`/api/sumberdaya/${idRes}`);
  cek('Sumber daya bisa dihapus setelah tidak dipakai', hapusRes.status === 200 && hapusRes.teks.includes('Sumber daya berhasil dihapus.'));

  /* ================= Hapus proyek & pembersihan ================= */
  console.log('\n[Hapus proyek & pembersihan]');
  const hapusP1 = await pemilik.del(`/api/proyek/${id1}`);
  cek('Hapus proyek sukses', hapusP1.status === 200 && hapusP1.teks.includes('berhasil dihapus'));
  cek('Jadwal proyek terhapus → 404', (await pemilik.get(`/api/proyek/${id1}/jadwal`)).status === 404);
  cek('Detail proyek terhapus → 404', (await pemilik.get(`/admin/proyek/${id1}`)).status === 404);
  const hapusP2 = await pemilik.del(`/api/proyek/${id2}`);
  cek('Hapus proyek kedua sukses', hapusP2.status === 200);

  const halamanAkhir = (await pemilik.get('/admin/proyek')).teks;
  cek('Tidak ada sisa data uji di daftar proyek', !halamanAkhir.includes('UJI-01') && !halamanAkhir.includes('UJI-02'));
  cek('Hapus proyek tak dikenal → 404', (await pemilik.del('/api/proyek/999999')).status === 404);

  console.log(`\n=== Lulus: ${lulus} | Gagal: ${gagal.length} ===`);
  if (gagal.length) {
    console.log('Gagal:', gagal.join(' | '));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Kesalahan uji:', err);
  process.exit(1);
});
