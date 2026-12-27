# SIMKOS — Sistem Informasi Manajemen Kos

Aplikasi web untuk mengelola kos dan proyek pengembangan/pemeliharaannya dalam satu tempat. Pemilik dapat mengelola kamar, penghuni, serta proyek (WBS, jadwal, sumber daya, ketergantungan, CPM, Gantt Chart, Network Diagram, dan laporan). Penghuni dapat melihat data diri dan kamar yang ditempati.

Seluruh antarmuka berbahasa Indonesia, responsif untuk HP dan desktop, serta mendukung mode terang/gelap.

## Daftar Isi

- [Teknologi](#teknologi)
- [Fitur Pengelolaan Kos](#fitur-pengelolaan-kos)
- [Fitur Manajemen Proyek](#fitur-manajemen-proyek)
- [Aktivitas dan WBS](#aktivitas-dan-wbs)
- [Milestone dan Sumber Daya](#milestone-dan-sumber-daya)
- [Ketergantungan FS, SS, FF, SF](#ketergantungan-fs-ss-ff-sf)
- [Algoritma Critical Path Method (CPM)](#algoritma-critical-path-method-cpm)
- [Gantt Chart](#gantt-chart)
- [Network Diagram](#network-diagram)
- [Laporan Proyek](#laporan-proyek)
- [Autentikasi dan Hak Akses](#autentikasi-dan-hak-akses)
- [Screenshot Aplikasi](#screenshot-aplikasi)
- [Struktur Folder](#struktur-folder)
- [Instalasi](#instalasi)
- [Menjalankan Aplikasi](#menjalankan-aplikasi)
- [Akun Demo](#akun-demo)
- [Pengujian](#pengujian)
- [Model Data](#model-data)
- [Aturan Bisnis dan Keterbatasan](#aturan-bisnis-dan-keterbatasan)

---

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Runtime | Node.js 22.5+ (diuji pada Node.js 24.11.1) |
| Web framework | Express 5 |
| Database | SQLite lewat modul bawaan `node:sqlite` (tanpa driver tambahan) |
| Autentikasi | Sesi berbasis cookie `httpOnly`, disimpan di tabel `sessions`; password di-hash `scrypt` + salt acak |
| Tampilan | Halaman dirender server (template HTML) + JavaScript ringan di klien untuk modal, fetch API, Gantt Chart, dan Network Diagram |
| Grafik | Gantt Chart (HTML/CSS) dan Network Diagram (SVG) dibuat sendiri tanpa library eksternal |

Tidak ada build step dan tidak ada dependensi native. Database dan data contoh dibuat otomatis saat aplikasi pertama kali berjalan.

## Fitur Pengelolaan Kos

### Pemilik (admin)

- **Dashboard**: total kamar, kamar terisi, kamar kosong, daftar kamar kosong, ringkasan proyek pengelolaan, dan langkah cepat.
- **Kelola kamar**: tambah, ubah, hapus. Nomor kamar unik. Kamar yang masih dihuni tidak bisa dihapus. Status Kosong/Terisi dihitung otomatis dari data penghuni dan ditampilkan sebagai badge.
- **Kelola penghuni**: tambah, ubah, hapus. Satu kamar hanya untuk satu penghuni; pilihan kamar hanya menampilkan kamar kosong.
- **Keluarkan penghuni**: mengosongkan kamar tanpa menghapus akun penghuni (`room_id` menjadi `NULL`).
- **Hapus penghuni**: menghapus data penghuni beserta akunnya.

### Penghuni

- **Data diri**: nama, telepon, username, dan tanggal mulai menghuni (hanya baca).
- **Kamar saya**: nomor, tipe, harga, fasilitas, dan status kamar. Jika belum ditempatkan, muncul pesan "Kamu belum ditempatkan di kamar. Hubungi pemilik kos."

## Fitur Manajemen Proyek

Semua fitur proyek berada di menu **Proyek** (khusus pemilik) dan memakai data nyata dari database, bukan data dummy.

- **Dashboard proyek**: total proyek, proyek aktif, selesai, tertunda, progress keseluruhan, aktivitas sedang berjalan, aktivitas terlambat, serta daftar aktivitas berjalan.
- **CRUD proyek**: kode proyek (unik), nama, jenis, lokasi, kamar terkait (opsional), tanggal mulai, status, dan deskripsi.
- **Detail proyek** dengan 8 tab: Aktivitas & WBS, Milestone, Ketergantungan, Sumber daya, CPM, Gantt Chart, Network Diagram, dan Laporan.
- **Progress otomatis**: progress induk dan progress proyek dihitung ulang setiap ada perubahan data. Status aktivitas mengikuti progress: Belum (0%), Berjalan (1–99%), Selesai (100%). Status proyek mengikuti progress (berjalan/selesai), sedangkan status `tertunda` pilihan pemilik dipertahankan.
- **Peringatan jadwal**: aktivitas yang belum selesai dan melewati tanggal selesai CPM ditandai terlambat.

## Aktivitas dan WBS

- Setiap aktivitas punya kode unik per proyek, nama, deskripsi, durasi (hari kerja), progress, dan status.
- **WBS (Work Breakdown Structure)** memakai relasi induk–anak (`parent_id`). Aktivitas induk dapat memiliki subaktivitas bertingkat.
- Tombol **+ Sub** menambah subaktivitas langsung di bawah aktivitas terpilih.
- **Progress induk** = Σ(durasi subaktivitas × progress subaktivitas) / Σ durasi subaktivitas. Contoh: sub A (durasi 2, progress 100%) dan sub B (durasi 3, progress 50%) menghasilkan progress induk (2×100 + 3×50) / 5 = 70%.
- Aktivitas induk **tidak dihitung** dalam CPM, Gantt, dan Network karena jadwalnya mengikuti subaktivitas.
- Aktivitas yang sudah memiliki ketergantungan tidak bisa dijadikan induk, dan siklus WBS ditolak.

## Milestone dan Sumber Daya

- **Milestone**: nama, deskripsi, tanggal target, aktivitas terkait (opsional), dan status (`belum`/`tercapai`). Milestone tampil di Gantt Chart (berlambang belah ketupat) dan di laporan.
- **Sumber daya global** di halaman `/admin/sumberdaya`: nama (unik), jenis (mis. Tenaga kerja, Material), satuan, ketersediaan, dan deskripsi.
- **Penggunaan sumber daya**: sumber daya dialokasikan ke aktivitas dengan jumlah, teks alokasi (mis. "4 orang × 5 hari"), dan catatan. Satu sumber daya hanya satu kali per aktivitas. Sumber daya yang masih dipakai tidak bisa dihapus.

## Ketergantungan FS, SS, FF, SF

Ketergantungan menghubungkan aktivitas daun dalam satu proyek dan mendukung empat jenis beserta **lag** (hari kerja, boleh negatif sebagai lead):

| Jenis | Arti | Syarat mulai successor |
| --- | --- | --- |
| **FS** (Finish to Start) | Selesai → Mulai | ES successor ≥ EF predecessor + lag |
| **SS** (Start to Start) | Mulai → Mulai | ES successor ≥ ES predecessor + lag |
| **FF** (Finish to Finish) | Selesai → Selesai | EF successor ≥ EF predecessor + lag |
| **SF** (Start to Finish) | Mulai → Selesai | EF successor ≥ ES predecessor + lag |

Validasi menolak: relasi ganda, predecessor = successor, aktivitas lintas proyek, aktivitas induk, relasi balik yang membentuk siklus, dan jenis yang tidak dikenal. Setiap perubahan langsung menghitung ulang CPM, Gantt, dan Network.

## Algoritma Critical Path Method (CPM)

Implementasi CPM murni berada di `src/services/scheduleService.js` dengan kalender kerja di `src/services/calendar.js`.

1. **Kalender kerja**: Senin–Sabtu bekerja, Minggu libur, ditambah hari libur nasional tetap 2025–2030. Semua durasi, lag, dan float dihitung dalam **hari kerja**. Tanggal mulai proyek menjadi hari kerja pertama (bila jatuh pada hari libur, digeser ke hari kerja berikutnya).
2. **Urutan topologis**: aktivitas daun diurutkan berdasarkan ketergantungan. Jika ada siklus, perhitungan ditolak dengan pesan yang jelas (tidak menampilkan jadwal yang salah).
3. **Forward pass**: menghitung **ES** (Early Start) dan **EF** (Early Finish) untuk setiap aktivitas daun.
4. **Backward pass**: menghitung **LF** (Late Finish) dan **LS** (Late Start).
5. **Float**:
   - **Total Float** = LS − ES (atau LF − EF).
   - **Free Float** = ES successor minimum − EF aktivitas (memperhitungkan jenis ketergantungan dan lag).
6. **Jalur kritis**: aktivitas dengan Total Float = 0. Jalurnya ditampilkan di tab CPM, diwarnai merah di Gantt Chart, dan digambar merah di Network Diagram.
7. **Hasil**: total durasi proyek (hari kerja), tanggal mulai kerja, tanggal selesai tiap aktivitas, jalur kritis, dan ringkasan (aktivitas selesai/berjalan/belum/terlambat/kritis).

Contoh hasil pada data demo di screenshot: 9 aktivitas daun, total durasi 26 hari kerja, jalur kritis A → B → C → D → E → F → G → H → I.

## Gantt Chart

- Tampilan batang jadwal per aktivitas mengikuti tanggal ES/EF hasil CPM.
- Skala **harian**, **mingguan**, dan **bulanan**, plus tombol **Gulir ke hari ini**.
- Menampilkan hierarki WBS (induk dan subaktivitas), milestone, panah ketergantungan beserta jenis dan lag, warna status (Normal, Kritis, Selesai, Berjalan, Terlambat), progress di dalam batang, tooltip berisi detail, dan detail saat batang diklik.
- Dapat digulir horizontal bila jadwal panjang.

![Gantt Chart skala mingguan](dokumentasi/11-gantt-chart.png)

## Network Diagram

- Diagram **Activity on Node (AON)** dalam SVG.
- Setiap node berisi kode, nama aktivitas, durasi, ES, EF, LS, LF, dan Total Float.
- Jalur kritis ditandai merah (node dan panah), panah diberi label jenis ketergantungan + lag (mis. `SS+1`).
- Tombol zoom **+**, **−**, **Reset**, serta diagram bisa digeser (drag) dengan mouse atau sentuh.

## Laporan Proyek

Tab **Laporan** menampilkan laporan perkembangan yang dihitung dari data aktual:

- Ringkasan jumlah aktivitas daun, selesai, berjalan, terlambat, dan milestone tercapai.
- Progress per kelompok WBS.
- Daftar milestone beserta target dan status.
- Daftar aktivitas jalur kritis.
- Daftar aktivitas terlambat.
- Rekap penggunaan sumber daya.
- Tombol **Cetak laporan** dengan gaya cetak khusus (menu dan tab disembunyikan, laporan ditampilkan).

## Autentikasi dan Hak Akses

- Login berbasis peran: **Pemilik** dan **Penghuni**.
- Halaman pemilik (`/admin`, `/admin/kamar`, `/admin/penghuni`, `/admin/proyek`, `/admin/sumberdaya`) hanya untuk pemilik. Penghuni mendapat halaman 403; tamu diarahkan ke `/login`.
- API JSON proyek memakai pemeriksaan sesi: tamu mendapat `401`, penghuni mendapat `403`.
- Penghuni hanya bisa melihat data dirinya sendiri dan kamarnya.
- Password disimpan sebagai hash `scrypt` + salt acak; cookie sesi `httpOnly`; tombol **Keluar** menghapus sesi di server.
- Semua input divalidasi di server dengan prepared statement dan transaksi; output di-escape untuk mencegah XSS.

## Screenshot Aplikasi

Screenshot berikut diambil langsung dari aplikasi yang berjalan (Chrome headless, lebar 1440 px) dengan data contoh proyek **PRJ-001 "Renovasi Kamar Mandi & Penambahan 2 Kamar"**. Data proyek pada screenshot tidak disertakan di database bawaan; database bawaan hanya berisi kamar dan penghuni contoh.

### Login dan Dashboard

![Halaman login](dokumentasi/01-login.png)

![Dashboard pemilik](dokumentasi/02-dashboard.png)

### Pengelolaan Kamar dan Penghuni

![Kelola kamar](dokumentasi/03-kelola-kamar.png)

![Kelola penghuni](dokumentasi/04-kelola-penghuni.png)

### Manajemen Proyek

![Daftar proyek dan dashboard proyek](dokumentasi/05-daftar-proyek.png)

![Aktivitas dan WBS](dokumentasi/06-aktivitas-wbs.png)

![Milestone proyek](dokumentasi/07-milestone.png)

![Ketergantungan aktivitas](dokumentasi/08-ketergantungan.png)

![Alokasi sumber daya aktivitas](dokumentasi/09-sumber-daya-proyek.png)

![Master sumber daya](dokumentasi/14-master-sumber-daya.png)

### CPM, Gantt Chart, Network Diagram, dan Laporan

![Hasil perhitungan CPM](dokumentasi/10-cpm.png)

![Gantt Chart skala mingguan](dokumentasi/11-gantt-chart.png)

![Network Diagram](dokumentasi/12-network-diagram.png)

![Laporan perkembangan proyek](dokumentasi/13-laporan.png)

### Tampilan Penghuni

![Data diri penghuni](dokumentasi/15-data-diri.png)

![Kamar saya](dokumentasi/16-kamar-saya.png)

## Struktur Folder

```
sistem-manajemen-kos/
├── server.js                  # Entry point Express
├── package.json               # Dependensi dan skrip npm
├── package-lock.json
├── .gitignore
├── README.md
├── LOG_PERCAKAPAN.md          # Catatan riwayat pengembangan
├── dokumentasi/               # Screenshot asli aplikasi (PNG)
├── public/
│   ├── style.css              # Gaya utama (tema terang/gelap, tabel, modal)
│   ├── app.js                 # Interaksi umum (modal, fetch API, toast, tema)
│   ├── proyek.css             # Gaya modul proyek (tab, Gantt, Network, cetak)
│   └── proyek.js              # Interaksi proyek, render Gantt & Network
├── src/
│   ├── db.js                  # Koneksi SQLite, skema, data contoh
│   ├── password.js            # Hash & verifikasi password (scrypt)
│   ├── auth.js                # Sesi dan middleware peran
│   ├── services/
│   │   ├── calendar.js        # Kalender kerja & hari libur
│   │   ├── scheduleService.js # Perhitungan CPM murni
│   │   ├── projectService.js  # Agregasi WBS, progress, jadwal, statistik
│   │   └── validasi.js        # Validasi input proyek
│   ├── routes/
│   │   ├── auth.js            # Login/logout
│   │   ├── admin.js           # Halaman & API kamar, penghuni
│   │   ├── tenant.js          # Halaman penghuni
│   │   └── proyek.js          # Halaman & API modul proyek
│   └── views/
│       ├── layout.js          # Kerangka HTML, navbar, tema
│       ├── login.js
│       ├── admin.js
│       ├── tenant.js
│       └── proyek.js
└── test/
    ├── smoke.js               # Uji asap fitur lama (54 pemeriksaan)
    ├── cpm.test.js            # Uji unit CPM & kalender (13 uji)
    └── simkos.js              # Uji integrasi modul proyek (123 pemeriksaan)
```

Folder `data/` dan file `data/app.db` tidak ikut di repositori karena dibuat otomatis oleh aplikasi.

## Instalasi

Prasyarat: **Node.js 22.5 atau lebih baru** (disarankan Node.js 24) dan npm.

```bash
git clone https://github.com/natasyaputridaud-gif/Sistem_Manajemen_Kos.git
cd Sistem_Manajemen_Kos
npm install
```

Tidak ada konfigurasi database yang perlu disiapkan. Saat pertama kali dijalankan, aplikasi otomatis membuat folder `data/`, file database `data/app.db`, tabel-tabel, dan data contoh.

## Menjalankan Aplikasi

```bash
npm start            # http://localhost:3000
npm run dev          # mode pengembangan (server restart otomatis)
PORT=8080 npm start  # ganti port
```

- Server mendengarkan di `0.0.0.0` sehingga bisa dibuka dari perangkat lain di jaringan yang sama, misalnya `http://192.168.1.5:3000`.
- Lokasi database bisa diganti lewat variabel lingkungan `DB_PATH` (opsional).
- Untuk memulai ulang dari data contoh, hentikan server, hapus `data/app.db`, lalu jalankan lagi.

## Akun Demo

Akun berikut adalah akun contoh bawaan aplikasi untuk mencoba fitur:

| Peran | Username | Password |
| --- | --- | --- |
| Pemilik | `admin` | `admin123` |
| Penghuni | `budi` | `budi123` |

Data contoh bawaan: 4 kamar (A1 dan A2 tipe Standar Rp900.000; B1 dan B2 tipe AC Rp1.400.000) serta 1 penghuni, Budi Santoso, di kamar A1. Database proyek dimulai dalam keadaan kosong (belum ada proyek). **Ganti password akun demo sebelum dipakai di lingkungan nyata.**

## Pengujian

Uji asap dan uji integrasi memerlukan server aktif lebih dulu (`npm start`), lalu di terminal lain:

```bash
npm run test:cpm     # uji unit CPM & kalender (tanpa server) — 13 uji
npm test             # uji asap fitur kamar, penghuni, login, hak akses — 54 pemeriksaan
npm run test:simkos  # uji integrasi modul proyek — 123 pemeriksaan
```

Cakupan `test:simkos`: CRUD proyek, WBS, validasi input, dependency FS/SS/FF/SF + lag, deteksi siklus, milestone, sumber daya, CPM, konsistensi data Gantt/Network/laporan dengan API jadwal, progress dan status otomatis, hak akses pemilik/penghuni/tamu, serta kebersihan data uji.

Catatan:

- `test:simkos` memakai data sementara berawalan `UJI-` dan sumber daya "Tukang Uji", lalu membersihkannya sendiri.
- **`npm test` mengubah data contoh** (misalnya menghapus penghuni selain `budi` dan menambah kamar uji). Jalankan pada database uji atau cadangkan `data/app.db` lebih dulu.
- Hasil pengujian terakhir: CPM 13/13, SIMKOS 123/123, uji asap 54/54 lulus.

## Model Data

| Tabel | Kolom utama |
| --- | --- |
| `users` | id, role (`owner`/`tenant`), username, password_hash |
| `rooms` | id, nomor (unik), tipe, harga, fasilitas |
| `tenants` | id, user_id, nama, telepon, tanggal_masuk, room_id (nullable, unik) |
| `sessions` | token, user_id, masa berlaku |
| `projects` | id, project_code (unik), project_name, description, project_type, location, room_id (nullable), start_date, end_date, status, progress |
| `activities` | id, project_id, parent_id (WBS, nullable), activity_code (unik per proyek), activity_name, description, duration, start_date, end_date, progress, status |
| `activity_dependencies` | id, predecessor_id, successor_id, dependency_type (FS/SS/FF/SF), lag; unik per pasangan |
| `milestones` | id, project_id, milestone_name, description, target_date, activity_id (nullable), status |
| `resources` | id, resource_name (unik), resource_type, unit, availability, description |
| `activity_resources` | id, activity_id, resource_id, quantity, allocation, notes; unik per pasangan |

Relasi: `tenants.room_id` bernilai `UNIQUE` sehingga satu kamar hanya bisa memiliki paling banyak satu penghuni. Tabel proyek ditambahkan dengan `CREATE TABLE IF NOT EXISTS` tanpa mengubah tabel lama.

## Aturan Bisnis dan Keterbatasan

- **Kalender kerja**: Senin–Sabtu; Minggu dan hari libur nasional tetap 2025–2030 libur. Hari libur keagamaan yang berubah setiap tahun belum dimasukkan.
- **Durasi & lag**: bilangan bulat hari kerja; lag negatif (lead) diizinkan.
- **Ketergantungan**: hanya antaraktivitas daun dalam proyek yang sama; siklus ditolak.
- **Sumber daya**: sumber daya yang masih dipakai aktivitas tidak bisa dihapus; hapus proyek akan melepas ketergantungan dan alokasi terkait.
- **Cetak laporan**: memakai `window.print()`; dialog cetak mengikuti pengaturan browser.
- **Data sesi**: sesi tersimpan di database sehingga tetap berlaku setelah server dimulai ulang.
