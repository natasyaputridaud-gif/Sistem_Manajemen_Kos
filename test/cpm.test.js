'use strict';

/**
 * Uji unit perhitungan CPM dan kalender kerja (tanpa server, tanpa database).
 * Jalankan: npm run test:cpm
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { hitungCPM, adaSiklus } = require('../src/services/scheduleService');
const {
  hariKerjaBerikut,
  keDate,
  formatTanggal,
  tambahHariKerja,
  selisihHariKerja,
  isHariKerja,
} = require('../src/services/calendar');

const PROYEK = { start_date: '2026-01-05' }; // Senin

function akt(id, kode, durasi, parentId = null) {
  return {
    id,
    parent_id: parentId,
    activity_code: kode,
    activity_name: `Aktivitas ${kode}`,
    duration: durasi,
  };
}

function dep(pred, succ, type = 'FS', lag = 0) {
  return { predecessor_id: pred, successor_id: succ, dependency_type: type, lag };
}

function cari(hasil, kode) {
  return hasil.hasil.find((h) => h.activity_code === kode);
}

test('kalender: hari kerja, Minggu, dan hari libur nasional', () => {
  const senin = keDate('2026-01-05');
  assert.equal(formatTanggal(hariKerjaBerikut(senin)), '2026-01-05');
  // Minggu 11 Jan 2026 bukan hari kerja
  assert.equal(isHariKerja(keDate('2026-01-11')), false);
  // Tanggal mulai hari Minggu digeser ke Senin
  assert.equal(formatTanggal(hariKerjaBerikut(keDate('2026-01-11'))), '2026-01-12');
  // Libur nasional 17 Agustus 2026 (Senin) dilewati
  assert.equal(isHariKerja(keDate('2026-08-17')), false);
  const sebelumLibur = keDate('2026-08-14'); // Jumat
  assert.equal(formatTanggal(tambahHariKerja(sebelumLibur, 1)), '2026-08-15'); // Sabtu
  assert.equal(formatTanggal(tambahHariKerja(sebelumLibur, 2)), '2026-08-18'); // Selasa
  assert.equal(selisihHariKerja(keDate('2026-01-05'), keDate('2026-01-12')), 6);
});

test('rantai FS: ES/EF, tanggal hari kerja, jalur kritis', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 2), akt(2, 'B', 3), akt(3, 'C', 1)],
    dependencies: [dep(1, 2, 'FS'), dep(2, 3, 'FS')],
  });
  assert.equal(hasil.ok, true);
  assert.equal(hasil.total_durasi, 6);
  const a = cari(hasil, 'A');
  const b = cari(hasil, 'B');
  const c = cari(hasil, 'C');
  assert.deepEqual([a.es, a.ef, a.ls, a.lf], [0, 2, 0, 2]);
  assert.deepEqual([b.es, b.ef, b.ls, b.lf], [2, 5, 2, 5]);
  assert.deepEqual([c.es, c.ef, c.ls, c.lf], [5, 6, 5, 6]);
  // Tanggal: A Senin 5 Jan - Selasa 6 Jan, B Rabu 7 - Jumat 9 Jan, C Sabtu 10 Jan
  assert.equal(a.es_date, '2026-01-05');
  assert.equal(a.ef_date, '2026-01-06');
  assert.equal(b.es_date, '2026-01-07');
  assert.equal(b.ef_date, '2026-01-09');
  assert.equal(c.es_date, '2026-01-10');
  assert.equal(c.ef_date, '2026-01-10');
  assert.equal(a.critical && b.critical && c.critical, true);
  assert.equal(a.total_float, 0);
  assert.equal(a.free_float, 0);
  assert.deepEqual(hasil.jalur_kritis, [['A', 'B', 'C']]);
});

test('cabang paralel: aktivitas non-kritis punya float', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 2), akt(2, 'B', 4), akt(3, 'C', 2)],
    dependencies: [dep(1, 2), dep(1, 3)],
  });
  assert.equal(hasil.total_durasi, 6);
  const b = cari(hasil, 'B');
  const c = cari(hasil, 'C');
  assert.equal(b.critical, true);
  assert.equal(b.total_float, 0);
  assert.equal(c.critical, false);
  assert.equal(c.total_float, 2);
  assert.equal(c.free_float, 2);
  assert.equal(c.lf, 6);
  assert.equal(c.ls, 4);
});

test('dependency SS dengan lag', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 5), akt(2, 'B', 3)],
    dependencies: [dep(1, 2, 'SS', 2)],
  });
  assert.equal(hasil.total_durasi, 5);
  const b = cari(hasil, 'B');
  assert.equal(b.es, 2);
  assert.equal(b.ef, 5);
  assert.equal(b.ls, 2);
  assert.equal(b.total_float, 0);
  const a = cari(hasil, 'A');
  assert.equal(a.lf, 5);
  assert.equal(a.total_float, 0);
});

test('dependency FF dengan lag', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 3), akt(2, 'B', 2)],
    dependencies: [dep(1, 2, 'FF', 1)],
  });
  // EF_B >= EF_A + 1 = 4, sehingga ES_B = 2 dan EF_B = 4
  assert.equal(hasil.total_durasi, 4);
  const b = cari(hasil, 'B');
  assert.equal(b.es, 2);
  assert.equal(b.ef, 4);
  assert.equal(b.critical, true);
  const a = cari(hasil, 'A');
  // LF_A <= LF_B - 1 = 3
  assert.equal(a.lf, 3);
  assert.equal(a.ls, 0);
  assert.equal(a.critical, true);
});

test('dependency SF: successor tidak ikut kritis bila longgar', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 4), akt(2, 'B', 2)],
    dependencies: [dep(1, 2, 'SF', 0)],
  });
  // EF_B >= ES_A + 0 = 0, sehingga B mulai 0 dan selesai 2
  assert.equal(hasil.total_durasi, 4);
  const b = cari(hasil, 'B');
  assert.equal(b.es, 0);
  assert.equal(b.ef, 2);
  assert.equal(b.lf, 4);
  assert.equal(b.ls, 2);
  assert.equal(b.total_float, 2);
  assert.equal(b.critical, false);
  const a = cari(hasil, 'A');
  assert.equal(a.critical, true);
  // Free float B: EF_A - ES_B - lag = 4 - 0 - 0 = 4 (tanpa successor → FF = TF = 2?)
  // B tidak punya successor, jadi free float = total float = 2.
  assert.equal(b.free_float, 2);
});

test('FS dengan lag negatif (lead)', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 4), akt(2, 'B', 2)],
    dependencies: [dep(1, 2, 'FS', -1)],
  });
  const b = cari(hasil, 'B');
  assert.equal(b.es, 3);
  assert.equal(b.ef, 5);
  assert.equal(hasil.total_durasi, 5);
});

test('deteksi circular dependency', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 2), akt(2, 'B', 3), akt(3, 'C', 1)],
    dependencies: [dep(1, 2), dep(2, 3), dep(3, 1)],
  });
  assert.equal(hasil.ok, false);
  assert.match(hasil.pesan, /circular dependency/i);
  assert.equal(adaSiklus([1, 2, 3], [dep(1, 2), dep(2, 3), dep(3, 1)]), true);
  assert.equal(adaSiklus([1, 2, 3], [dep(1, 2), dep(2, 3)]), false);
});

test('aktivitas induk (WBS) tidak dihitung dalam CPM', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'P', 99), akt(2, 'A', 2, 1), akt(3, 'B', 3, 1), akt(4, 'C', 1)],
    dependencies: [dep(2, 3), dep(3, 4)],
  });
  assert.equal(hasil.ok, true);
  assert.equal(hasil.hasil.length, 3);
  assert.equal(cari(hasil, 'P'), undefined);
  assert.equal(hasil.total_durasi, 6); // A(2) + B(3) + C(1), P diabaikan
  assert.equal(cari(hasil, 'A').es, 0);
  assert.equal(cari(hasil, 'B').es, 2);
  assert.equal(cari(hasil, 'C').es, 5);
});

test('aktivitas tunggal tanpa dependency', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 3)],
    dependencies: [],
  });
  assert.equal(hasil.total_durasi, 3);
  const a = cari(hasil, 'A');
  assert.equal(a.es, 0);
  assert.equal(a.ef, 3);
  assert.equal(a.total_float, 0);
  assert.equal(a.free_float, 0);
  assert.equal(a.critical, true);
  assert.deepEqual(hasil.jalur_kritis, [['A']]);
});

test('proyek tanpa aktivitas menghasilkan jadwal kosong yang valid', () => {
  const hasil = hitungCPM({ project: PROYEK, activities: [], dependencies: [] });
  assert.equal(hasil.ok, true);
  assert.equal(hasil.total_durasi, 0);
  assert.deepEqual(hasil.hasil, []);
  assert.deepEqual(hasil.jalur_kritis, []);
});

test('tanggal mulai proyek hari libur digeser ke hari kerja berikutnya', () => {
  const hasil = hitungCPM({
    project: { start_date: '2026-01-11' }, // Minggu
    activities: [akt(1, 'A', 1)],
    dependencies: [],
  });
  assert.equal(hasil.mulai, '2026-01-12');
  assert.equal(hasil.hasil[0].es_date, '2026-01-12');
});

test('durasi tidak valid ditolak', () => {
  const hasil = hitungCPM({
    project: PROYEK,
    activities: [akt(1, 'A', 0)],
    dependencies: [],
  });
  assert.equal(hasil.ok, false);
  assert.match(hasil.pesan, /minimal 1 hari kerja/);
});
