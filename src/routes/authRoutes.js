const express = require('express');
const { db } = require('../db');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('../auth');

const router = express.Router();

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    enrollment_no: user.enrollment_no,
    department_code: user.department_code,
    semester: user.semester,
    role: user.role,
    created_at: user.created_at
  };
}

router.post('/register', (req, res) => {
  const { name, email, password, enrollment_no, department_code, semester } = req.body || {};

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const dept = (department_code || 'CSE').toUpperCase();
  const sem = Math.min(8, Math.max(1, Number(semester) || 5));

  const info = db.prepare(`
    INSERT INTO users (name, email, enrollment_no, department_code, semester, role, password_hash)
    VALUES (?, ?, ?, ?, ?, 'student', ?)
  `).run(
    String(name).trim(),
    normalizedEmail,
    enrollment_no ? String(enrollment_no).trim() : null,
    dept,
    sem,
    hashPassword(password)
  );

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  const safeUser = sanitizeUser(user);
  const token = signToken({ id: safeUser.id, email: safeUser.email, role: safeUser.role, name: safeUser.name });

  return res.status(201).json({ token, user: safeUser });
});

router.post('/login', (req, res) => {
  const { email, password, expected_role } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (expected_role && user.role !== expected_role) {
    return res.status(403).json({
      error: expected_role === 'admin'
        ? 'This account does not have Admin privileges.'
        : 'Please use the Admin Login tab for faculty/admin accounts.'
    });
  }

  const safeUser = sanitizeUser(user);
  const token = signToken({ id: safeUser.id, email: safeUser.email, role: safeUser.role, name: safeUser.name });

  return res.json({ token, user: safeUser });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }
  return res.json({ user: sanitizeUser(user) });
});

router.patch('/me', requireAuth, (req, res) => {
  const { department_code, semester, name } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const nextDept = department_code ? String(department_code).toUpperCase() : user.department_code;
  const nextSem = semester ? Math.min(8, Math.max(1, Number(semester))) : user.semester;
  const nextName = name ? String(name).trim() : user.name;

  db.prepare('UPDATE users SET name = ?, department_code = ?, semester = ? WHERE id = ?').run(
    nextName,
    nextDept,
    nextSem,
    user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return res.json({ user: sanitizeUser(updated) });
});

module.exports = router;
