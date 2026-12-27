'use strict';

/** Validasi input modul manajemen proyek. Pesan dalam Bahasa Indonesia. */

const { isTanggalValid } = require('./calendar');
const { JENIS_DEPENDENCY } = require('./scheduleService');

function teks(nilai, maks = 2000) {
  return String(nilai ?? '').trim().slice(0, maks);
}

function bulat(nilai) {
  if (nilai === '' || nilai == null) return NaN;
  const n = Number(nilai);
  return Number.isFinite(n) && Number.isInteger(n) ? n : NaN;
}

function validasiProyek(body) {
  const project_code = teks(body?.project_code, 30);
  const project_name = teks(body?.project_name, 150);
  const description = teks(body?.description, 2000);
  const project_type = teks(body?.project_type, 60);
  const location = teks(body?.location, 150);
  const start_date = teks(body?.start_date, 10);
  const status = teks(body?.status, 20) || 'perencanaan';
  const roomRaw = body?.room_id;
  const room_id = roomRaw === '' || roomRaw == null ? null : bulat(roomRaw);

  if (!project_code) return { pesan: 'Kode proyek wajib diisi.' };
  if (!/^[A-Za-z0-9._-]+$/.test(project_code)) {
    return { pesan: 'Kode proyek hanya boleh berisi huruf, angka, titik, garis bawah, dan strip.' };
  }
  if (!project_name) return { pesan: 'Nama proyek wajib diisi.' };
  if (!project_type) return { pesan: 'Jenis proyek wajib diisi.' };
  if (!start_date) return { pesan: 'Tanggal mulai proyek wajib diisi.' };
  if (!isTanggalValid(start_date)) return { pesan: 'Format tanggal mulai proyek tidak valid.' };
  if (!['perencanaan', 'berjalan', 'tertunda', 'selesai'].includes(status)) {
    return { pesan: 'Status proyek tidak valid.' };
  }
  if (room_id !== null && !Number.isInteger(room_id)) {
    return { pesan: 'Pilihan kamar tidak valid.' };
  }
  return {
    nilai: { project_code, project_name, description, project_type, location, room_id, start_date, status },
  };
}

function validasiAktivitas(body) {
  const activity_code = teks(body?.activity_code, 30);
  const activity_name = teks(body?.activity_name, 150);
  const description = teks(body?.description, 2000);
  const duration = bulat(body?.duration);
  const progress = bulat(body?.progress ?? 0);
  const parentRaw = body?.parent_id;
  const parent_id = parentRaw === '' || parentRaw == null ? null : bulat(parentRaw);

  if (!activity_code) return { pesan: 'Kode aktivitas wajib diisi.' };
  if (!/^[A-Za-z0-9._-]+$/.test(activity_code)) {
    return { pesan: 'Kode aktivitas hanya boleh berisi huruf, angka, titik, garis bawah, dan strip.' };
  }
  if (!activity_name) return { pesan: 'Nama aktivitas wajib diisi.' };
  if (!Number.isInteger(duration) || duration < 1 || duration > 3650) {
    return { pesan: 'Durasi aktivitas harus bilangan bulat 1 sampai 3650 hari kerja.' };
  }
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
    return { pesan: 'Progress aktivitas harus bilangan bulat 0 sampai 100.' };
  }
  if (parent_id !== null && !Number.isInteger(parent_id)) {
    return { pesan: 'Aktivitas induk tidak valid.' };
  }
  return { nilai: { activity_code, activity_name, description, duration, progress, parent_id } };
}

function validasiMilestone(body) {
  const milestone_name = teks(body?.milestone_name, 150);
  const description = teks(body?.description, 2000);
  const target_date = teks(body?.target_date, 10);
  const status = teks(body?.status, 20) || 'belum';
  const activityRaw = body?.activity_id;
  const activity_id = activityRaw === '' || activityRaw == null ? null : bulat(activityRaw);

  if (!milestone_name) return { pesan: 'Nama milestone wajib diisi.' };
  if (!target_date) return { pesan: 'Tanggal target milestone wajib diisi.' };
  if (!isTanggalValid(target_date)) return { pesan: 'Format tanggal target milestone tidak valid.' };
  if (!['belum', 'tercapai'].includes(status)) return { pesan: 'Status milestone tidak valid.' };
  if (activity_id !== null && !Number.isInteger(activity_id)) {
    return { pesan: 'Pilihan aktivitas terkait tidak valid.' };
  }
  return { nilai: { milestone_name, description, target_date, status, activity_id } };
}

function validasiResource(body) {
  const resource_name = teks(body?.resource_name, 150);
  const resource_type = teks(body?.resource_type, 60);
  const unit = teks(body?.unit, 30);
  const availabilityRaw = body?.availability ?? 0;
  const availability = bulat(availabilityRaw);
  const description = teks(body?.description, 1000);

  if (!resource_name) return { pesan: 'Nama sumber daya wajib diisi.' };
  if (!resource_type) return { pesan: 'Jenis sumber daya wajib diisi.' };
  if (!Number.isInteger(availability) || availability < 0 || availability > 1000000) {
    return { pesan: 'Ketersediaan sumber daya harus bilangan bulat 0 atau lebih.' };
  }
  return { nilai: { resource_name, resource_type, unit, availability, description } };
}

function validasiPenggunaanResource(body) {
  const quantityRaw = body?.quantity ?? 0;
  const quantity = Number(quantityRaw);
  const allocation = teks(body?.allocation, 150);
  const notes = teks(body?.notes, 500);

  if (!Number.isFinite(quantity) || quantity < 0) {
    return { pesan: 'Jumlah sumber daya harus angka 0 atau lebih.' };
  }
  return { nilai: { quantity, allocation, notes } };
}

function validasiDependency(body) {
  const predecessor_id = bulat(body?.predecessor_id);
  const successor_id = bulat(body?.successor_id);
  const dependency_type = teks(body?.dependency_type, 5) || 'FS';
  const lag = bulat(body?.lag ?? 0);

  if (!Number.isInteger(predecessor_id)) return { pesan: 'Aktivitas predecessor wajib dipilih.' };
  if (!Number.isInteger(successor_id)) return { pesan: 'Aktivitas successor wajib dipilih.' };
  if (predecessor_id === successor_id) {
    return { pesan: 'Aktivitas tidak boleh bergantung pada dirinya sendiri.' };
  }
  if (!JENIS_DEPENDENCY.includes(dependency_type)) {
    return { pesan: 'Jenis ketergantungan harus FS, SS, FF, atau SF.' };
  }
  if (!Number.isInteger(lag) || lag < -3650 || lag > 3650) {
    return { pesan: 'Lag harus bilangan bulat antara -3650 dan 3650 hari kerja.' };
  }
  return { nilai: { predecessor_id, successor_id, dependency_type, lag } };
}

module.exports = {
  validasiProyek,
  validasiAktivitas,
  validasiMilestone,
  validasiResource,
  validasiPenggunaanResource,
  validasiDependency,
};
