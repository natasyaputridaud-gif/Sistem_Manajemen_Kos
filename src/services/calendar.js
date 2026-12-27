'use strict';

/**
 * Kalender kerja SIMKOS:
 * - Hari kerja: Senin sampai Sabtu.
 * - Minggu libur.
 * - Ditambah daftar hari libur nasional tetap di bawah ini.
 * Semua tanggal memakai format YYYY-MM-DD dan dihitung dalam UTC.
 */

const MS_HARI = 86400000;
const ANCHOR = Date.UTC(2000, 0, 3); // Senin, 3 Januari 2000

const HARI_LIBUR = new Set([
  '2025-01-01', '2025-08-17', '2025-12-25',
  '2026-01-01', '2026-08-17', '2026-12-25',
  '2027-01-01', '2027-08-17', '2027-12-25',
  '2028-01-01', '2028-08-17', '2028-12-25',
  '2029-01-01', '2029-08-17', '2029-12-25',
  '2030-01-01', '2030-08-17', '2030-12-25',
]);

/** Ubah "YYYY-MM-DD" menjadi Date UTC, atau null bila tidak valid. */
function keDate(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function formatTanggal(date) {
  return date.toISOString().slice(0, 10);
}

function isTanggalValid(iso) {
  return keDate(iso) !== null;
}

function isHariKerja(date) {
  if (date.getUTCDay() === 0) return false; // Minggu
  return !HARI_LIBUR.has(formatTanggal(date));
}

/** Kembalikan tanggal kerja pertama pada atau setelah `date`. */
function hariKerjaBerikut(date) {
  const d = new Date(date.getTime());
  while (!isHariKerja(d)) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

/** Indeks hari kerja sejak ANCHOR (0 = Senin 3 Januari 2000). */
function indeksHariKerja(date) {
  const hariIni = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const total = Math.floor((hariIni - ANCHOR) / MS_HARI);
  const minggu = Math.floor(total / 7);
  let sisa = total % 7;
  if (sisa < 0) sisa += 7;
  let hitung = minggu * 6 + Math.min(sisa, 6);
  for (const libur of HARI_LIBUR) {
    const ld = keDate(libur);
    if (!ld) continue;
    const t = ld.getTime();
    if (t > ANCHOR && t <= hariIni && ld.getUTCDay() !== 0) hitung -= 1;
  }
  return hitung;
}

/** Selisih hari kerja antara dua tanggal kerja (b - a). */
function selisihHariKerja(a, b) {
  return indeksHariKerja(b) - indeksHariKerja(a);
}

/** Tambah/kurang sejumlah hari kerja dari tanggal kerja. */
function tambahHariKerja(mulaiDate, jumlah) {
  const d = new Date(mulaiDate.getTime());
  let sisa = Math.trunc(jumlah);
  while (sisa > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isHariKerja(d)) sisa -= 1;
  }
  while (sisa < 0) {
    d.setUTCDate(d.getUTCDate() - 1);
    if (isHariKerja(d)) sisa += 1;
  }
  return d;
}

/** Tanggal kerja (Date) untuk offset hari kerja dari tanggal mulai proyek. */
function offsetKeTanggal(mulaiDate, offset) {
  return tambahHariKerja(mulaiDate, offset);
}

/** Tanggal hari ini (YYYY-MM-DD) menurut UTC. */
function hariIni() {
  return new Date().toISOString().slice(0, 10);
}

/** Nama singkat hari untuk tampilan. */
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

module.exports = {
  HARI_LIBUR,
  NAMA_HARI,
  NAMA_BULAN,
  keDate,
  formatTanggal,
  isTanggalValid,
  isHariKerja,
  hariKerjaBerikut,
  indeksHariKerja,
  selisihHariKerja,
  tambahHariKerja,
  offsetKeTanggal,
  hariIni,
};
