'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./password');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'app.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    role          TEXT NOT NULL CHECK (role IN ('owner', 'tenant')),
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    nomor     TEXT NOT NULL UNIQUE,
    tipe      TEXT NOT NULL,
    harga     INTEGER NOT NULL,
    fasilitas TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS tenants (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    nama         TEXT NOT NULL,
    telepon      TEXT NOT NULL DEFAULT '',
    tanggal_masuk TEXT NOT NULL DEFAULT '',
    room_id      INTEGER UNIQUE REFERENCES rooms(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  /* ---------------- Modul manajemen proyek (SIMKOS) ---------------- */

  CREATE TABLE IF NOT EXISTS projects (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    project_code TEXT NOT NULL UNIQUE,
    project_name TEXT NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    project_type TEXT NOT NULL DEFAULT 'Lainnya',
    location     TEXT NOT NULL DEFAULT '',
    room_id      INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
    start_date   TEXT NOT NULL,
    end_date     TEXT,
    status       TEXT NOT NULL DEFAULT 'perencanaan'
                 CHECK (status IN ('perencanaan', 'berjalan', 'tertunda', 'selesai')),
    progress     INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS activities (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id    INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id     INTEGER REFERENCES activities(id) ON DELETE RESTRICT,
    activity_code TEXT NOT NULL,
    activity_name TEXT NOT NULL,
    description   TEXT NOT NULL DEFAULT '',
    duration      INTEGER NOT NULL DEFAULT 1 CHECK (duration >= 0),
    start_date    TEXT,
    end_date      TEXT,
    progress      INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    status        TEXT NOT NULL DEFAULT 'belum'
                  CHECK (status IN ('belum', 'berjalan', 'selesai')),
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (project_id, activity_code)
  );

  CREATE TABLE IF NOT EXISTS activity_dependencies (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    predecessor_id  INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    successor_id    INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    dependency_type TEXT NOT NULL DEFAULT 'FS'
                    CHECK (dependency_type IN ('FS', 'SS', 'FF', 'SF')),
    lag             INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (predecessor_id, successor_id),
    CHECK (predecessor_id <> successor_id)
  );

  CREATE TABLE IF NOT EXISTS milestones (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id     INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_name TEXT NOT NULL,
    description    TEXT NOT NULL DEFAULT '',
    target_date    TEXT NOT NULL,
    activity_id    INTEGER REFERENCES activities(id) ON DELETE SET NULL,
    status         TEXT NOT NULL DEFAULT 'belum'
                   CHECK (status IN ('belum', 'tercapai')),
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS resources (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    resource_name TEXT NOT NULL UNIQUE,
    resource_type TEXT NOT NULL DEFAULT 'Tenaga kerja',
    unit          TEXT NOT NULL DEFAULT '',
    availability  INTEGER NOT NULL DEFAULT 0 CHECK (availability >= 0),
    description   TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS activity_resources (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE RESTRICT,
    quantity    REAL NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    allocation  TEXT NOT NULL DEFAULT '',
    notes       TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (activity_id, resource_id)
  );

  CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
  CREATE INDEX IF NOT EXISTS idx_activities_project ON activities(project_id);
  CREATE INDEX IF NOT EXISTS idx_activities_parent ON activities(parent_id);
  CREATE INDEX IF NOT EXISTS idx_dependencies_pred ON activity_dependencies(predecessor_id);
  CREATE INDEX IF NOT EXISTS idx_dependencies_succ ON activity_dependencies(successor_id);
  CREATE INDEX IF NOT EXISTS idx_milestones_project ON milestones(project_id);
  CREATE INDEX IF NOT EXISTS idx_activity_resources_activity ON activity_resources(activity_id);
  CREATE INDEX IF NOT EXISTS idx_activity_resources_resource ON activity_resources(resource_id);
`);

/** Isi data contoh awal bila database masih kosong. */
function seed() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (n > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (role, username, password_hash) VALUES (?, ?, ?)'
  );
  const insertRoom = db.prepare(
    'INSERT INTO rooms (nomor, tipe, harga, fasilitas) VALUES (?, ?, ?, ?)'
  );
  const insertTenant = db.prepare(
    'INSERT INTO tenants (user_id, nama, telepon, tanggal_masuk, room_id) VALUES (?, ?, ?, ?, ?)'
  );

  const ownerId = insertUser.run('owner', 'admin', hashPassword('admin123')).lastInsertRowid;

  insertRoom.run('A1', 'Standar', 900000, 'Kasur, Lemari, Kipas angin, Kamar mandi dalam');
  insertRoom.run('A2', 'Standar', 900000, 'Kasur, Lemari, Kipas angin, Kamar mandi dalam');
  insertRoom.run('B1', 'AC', 1400000, 'Kasur, Lemari, AC, Kulkas, Kamar mandi dalam');
  insertRoom.run('B2', 'AC', 1400000, 'Kasur, Lemari, AC, Kulkas, Kamar mandi dalam');

  const a1 = db.prepare('SELECT id FROM rooms WHERE nomor = ?').get('A1');
  const tenantUserId = insertUser.run('tenant', 'budi', hashPassword('budi123')).lastInsertRowid;
  insertTenant.run(tenantUserId, 'Budi Santoso', '081234567890', '2025-01-15', a1.id);

  void ownerId;
}

seed();

module.exports = db;
