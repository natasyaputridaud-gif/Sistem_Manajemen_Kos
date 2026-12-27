'use strict';

const express = require('express');
const db = require('../db');
const { requireOwner, requireOwnerApi } = require('../auth');
const svc = require('../services/projectService');
const { adaSiklus } = require('../services/scheduleService');
const {
  validasiProyek,
  validasiAktivitas,
  validasiMilestone,
  validasiResource,
  validasiPenggunaanResource,
  validasiDependency,
} = require('../services/validasi');
const {
  halamanDaftarProyek,
  halamanDetailProyek,
  halamanSumberDaya,
} = require('../views/proyek');

const router = express.Router();

function gagal(res, pesan, status = 400) {
  return res.status(status).json({ ok: false, pesan });
}

function idDari(nilai) {
  const n = Number(nilai);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function cekKamar(roomId) {
  if (roomId === null) return { ok: true };
  const kamar = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
  if (!kamar) return { pesan: 'Kamar tidak ditemukan.' };
  return { ok: true };
}

/**
 * Periksa calon aktivitas induk.
 * - Harus berasal dari proyek yang sama.
 * - Tidak boleh diri sendiri atau keturunannya (mencegah siklus WBS).
 * - Aktivitas yang sudah memiliki ketergantungan tidak boleh dijadikan induk.
 */
function cekParent(projectId, parentId, selfId = null, parentLama = null) {
  const parent = db.prepare('SELECT * FROM activities WHERE id = ?').get(parentId);
  if (!parent || parent.project_id !== projectId) {
    return { pesan: 'Aktivitas induk tidak ditemukan pada proyek ini.' };
  }
  if (selfId !== null && parentId === selfId) {
    return { pesan: 'Aktivitas tidak dapat menjadi induk bagi dirinya sendiri.' };
  }
  if (selfId !== null) {
    let cur = parent;
    let pengaman = 0;
    while (cur && pengaman < 1000) {
      if (cur.id === selfId) {
        return { pesan: 'Aktivitas induk tidak boleh berasal dari subaktivitasnya sendiri.' };
      }
      cur = cur.parent_id != null ? db.prepare('SELECT * FROM activities WHERE id = ?').get(cur.parent_id) : null;
      pengaman += 1;
    }
  }
  if (parentId !== parentLama) {
    const dipakai = db
      .prepare(
        'SELECT COUNT(*) AS n FROM activity_dependencies WHERE predecessor_id = ? OR successor_id = ?'
      )
      .get(parentId, parentId).n;
    if (dipakai > 0) {
      return {
        pesan:
          'Aktivitas yang sudah memiliki ketergantungan tidak dapat dijadikan aktivitas induk. Hapus ketergantungannya terlebih dahulu.',
      };
    }
  }
  return { ok: true };
}

/** Validasi relasi dependency: proyek sama, aktivitas daun, tidak ganda, tanpa siklus. */
function cekRelasiDependency(nilai, { kecualiId = null, projectId = null } = {}) {
  const pred = db.prepare('SELECT * FROM activities WHERE id = ?').get(nilai.predecessor_id);
  const succ = db.prepare('SELECT * FROM activities WHERE id = ?').get(nilai.successor_id);
  if (!pred) return { pesan: 'Aktivitas predecessor tidak ditemukan.' };
  if (!succ) return { pesan: 'Aktivitas successor tidak ditemukan.' };
  if (pred.project_id !== succ.project_id) {
    return { pesan: 'Aktivitas predecessor dan successor harus berasal dari proyek yang sama.' };
  }
  if (projectId !== null && pred.project_id !== projectId) {
    return { pesan: 'Aktivitas harus berasal dari proyek yang sama dengan proyek yang dipilih.' };
  }
  const proyekId = pred.project_id;
  const rows = db
    .prepare('SELECT id, parent_id FROM activities WHERE project_id = ?')
    .all(proyekId);
  const daun = svc.idAktivitasDaun(rows);
  if (!daun.has(pred.id)) {
    return {
      pesan: `Aktivitas ${pred.activity_code} adalah aktivitas induk. Hanya aktivitas tanpa subaktivitas yang dapat dihubungkan.`,
    };
  }
  if (!daun.has(succ.id)) {
    return {
      pesan: `Aktivitas ${succ.activity_code} adalah aktivitas induk. Hanya aktivitas tanpa subaktivitas yang dapat dihubungkan.`,
    };
  }
  const ganda = db
    .prepare(
      'SELECT id FROM activity_dependencies WHERE predecessor_id = ? AND successor_id = ?'
    )
    .get(pred.id, succ.id);
  if (ganda && ganda.id !== kecualiId) {
    return { pesan: 'Hubungan ketergantungan antara kedua aktivitas tersebut sudah ada.' };
  }
  const semua = db
    .prepare(
      `SELECT d.id, d.predecessor_id, d.successor_id
         FROM activity_dependencies d
         JOIN activities p ON p.id = d.predecessor_id
        WHERE p.project_id = ?`
    )
    .all(proyekId)
    .filter((d) => d.id !== kecualiId)
    .map((d) => ({ predecessor_id: d.predecessor_id, successor_id: d.successor_id }));
  semua.push({ predecessor_id: pred.id, successor_id: succ.id });
  if (adaSiklus([...daun], semua)) {
    return { pesan: 'Hubungan ini membentuk ketergantungan berputar (circular dependency).' };
  }
  return { ok: true, projectId: proyekId };
}

/* ================= Halaman ================= */

router.get('/admin/proyek', requireOwner, (req, res) => {
  res.send(
    halamanDaftarProyek({
      user: req.user,
      stats: svc.statistikProyek(),
      proyek: svc.daftarProyek(),
      kamar: svc.ambilKamar(),
    })
  );
});

router.get('/admin/sumberdaya', requireOwner, (req, res) => {
  res.send(halamanSumberDaya({ user: req.user, resources: svc.ambilResources() }));
});

router.get('/admin/proyek/:id', requireOwner, (req, res, next) => {
  const id = idDari(req.params.id);
  if (!id) return next();
  const data = svc.dataDetailProyek(id);
  if (!data) return next();
  res.send(
    halamanDetailProyek({
      user: req.user,
      proyek: data.proyek,
      aktivitas: data.aktivitas,
      milestones: data.milestones,
      dependencies: data.dependencies,
      penggunaan: data.penggunaan,
      resources: data.resources,
      kamar: data.kamar,
      jadwal: data.jadwal,
    })
  );
});

/* ================= API ================= */

const api = express.Router();
api.use(requireOwnerApi, express.json({ limit: '100kb' }));

/* ---------------- Proyek ---------------- */

api.post('/proyek', (req, res) => {
  const v = validasiProyek(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const dup = db
    .prepare('SELECT id FROM projects WHERE LOWER(project_code) = LOWER(?)')
    .get(v.nilai.project_code);
  if (dup) return gagal(res, 'Kode proyek sudah dipakai.');
  const k = cekKamar(v.nilai.room_id);
  if (k.pesan) return gagal(res, k.pesan);

  const n = v.nilai;
  const info = db
    .prepare(
      `INSERT INTO projects
         (project_code, project_name, description, project_type, location, room_id,
          start_date, end_date, status, progress)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    )
    .run(
      n.project_code,
      n.project_name,
      n.description,
      n.project_type,
      n.location,
      n.room_id,
      n.start_date,
      n.start_date,
      n.status
    );
  res.json({
    ok: true,
    id: Number(info.lastInsertRowid),
    pesan: 'Proyek berhasil ditambahkan.',
  });
});

api.put('/proyek/:id', (req, res) => {
  const id = idDari(req.params.id);
  const proyek = id ? db.prepare('SELECT * FROM projects WHERE id = ?').get(id) : null;
  if (!proyek) return gagal(res, 'Proyek tidak ditemukan.', 404);

  const v = validasiProyek(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const dup = db
    .prepare('SELECT id FROM projects WHERE LOWER(project_code) = LOWER(?) AND id <> ?')
    .get(v.nilai.project_code, id);
  if (dup) return gagal(res, 'Kode proyek sudah dipakai.');
  const k = cekKamar(v.nilai.room_id);
  if (k.pesan) return gagal(res, k.pesan);

  const n = v.nilai;
  db.prepare(
    `UPDATE projects
        SET project_code = ?, project_name = ?, description = ?, project_type = ?,
            location = ?, room_id = ?, start_date = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?`
  ).run(
    n.project_code,
    n.project_name,
    n.description,
    n.project_type,
    n.location,
    n.room_id,
    n.start_date,
    n.status,
    id
  );
  const hasil = svc.terapkanJadwal(id);
  const pesan = hasil && hasil.ok === false ? `Proyek diperbarui, tetapi jadwal belum dapat dihitung: ${hasil.pesan}` : 'Proyek berhasil diperbarui.';
  res.json({ ok: true, pesan });
});

api.delete('/proyek/:id', (req, res) => {
  const id = idDari(req.params.id);
  const proyek = id ? db.prepare('SELECT * FROM projects WHERE id = ?').get(id) : null;
  if (!proyek) return gagal(res, 'Proyek tidak ditemukan.', 404);
  // Lepas relasi induk-anak WBS dulu agar RESTRICT parent_id tidak menghalangi cascade.
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE activities SET parent_id = NULL WHERE project_id = ?').run(id);
    db.prepare('DELETE FROM projects WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  res.json({
    ok: true,
    pesan: `Proyek ${proyek.project_code} beserta seluruh aktivitasnya berhasil dihapus.`,
  });
});

/* ---------------- Aktivitas ---------------- */

api.post('/proyek/:id/aktivitas', (req, res) => {
  const projectId = idDari(req.params.id);
  const proyek = projectId ? db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId) : null;
  if (!proyek) return gagal(res, 'Proyek tidak ditemukan.', 404);

  const v = validasiAktivitas(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const n = v.nilai;

  const dup = db
    .prepare('SELECT id FROM activities WHERE project_id = ? AND LOWER(activity_code) = LOWER(?)')
    .get(projectId, n.activity_code);
  if (dup) return gagal(res, 'Kode aktivitas sudah dipakai di proyek ini.');

  if (n.parent_id !== null) {
    const p = cekParent(projectId, n.parent_id);
    if (p.pesan) return gagal(res, p.pesan);
  }

  const info = db
    .prepare(
      `INSERT INTO activities
         (project_id, parent_id, activity_code, activity_name, description, duration, progress, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      projectId,
      n.parent_id,
      n.activity_code,
      n.activity_name,
      n.description,
      n.duration,
      n.progress,
      svc.statusDariProgress(n.progress)
    );
  const hasil = svc.terapkanJadwal(projectId);
  res.json({
    ok: true,
    id: Number(info.lastInsertRowid),
    pesan:
      hasil && hasil.ok === false
        ? `Aktivitas ditambahkan, tetapi jadwal belum dapat dihitung: ${hasil.pesan}`
        : 'Aktivitas berhasil ditambahkan.',
  });
});

api.put('/aktivitas/:id', (req, res) => {
  const id = idDari(req.params.id);
  const aktivitas = id ? db.prepare('SELECT * FROM activities WHERE id = ?').get(id) : null;
  if (!aktivitas) return gagal(res, 'Aktivitas tidak ditemukan.', 404);

  const v = validasiAktivitas(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const n = v.nilai;

  const dup = db
    .prepare(
      'SELECT id FROM activities WHERE project_id = ? AND LOWER(activity_code) = LOWER(?) AND id <> ?'
    )
    .get(aktivitas.project_id, n.activity_code, id);
  if (dup) return gagal(res, 'Kode aktivitas sudah dipakai di proyek ini.');

  if (n.parent_id !== null) {
    const p = cekParent(aktivitas.project_id, n.parent_id, id, aktivitas.parent_id);
    if (p.pesan) return gagal(res, p.pesan);
  }

  db.prepare(
    `UPDATE activities
        SET parent_id = ?, activity_code = ?, activity_name = ?, description = ?,
            duration = ?, progress = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?`
  ).run(
    n.parent_id,
    n.activity_code,
    n.activity_name,
    n.description,
    n.duration,
    n.progress,
    svc.statusDariProgress(n.progress),
    id
  );
  const hasil = svc.terapkanJadwal(aktivitas.project_id);
  res.json({
    ok: true,
    pesan:
      hasil && hasil.ok === false
        ? `Aktivitas diperbarui, tetapi jadwal belum dapat dihitung: ${hasil.pesan}`
        : 'Aktivitas berhasil diperbarui.',
  });
});

api.delete('/aktivitas/:id', (req, res) => {
  const id = idDari(req.params.id);
  const aktivitas = id ? db.prepare('SELECT * FROM activities WHERE id = ?').get(id) : null;
  if (!aktivitas) return gagal(res, 'Aktivitas tidak ditemukan.', 404);

  const anak = db.prepare('SELECT COUNT(*) AS n FROM activities WHERE parent_id = ?').get(id).n;
  if (anak > 0) {
    return gagal(
      res,
      `Aktivitas ${aktivitas.activity_code} masih memiliki ${anak} subaktivitas. Hapus subaktivitasnya terlebih dahulu.`
    );
  }

  db.prepare('DELETE FROM activities WHERE id = ?').run(id);
  const hasil = svc.terapkanJadwal(aktivitas.project_id);
  res.json({
    ok: true,
    pesan:
      hasil && hasil.ok === false
        ? `Aktivitas dihapus, tetapi jadwal belum dapat dihitung: ${hasil.pesan}`
        : 'Aktivitas berhasil dihapus.',
  });
});

/* ---------------- Milestone ---------------- */

api.post('/proyek/:id/milestone', (req, res) => {
  const projectId = idDari(req.params.id);
  const proyek = projectId ? db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId) : null;
  if (!proyek) return gagal(res, 'Proyek tidak ditemukan.', 404);

  const v = validasiMilestone(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const n = v.nilai;
  if (n.activity_id !== null) {
    const a = db.prepare('SELECT project_id FROM activities WHERE id = ?').get(n.activity_id);
    if (!a || a.project_id !== projectId) {
      return gagal(res, 'Aktivitas terkait tidak ditemukan pada proyek ini.');
    }
  }
  db.prepare(
    `INSERT INTO milestones (project_id, milestone_name, description, target_date, activity_id, status)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(projectId, n.milestone_name, n.description, n.target_date, n.activity_id, n.status);
  res.json({ ok: true, pesan: 'Milestone berhasil ditambahkan.' });
});

api.put('/milestone/:id', (req, res) => {
  const id = idDari(req.params.id);
  const milestone = id ? db.prepare('SELECT * FROM milestones WHERE id = ?').get(id) : null;
  if (!milestone) return gagal(res, 'Milestone tidak ditemukan.', 404);

  const v = validasiMilestone(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const n = v.nilai;
  if (n.activity_id !== null) {
    const a = db.prepare('SELECT project_id FROM activities WHERE id = ?').get(n.activity_id);
    if (!a || a.project_id !== milestone.project_id) {
      return gagal(res, 'Aktivitas terkait tidak ditemukan pada proyek ini.');
    }
  }
  db.prepare(
    `UPDATE milestones
        SET milestone_name = ?, description = ?, target_date = ?, activity_id = ?, status = ?,
            updated_at = datetime('now')
      WHERE id = ?`
  ).run(n.milestone_name, n.description, n.target_date, n.activity_id, n.status, id);
  res.json({ ok: true, pesan: 'Milestone berhasil diperbarui.' });
});

api.delete('/milestone/:id', (req, res) => {
  const id = idDari(req.params.id);
  const milestone = id ? db.prepare('SELECT id FROM milestones WHERE id = ?').get(id) : null;
  if (!milestone) return gagal(res, 'Milestone tidak ditemukan.', 404);
  db.prepare('DELETE FROM milestones WHERE id = ?').run(id);
  res.json({ ok: true, pesan: 'Milestone berhasil dihapus.' });
});

/* ---------------- Sumber daya ---------------- */

api.post('/sumberdaya', (req, res) => {
  const v = validasiResource(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const n = v.nilai;
  const dup = db
    .prepare('SELECT id FROM resources WHERE LOWER(resource_name) = LOWER(?)')
    .get(n.resource_name);
  if (dup) return gagal(res, 'Nama sumber daya sudah dipakai.');
  db.prepare(
    `INSERT INTO resources (resource_name, resource_type, unit, availability, description)
     VALUES (?, ?, ?, ?, ?)`
  ).run(n.resource_name, n.resource_type, n.unit, n.availability, n.description);
  res.json({ ok: true, pesan: 'Sumber daya berhasil ditambahkan.' });
});

api.put('/sumberdaya/:id', (req, res) => {
  const id = idDari(req.params.id);
  const resource = id ? db.prepare('SELECT * FROM resources WHERE id = ?').get(id) : null;
  if (!resource) return gagal(res, 'Sumber daya tidak ditemukan.', 404);

  const v = validasiResource(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const n = v.nilai;
  const dup = db
    .prepare('SELECT id FROM resources WHERE LOWER(resource_name) = LOWER(?) AND id <> ?')
    .get(n.resource_name, id);
  if (dup) return gagal(res, 'Nama sumber daya sudah dipakai.');
  db.prepare(
    `UPDATE resources
        SET resource_name = ?, resource_type = ?, unit = ?, availability = ?, description = ?,
            updated_at = datetime('now')
      WHERE id = ?`
  ).run(n.resource_name, n.resource_type, n.unit, n.availability, n.description, id);
  res.json({ ok: true, pesan: 'Sumber daya berhasil diperbarui.' });
});

api.delete('/sumberdaya/:id', (req, res) => {
  const id = idDari(req.params.id);
  const resource = id ? db.prepare('SELECT * FROM resources WHERE id = ?').get(id) : null;
  if (!resource) return gagal(res, 'Sumber daya tidak ditemukan.', 404);
  const dipakai = db
    .prepare('SELECT COUNT(*) AS n FROM activity_resources WHERE resource_id = ?')
    .get(id).n;
  if (dipakai > 0) {
    return gagal(
      res,
      `Sumber daya ${resource.resource_name} masih dipakai oleh ${dipakai} aktivitas. Hapus penggunaannya terlebih dahulu.`
    );
  }
  db.prepare('DELETE FROM resources WHERE id = ?').run(id);
  res.json({ ok: true, pesan: 'Sumber daya berhasil dihapus.' });
});

/* ---------------- Aktivitas - Sumber daya ---------------- */

api.post('/aktivitas/:id/resource', (req, res) => {
  const activityId = idDari(req.params.id);
  const aktivitas = activityId
    ? db.prepare('SELECT * FROM activities WHERE id = ?').get(activityId)
    : null;
  if (!aktivitas) return gagal(res, 'Aktivitas tidak ditemukan.', 404);

  const resourceId = idDari(req.body?.resource_id);
  const resource = resourceId
    ? db.prepare('SELECT id FROM resources WHERE id = ?').get(resourceId)
    : null;
  if (!resource) return gagal(res, 'Sumber daya wajib dipilih dan harus terdaftar.');

  const v = validasiPenggunaanResource(req.body);
  if (v.pesan) return gagal(res, v.pesan);

  const ada = db
    .prepare('SELECT id FROM activity_resources WHERE activity_id = ? AND resource_id = ?')
    .get(activityId, resourceId);
  if (ada) return gagal(res, 'Sumber daya tersebut sudah dihubungkan dengan aktivitas ini.');

  db.prepare(
    `INSERT INTO activity_resources (activity_id, resource_id, quantity, allocation, notes)
     VALUES (?, ?, ?, ?, ?)`
  ).run(activityId, resourceId, v.nilai.quantity, v.nilai.allocation, v.nilai.notes);
  res.json({ ok: true, pesan: 'Penggunaan sumber daya berhasil ditambahkan.' });
});

api.put('/activity-resources/:id', (req, res) => {
  const id = idDari(req.params.id);
  const baris = id ? db.prepare('SELECT * FROM activity_resources WHERE id = ?').get(id) : null;
  if (!baris) return gagal(res, 'Data penggunaan sumber daya tidak ditemukan.', 404);

  const v = validasiPenggunaanResource(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  db.prepare(
    `UPDATE activity_resources
        SET quantity = ?, allocation = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?`
  ).run(v.nilai.quantity, v.nilai.allocation, v.nilai.notes, id);
  res.json({ ok: true, pesan: 'Penggunaan sumber daya berhasil diperbarui.' });
});

api.delete('/activity-resources/:id', (req, res) => {
  const id = idDari(req.params.id);
  const baris = id ? db.prepare('SELECT id FROM activity_resources WHERE id = ?').get(id) : null;
  if (!baris) return gagal(res, 'Data penggunaan sumber daya tidak ditemukan.', 404);
  db.prepare('DELETE FROM activity_resources WHERE id = ?').run(id);
  res.json({ ok: true, pesan: 'Penggunaan sumber daya berhasil dihapus.' });
});

/* ---------------- Dependency ---------------- */

api.post('/proyek/:id/dependency', (req, res) => {
  const projectId = idDari(req.params.id);
  const proyek = projectId ? db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId) : null;
  if (!proyek) return gagal(res, 'Proyek tidak ditemukan.', 404);

  const v = validasiDependency(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const cek = cekRelasiDependency(v.nilai, { projectId });
  if (cek.pesan) return gagal(res, cek.pesan);

  db.prepare(
    `INSERT INTO activity_dependencies (predecessor_id, successor_id, dependency_type, lag)
     VALUES (?, ?, ?, ?)`
  ).run(v.nilai.predecessor_id, v.nilai.successor_id, v.nilai.dependency_type, v.nilai.lag);
  const hasil = svc.terapkanJadwal(projectId);
  res.json({
    ok: true,
    pesan:
      hasil && hasil.ok === false
        ? `Ketergantungan ditambahkan, tetapi jadwal belum dapat dihitung: ${hasil.pesan}`
        : 'Ketergantungan berhasil ditambahkan.',
  });
});

api.put('/dependency/:id', (req, res) => {
  const id = idDari(req.params.id);
  const dep = id ? db.prepare('SELECT * FROM activity_dependencies WHERE id = ?').get(id) : null;
  if (!dep) return gagal(res, 'Ketergantungan tidak ditemukan.', 404);

  const v = validasiDependency(req.body);
  if (v.pesan) return gagal(res, v.pesan);
  const cek = cekRelasiDependency(v.nilai, { kecualiId: id });
  if (cek.pesan) return gagal(res, cek.pesan);

  db.prepare(
    `UPDATE activity_dependencies
        SET predecessor_id = ?, successor_id = ?, dependency_type = ?, lag = ?,
            updated_at = datetime('now')
      WHERE id = ?`
  ).run(v.nilai.predecessor_id, v.nilai.successor_id, v.nilai.dependency_type, v.nilai.lag, id);
  const hasil = svc.terapkanJadwal(cek.projectId);
  res.json({
    ok: true,
    pesan:
      hasil && hasil.ok === false
        ? `Ketergantungan diperbarui, tetapi jadwal belum dapat dihitung: ${hasil.pesan}`
        : 'Ketergantungan berhasil diperbarui.',
  });
});

api.delete('/dependency/:id', (req, res) => {
  const id = idDari(req.params.id);
  const dep = id ? db.prepare('SELECT * FROM activity_dependencies WHERE id = ?').get(id) : null;
  if (!dep) return gagal(res, 'Ketergantungan tidak ditemukan.', 404);
  const pred = db.prepare('SELECT project_id FROM activities WHERE id = ?').get(dep.predecessor_id);
  db.prepare('DELETE FROM activity_dependencies WHERE id = ?').run(id);
  if (pred) svc.terapkanJadwal(pred.project_id);
  res.json({ ok: true, pesan: 'Ketergantungan berhasil dihapus.' });
});

/* ---------------- Jadwal (CPM + Gantt + Network) ---------------- */

api.get('/proyek/:id/jadwal', (req, res) => {
  const id = idDari(req.params.id);
  const data = id ? svc.dataJadwal(id) : null;
  if (!data) return gagal(res, 'Proyek tidak ditemukan.', 404);
  res.json({ ok: true, data });
});

router.use('/api', api);

module.exports = router;
