# Log Percakapan — Pembuatan "Sistem Manajemen Kos"

> Transkrip ringkas sesi pemrograman: dari kerangka proyek sampai upload ke GitHub.
> Tanggal sesi: 9 Oktober 2026 · Lokasi proyek: `C:/xampp/htdocs/sistem-manajemen-kos`

---

## 1. Permintaan awal (user)

Membuat aplikasi web **Sistem Manajemen Kos** sederhana, rapi, responsif (nyaman di HP), seluruh antarmuka Bahasa Indonesia, dengan dua aktor (pemilik/admin dan penghuni), fitur:

- **Pemilik**: login, dashboard ringkasan (total kamar, terisi, kosong), CRUD kamar (nomor unik; kamar terisi tidak boleh dihapus), CRUD penghuni (satu kamar satu penghuni; pilihan kamar hanya yang kosong; aksi "Keluarkan penghuni"), status kamar otomatis (badge berwarna).
- **Penghuni**: login dari akun pemilik, halaman "Data diri" dan "Kamar saya" (read-only), pesan "Kamu belum ditempatkan di kamar. Hubungi pemilik kos."
- **Keamanan**: login berbasis peran, password di-hash, halaman pemilik tidak bisa diakses penghuni, tombol Keluar.
- **Data model**: `users`, `rooms`, `tenants` (room_id nullable), satu kamar maksimal satu penghuni aktif.
- **Tampilan**: terang/gelap, tabel + modal, pesan error jelas, empty state mengajak bertindak, konfirmasi hapus.
- **Data contoh**: `admin/admin123`; kamar A1, A2 (Standar, Rp900.000) dan B1, B2 (AC, Rp1.400.000); penghuni Budi Santoso (`budi/budi123`) di kamar A1.
- **Stack**: sederhana (mis. Node.js + Express + SQLite atau Next.js), data di database, bisa diakses banyak perangkat, disertai petunjuk menjalankan.

---

## 2. Lingkungan kerja

| Item | Nilai |
| --- | --- |
| OS / Shell | Windows, Git Bash |
| Node.js | v24.11.1 |
| npm | 11.6.2 |
| Git | 2.54.0.windows.1 |
| Lokasi kerja | `C:/xampp/htdocs` (XAMPP htdocs) |

**Keputusan teknis penting:** memakai `node:sqlite` (modul bawaan Node 24) sehingga **tanpa build native driver**; Express 5 sebagai framework HTTP; password di-hash dengan `scrypt` + salt acak (`node:crypto`) sehingga tanpa dependency bcrypt; template HTML dirender server (JS template literal) + JavaScript ringan di sisi klien untuk modal & fetch API; sesi disimpan di tabel `sessions` dengan cookie `httpOnly`.

---

## 3. Tahapan pengerjaan

### 3.1 Kerangka proyek
- Membuat struktur `sistem-manajemen-kos/{src/{routes,views},public,data,test}`, `npm init`, `npm install express@^5`.
- `src/db.js`: koneksi SQLite, skema (`users`, `rooms`, `tenants`, `sessions`) + seed data contoh.
- `src/password.js`: `hashPassword`/`verifyPassword` (scrypt + salt, `timingSafeEqual`).
- `src/auth.js`: sesi cookie, `loadUser`, `requireOwner`, `requireTenant`, `requireOwnerApi`, `requireAuthJson`.
- `server.js`: Express, static, mount rute, halaman 404, listen `0.0.0.0:3000`.

**Masalah saat awal:** circular require antara `db.js` ↔ `auth.js`. **Diperbaiki** dengan memindahkan hashing ke modul terpisah `src/password.js`.

### 3.2 Login & autentikasi
- `src/routes/auth.js`: GET/POST `/login`, POST `/logout`, GET `/` (redirect sesuai peran).
- View `src/views/login.js` + `src/views/layout.js` (navbar, tema, badge, empty state, kartu statistik).

### 3.3 Kelola kamar & penghuni (admin)
- `src/routes/admin.js`: halaman `/admin`, `/admin/kamar`, `/admin/penghuni` + API JSON `/api/kamar` (POST/PUT/DELETE) dan `/api/penghuni` (POST/PUT/DELETE, `/keluarkan`) dengan pesan error Bahasa Indonesia ("Nomor kamar sudah dipakai.", "Kamar masih dihuni …", "Kamar sudah terisi penghuni lain.", "Username sudah dipakai.", dst.).
- `src/views/admin.js`: tabel responsif, modal tambah/ubah, modal konfirmasi.
- `public/app.js` + `public/style.css`: tema terang/gelap (localStorage + prefers-color-scheme), modal, fetch API, toast, konfirmasi.

**Perbaikan saat implementasi:**
1. Halaman admin memakai `requireOwner` yang me-*redirect* → untuk API JSON diganti `requireOwnerApi` (balas JSON `401`/`403`) agar klien bisa redirect login dengan pesan "Sesi berakhir."
2. Atribut `data-penghuni` dibungkus `esc(JSON.stringify(...))` agar aman dari karakter khusus & XSS.
3. Baris kode sisa `document.body.classList.push?.(...)` dihapus.
4. Ikon favicon inline SVG ditambahkan agar tidak 404.

### 3.4 Halaman penghuni
- `src/routes/tenant.js` + `src/views/tenant.js`: `/penghuni` (Data diri) dan `/penghuni/kamar` (Kamar saya), hanya membaca data sendiri, plus pesan belum ditempatkan di kamar.

### 3.5 Dokumentasi
- `README.md`: teknologi, cara menjalankan, akun contoh, fitur, struktur proyek, model data.
- `.gitignore`: `node_modules/`, `data/*.db`, log.

---

## 4. Verifikasi

### 4.1 Uji otomatis (`test/smoke.js`, dijalankan `npm test`)
Klien mini ber-cookie yang melakukan HTTP nyata ke server berjalan.

**Hasil akhir: 54/54 pemeriksaan lulus, exit code 0.** Cakupan: login benar/salah, redirect beranda, proteksi peran dua arah (403), API tanpa sesi (401), nomor kamar unik, validasi kosong, tambah/ubah/hapus kamar, kamar terisi tidak bisa dihapus, kamar kosong bisa dihapus, tambah penghuni, kamar terisi tidak ditawarkan, kamar terisi ditolak, username ganda ditolak, keluarkan penghuni, kamar kembali kosong, hapus penghuni, pesan "Kamu belum ditempatkan di kamar. Hubungi pemilik kos.", non-bocornya data penghuni lain, escape XSS, logout menggugurkan sesi.

> Catatan: uji sempat gagal 3× karena (a) assertion dashboard salah format spasi, (b) urutan logout sebelum blok XSS, (c) id kamar di-hardcode padahal AUTOINCREMENT tidak mengulang id. Semua diperbaiki di sisi test (bukan dengan melonggarkan assertion), plus perbaikan asli di aplikasi (401 JSON untuk API).

### 4.2 Pemeriksaan lain
- `node --check` pada semua file JS: lolos.
- Halaman render dicek tidak mengandung artefak template (`${`, `undefined`, `NaN`).
- Password terbaca `scrypt$…`; string `admin123` **tidak ditemukan** di file database.
- Uji akhir via curl: admin → `4 Total kamar / 1 Kamar terisi / 3 Kamar kosong`; budi → `A1` + `Rp900.000`; setelah tes DB bersih: 2 users, 4 rooms, 1 tenant, 0 sessions.
- Verifikasi visual lewat browser **tidak bisa dilakukan** (tidak ada tool browser di sesi ini).

---

## 5. Upload ke GitHub

**Target:** `https://github.com/natasyaputridaud-gif/Tugas_ARSI_Tasya.git`

| Langkah | Hasil |
| --- | --- |
| Cek kredensial | `gh` tidak terpasang, tidak ada env token, credential manager kosong → push awal gagal: `could not read Username for 'https://github.com'` |
| Inisialisasi repo | `git init -b main`, identitas lokal `natasyaputridaud-gif <natasyaputridaud-gif@users.noreply.github.com>` |
| Commit | `e2f7be4` "Tambahkan aplikasi Sistem Manajemen Kos (Express + SQLite)" — 18 file, 3.316 baris |
| Remote | `origin` → repo target |
| Push | Berhasil setelah Git Credential Manager memakai sesi login GitHub: `* [new branch] main -> main` |

**Verifikasi upload:** `git ls-remote origin` → `e2f7be4e73c4d3545c4a31e4adf15a6eaacac323 refs/heads/main` = `HEAD` lokal; `origin/main` berisi 18 file; `node_modules/` & `data/app.db` tidak ikut; working tree bersih (`## main...origin/main`).

---

## 6. Isi repository (18 file)

```
.gitignore            public/app.js         src/routes/auth.js
README.md             public/style.css      src/routes/tenant.js
package.json          server.js             src/views/admin.js
package-lock.json     src/auth.js           src/views/layout.js
test/smoke.js         src/db.js             src/views/login.js
                      src/password.js       src/views/tenant.js
                      src/routes/admin.js
```

---

## 7. Cara menjalankan

```bash
cd sistem-manajemen-kos
npm install      # sekali saja
npm start        # http://localhost:3000  (PORT=8080 npm start untuk ganti port)
npm test         # uji asap (server harus aktif)
```

| Peran | Username | Password |
| --- | --- | --- |
| Pemilik | `admin` | `admin123` |
| Penghuni | `budi` | `budi123` |

---

## 8. Keputusan & catatan desain

1. **"Keluarkan penghuni"** hanya melepas penghuni dari kamar (`room_id = NULL`, akun tetap ada); penghapusan total tersedia lewat tombol **Hapus** (menghapus akun + data penghuni). Bila diinginkan, keduanya bisa digabung jadi satu aksi hapus.
2. **Satu kamar satu penghuni** dijamin oleh constraint `tenants.room_id UNIQUE` di tingkat database, bukan hanya validasi aplikasi.
3. **Sesi disimpan di database** sehingga tetap ada setelah server di-restart.
4. **Database dibuat otomatis** beserta data contoh; untuk reset, hapus `data/app.db` lalu jalankan ulang.
