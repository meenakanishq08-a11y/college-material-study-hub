const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DB_DIR = path.join(__dirname, '..', 'database');
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'study_hub.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      enrollment_no TEXT,
      department_code TEXT DEFAULT 'CSE',
      semester INTEGER DEFAULT 5,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_code TEXT NOT NULL,
      semester INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      UNIQUE (department_code, semester, code)
    );

    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      department_code TEXT NOT NULL,
      semester INTEGER NOT NULL,
      subject_id INTEGER NOT NULL,
      material_type TEXT NOT NULL CHECK (
        material_type IN ('Notes', 'Assignment', 'PYQ', 'Important Questions', 'Lab Manual')
      ),
      unit TEXT,
      file_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT DEFAULT 'application/pdf',
      uploaded_by INTEGER,
      downloads INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      user_id INTEGER NOT NULL,
      material_id INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, material_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_materials_dept_sem_sub
      ON materials (department_code, semester, subject_id);
    CREATE INDEX IF NOT EXISTS idx_materials_type
      ON materials (material_type);
  `);
}

initSchema();

module.exports = { db, initSchema, DB_PATH };
