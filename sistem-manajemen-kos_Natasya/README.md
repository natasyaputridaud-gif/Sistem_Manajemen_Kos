# Sistem Manajemen Kos

Aplikasi web untuk membantu pemilik kos mengelola data kamar dan penghuni. Antarmuka menggunakan Bahasa Indonesia, responsif, serta menyediakan tema terang/gelap.

## Dokumentasi tampilan aplikasi

### 1. Halaman Login
Halaman autentikasi untuk pemilik kos dan penghuni.

![Halaman Login](dokumentasi/01-login.png)

### 2. Dashboard Pemilik
Menampilkan ringkasan jumlah kamar, kamar terisi, kamar kosong, daftar kamar kosong, dan tautan aksi cepat.

![Dashboard](dokumentasi/02-dashboard.png)

### 3. Kelola Kamar
Pemilik dapat melihat daftar kamar, tipe, harga per bulan, fasilitas, status kamar, serta melakukan tambah, ubah, dan hapus data kamar.

![Kelola Kamar](dokumentasi/03-kelola-kamar.png)

### 4. Kelola Penghuni
Pemilik dapat mengelola data penghuni, akun login, tanggal masuk, serta penempatan kamar. Satu kamar hanya dapat ditempati satu penghuni aktif.

![Kelola Penghuni](dokumentasi/04-kelola-penghuni.png)

### 5. Data Diri Penghuni
Penghuni dapat melihat informasi akun dan data dirinya.

![Data Diri](dokumentasi/05-data-diri.png)

### 6. Kamar Saya
Penghuni dapat melihat nomor kamar, tipe, harga, fasilitas, dan status kamar yang ditempati.

![Kamar Saya](dokumentasi/06-kamar-saya.png)

## Bagan Gantt Pengembangan

Bagan berikut merupakan rancangan estimasi tahapan pengembangan Sistem Manajemen Kos berdasarkan modul dan struktur kode yang tersedia. Bagan ini **bukan fitur Gantt interaktif di dalam aplikasi** dan bukan catatan tanggal pengerjaan aktual.

![Bagan Gantt Pengembangan](dokumentasi/07-bagan-gantt.png)

> Catatan: periode M1–M7 merupakan estimasi urutan kerja. Sesuaikan periode dan durasi dengan jadwal pengerjaan sebenarnya sebelum digunakan sebagai laporan resmi.

## Fitur Sistem

### Pemilik Kos
- Dashboard ringkasan total kamar, kamar terisi, dan kamar kosong.
- Mengelola kamar: tambah, ubah, dan hapus.
- Mengelola penghuni: tambah, ubah, dan hapus.
- Menempatkan penghuni pada kamar yang masih kosong.
- Mengeluarkan penghuni dari kamar tanpa menghapus akun.
- Status kamar dihitung otomatis berdasarkan data penghuni.

### Penghuni
- Melihat data diri.
- Melihat detail kamar yang ditempati.
- Melihat tipe, harga, fasilitas, dan status kamar.

### Keamanan
- Autentikasi berbasis peran pemilik dan penghuni.
- Pembatasan akses halaman dan API berdasarkan peran.
- Password disimpan menggunakan hash scrypt dan salt.
- Sesi menggunakan cookie `httpOnly`.
- Validasi input di sisi server dan escaping output untuk mengurangi risiko XSS.

## Teknologi
- Node.js
- Express 5
- SQLite melalui `node:sqlite`
- HTML, CSS, dan JavaScript

## Cara Menjalankan

Pastikan menggunakan versi Node.js yang mendukung `node:sqlite`.

```bash
npm install
npm start
```

Kemudian buka `http://localhost:3000`.

## Akun Contoh

| Peran | Username | Password |
|---|---|---|
| Pemilik | `admin` | `admin123` |
| Penghuni | `budi` | `budi123` |

**Penting:** akun di atas adalah akun contoh untuk pengujian lokal. Ganti kredensial sebelum aplikasi digunakan di lingkungan nyata.

## Struktur Proyek

```text
sistem-manajemen-kos/
├── data/
│   └── app.db
├── dokumentasi/
│   ├── 01-login.png
│   ├── 02-dashboard.png
│   ├── 03-kelola-kamar.png
│   ├── 04-kelola-penghuni.png
│   ├── 05-data-diri.png
│   ├── 06-kamar-saya.png
│   └── 07-bagan-gantt.png
├── public/
│   ├── app.js
│   └── style.css
├── src/
│   ├── routes/
│   └── views/
├── server.js
├── package.json
└── README.md
```

## Pengujian

Jalankan server terlebih dahulu, lalu pada terminal lain jalankan:

```bash
npm test
```
