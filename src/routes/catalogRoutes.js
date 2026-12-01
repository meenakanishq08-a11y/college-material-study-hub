const express = require('express');
const { db } = require('../db');
const { requireAdmin } = require('../auth');

const router = express.Router();

router.get('/departments', (_req, res) => {
  const departments = db.prepare(`
    SELECT d.*,
      (SELECT COUNT(*) FROM subjects s WHERE s.department_code = d.code) AS subject_count,
      (SELECT COUNT(*) FROM materials m WHERE m.department_code = d.code) AS material_count
    FROM departments d
    ORDER BY d.code ASC
  `).all();
  res.json({ departments });
});

router.post('/departments', requireAdmin, (req, res) => {
  const { code, name, description } = req.body || {};
  if (!code || !name) {
    return res.status(400).json({ error: 'Department code and name are required.' });
  }
  const cleanCode = String(code).trim().toUpperCase();
  const exists = db.prepare('SELECT id FROM departments WHERE code = ?').get(cleanCode);
  if (exists) {
    return res.status(409).json({ error: 'Department code already exists.' });
  }
  const info = db.prepare('INSERT INTO departments (code, name, description) VALUES (?, ?, ?)').run(
    cleanCode,
    String(name).trim(),
    description ? String(description).trim() : ''
  );
  const dept = db.prepare('SELECT * FROM departments WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ department: dept });
});

router.get('/subjects', (req, res) => {
  const { department, semester } = req.query;
  const conditions = [];
  const params = [];

  if (department && department !== 'ALL') {
    conditions.push('s.department_code = ?');
    params.push(String(department).toUpperCase());
  }
  if (semester && semester !== 'ALL') {
    conditions.push('s.semester = ?');
    params.push(Number(semester));
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const subjects = db.prepare(`
    SELECT s.*,
      (SELECT COUNT(*) FROM materials m WHERE m.subject_id = s.id) AS material_count
    FROM subjects s
    ${whereClause}
    ORDER BY s.department_code ASC, s.semester ASC, s.code ASC
  `).all(...params);

  res.json({ subjects });
});

router.post('/subjects', requireAdmin, (req, res) => {
  const { department_code, semester, code, name } = req.body || {};
  if (!department_code || !semester || !code || !name) {
    return res.status(400).json({ error: 'Department, semester, subject code, and subject name are required.' });
  }
  const dept = String(department_code).trim().toUpperCase();
  const sem = Number(semester);
  const cleanCode = String(code).trim().toUpperCase();
  const cleanName = String(name).trim();

  if (sem < 1 || sem > 8) {
    return res.status(400).json({ error: 'Semester must be between 1 and 8.' });
  }

  const exists = db.prepare(
    'SELECT id FROM subjects WHERE department_code = ? AND semester = ? AND code = ?'
  ).get(dept, sem, cleanCode);
  if (exists) {
    return res.status(409).json({ error: 'Subject already exists in this department and semester.' });
  }

  const info = db.prepare(
    'INSERT INTO subjects (department_code, semester, code, name) VALUES (?, ?, ?, ?)'
  ).run(dept, sem, cleanCode, cleanName);

  const subject = db.prepare('SELECT * FROM subjects WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ subject });
});

module.exports = router;
