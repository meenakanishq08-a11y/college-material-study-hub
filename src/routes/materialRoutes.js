const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { db } = require('../db');
const { optionalAuth, requireAuth, requireAdmin } = require('../auth');

const router = express.Router();
const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.md']);
const VALID_TYPES = new Set(['Notes', 'Assignment', 'PYQ', 'Important Questions', 'Lab Manual']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 48);
    cb(null, `${Date.now()}_${base}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error('Unsupported file type. Allowed: PDF, DOC, DOCX, PPT, PPTX, TXT, MD.'));
    }
    cb(null, true);
  }
});

function resolveSafeUploadPath(fileName) {
  const safeBase = path.basename(String(fileName || ''));
  const resolved = path.resolve(UPLOADS_DIR, safeBase);
  if (!resolved.startsWith(path.resolve(UPLOADS_DIR))) {
    return null;
  }
  return resolved;
}

function getEnrichedMaterialById(id, userId = null) {
  return db.prepare(`
    SELECT m.*,
      s.code AS subject_code,
      s.name AS subject_name,
      u.name AS uploader_name,
      CASE WHEN ? IS NOT NULL AND EXISTS (
        SELECT 1 FROM bookmarks b WHERE b.user_id = ? AND b.material_id = m.id
      ) THEN 1 ELSE 0 END AS is_bookmarked
    FROM materials m
    JOIN subjects s ON s.id = m.subject_id
    LEFT JOIN users u ON u.id = m.uploaded_by
    WHERE m.id = ?
  `).get(userId, userId, Number(id));
}

router.get('/', optionalAuth, (req, res) => {
  const { department, semester, subject_id, type, q, bookmarked, sort } = req.query;
  const userId = req.user ? req.user.id : null;

  const conditions = [];
  const params = [userId, userId];

  if (department && department !== 'ALL') {
    conditions.push('m.department_code = ?');
    params.push(String(department).toUpperCase());
  }
  if (semester && semester !== 'ALL') {
    conditions.push('m.semester = ?');
    params.push(Number(semester));
  }
  if (subject_id && subject_id !== 'ALL') {
    conditions.push('m.subject_id = ?');
    params.push(Number(subject_id));
  }
  if (type && type !== 'ALL') {
    conditions.push('m.material_type = ?');
    params.push(String(type));
  }
  if (q && String(q).trim()) {
    const pattern = `%${String(q).trim()}%`;
    conditions.push(`(
      m.title LIKE ? OR
      COALESCE(m.description, '') LIKE ? OR
      COALESCE(m.unit, '') LIKE ? OR
      s.code LIKE ? OR
      s.name LIKE ?
    )`);
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (bookmarked === 'true') {
    if (!userId) {
      return res.json({ materials: [] });
    }
    conditions.push('EXISTS (SELECT 1 FROM bookmarks b2 WHERE b2.user_id = ? AND b2.material_id = m.id)');
    params.push(userId);
  }

  let orderBy = 'm.created_at DESC, m.id DESC';
  if (sort === 'popular') {
    orderBy = 'm.downloads DESC, m.id DESC';
  } else if (sort === 'title') {
    orderBy = 'm.title ASC';
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT m.*,
      s.code AS subject_code,
      s.name AS subject_name,
      u.name AS uploader_name,
      CASE WHEN ? IS NOT NULL AND EXISTS (
        SELECT 1 FROM bookmarks b WHERE b.user_id = ? AND b.material_id = m.id
      ) THEN 1 ELSE 0 END AS is_bookmarked
    FROM materials m
    JOIN subjects s ON s.id = m.subject_id
    LEFT JOIN users u ON u.id = m.uploaded_by
    ${whereClause}
    ORDER BY ${orderBy}
  `).all(...params);

  const materials = rows.map((r) => ({ ...r, is_bookmarked: Boolean(r.is_bookmarked) }));
  res.json({ materials });
});

router.get('/:id', optionalAuth, (req, res) => {
  const userId = req.user ? req.user.id : null;
  const row = getEnrichedMaterialById(req.params.id, userId);
  if (!row) {
    return res.status(404).json({ error: 'Study material not found.' });
  }
  res.json({ material: { ...row, is_bookmarked: Boolean(row.is_bookmarked) } });
});

router.get('/:id/preview', (req, res) => {
  const row = db.prepare('SELECT * FROM materials WHERE id = ?').get(Number(req.params.id));
  if (!row) {
    return res.status(404).json({ error: 'Study material not found.' });
  }
  const filePath = resolveSafeUploadPath(row.file_name);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File is missing on server.' });
  }

  res.setHeader('Content-Type', row.mime_type || 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${row.original_name.replace(/"/g, '')}"`);
  fs.createReadStream(filePath).pipe(res);
});

router.get('/:id/download', (req, res) => {
  const row = db.prepare('SELECT * FROM materials WHERE id = ?').get(Number(req.params.id));
  if (!row) {
    return res.status(404).json({ error: 'Study material not found.' });
  }
  const filePath = resolveSafeUploadPath(row.file_name);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File is missing on server.' });
  }

  db.prepare('UPDATE materials SET downloads = downloads + 1 WHERE id = ?').run(row.id);
  const safeDownloadName = String(row.original_name || row.file_name).replace(/["\r\n]/g, '');
  res.setHeader('Content-Type', row.mime_type || 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
  fs.createReadStream(filePath).pipe(res);
});

router.post('/:id/bookmark', requireAuth, (req, res) => {
  const materialId = Number(req.params.id);
  const exists = db.prepare('SELECT id FROM materials WHERE id = ?').get(materialId);
  if (!exists) {
    return res.status(404).json({ error: 'Study material not found.' });
  }

  const existing = db.prepare(
    'SELECT 1 FROM bookmarks WHERE user_id = ? AND material_id = ?'
  ).get(req.user.id, materialId);

  if (existing) {
    db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND material_id = ?').run(req.user.id, materialId);
    return res.json({ bookmarked: false });
  }

  db.prepare('INSERT INTO bookmarks (user_id, material_id) VALUES (?, ?)').run(req.user.id, materialId);
  return res.json({ bookmarked: true });
});

router.post('/', requireAdmin, upload.single('file'), (req, res) => {
  try {
    const { title, description, department_code, semester, subject_id, material_type, unit } = req.body || {};

    if (!req.file) {
      return res.status(400).json({ error: 'Please select a study material file to upload (PDF/DOC/PPT/TXT).' });
    }
    if (!title || !department_code || !semester || !subject_id || !material_type) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Title, department, semester, subject, and category are required.' });
    }
    if (!VALID_TYPES.has(material_type)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Invalid material type.' });
    }

    const subject = db.prepare('SELECT * FROM subjects WHERE id = ?').get(Number(subject_id));
    if (!subject) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Selected subject does not exist.' });
    }

    const info = db.prepare(`
      INSERT INTO materials (
        title, description, department_code, semester, subject_id, material_type,
        unit, file_name, original_name, file_size, mime_type, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(title).trim(),
      description ? String(description).trim() : '',
      String(department_code).trim().toUpperCase(),
      Number(semester),
      subject.id,
      material_type,
      unit ? String(unit).trim() : 'All Units',
      req.file.filename,
      req.file.originalname,
      req.file.size,
      req.file.mimetype || 'application/pdf',
      req.user.id
    );

    const created = getEnrichedMaterialById(info.lastInsertRowid, req.user.id);
    return res.status(201).json({ material: { ...created, is_bookmarked: false } });
  } catch (err) {
    if (req.file && req.file.path) fs.unlink(req.file.path, () => {});
    return res.status(500).json({ error: err.message || 'Failed to upload study material.' });
  }
});

router.put('/:id', requireAdmin, upload.single('file'), (req, res) => {
  const materialId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM materials WHERE id = ?').get(materialId);
  if (!existing) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(404).json({ error: 'Study material not found.' });
  }

  const { title, description, department_code, semester, subject_id, material_type, unit } = req.body || {};
  const nextType = material_type || existing.material_type;
  if (!VALID_TYPES.has(nextType)) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'Invalid material type.' });
  }

  const nextSubId = subject_id ? Number(subject_id) : existing.subject_id;
  const subject = db.prepare('SELECT id FROM subjects WHERE id = ?').get(nextSubId);
  if (!subject) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'Selected subject does not exist.' });
  }

  let nextFileName = existing.file_name;
  let nextOrigName = existing.original_name;
  let nextFileSize = existing.file_size;
  let nextMime = existing.mime_type;

  if (req.file) {
    const oldPath = resolveSafeUploadPath(existing.file_name);
    if (oldPath && fs.existsSync(oldPath)) {
      fs.unlink(oldPath, () => {});
    }
    nextFileName = req.file.filename;
    nextOrigName = req.file.originalname;
    nextFileSize = req.file.size;
    nextMime = req.file.mimetype || 'application/pdf';
  }

  db.prepare(`
    UPDATE materials
    SET title = ?, description = ?, department_code = ?, semester = ?, subject_id = ?,
        material_type = ?, unit = ?, file_name = ?, original_name = ?, file_size = ?,
        mime_type = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title ? String(title).trim() : existing.title,
    description !== undefined ? String(description).trim() : existing.description,
    department_code ? String(department_code).trim().toUpperCase() : existing.department_code,
    semester ? Number(semester) : existing.semester,
    nextSubId,
    nextType,
    unit !== undefined ? String(unit).trim() : existing.unit,
    nextFileName,
    nextOrigName,
    nextFileSize,
    nextMime,
    materialId
  );

  const updated = getEnrichedMaterialById(materialId, req.user.id);
  return res.json({ material: { ...updated, is_bookmarked: Boolean(updated.is_bookmarked) } });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const materialId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM materials WHERE id = ?').get(materialId);
  if (!existing) {
    return res.status(404).json({ error: 'Study material not found.' });
  }

  const filePath = resolveSafeUploadPath(existing.file_name);
  db.prepare('DELETE FROM materials WHERE id = ?').run(materialId);
  if (filePath && fs.existsSync(filePath)) {
    fs.unlink(filePath, () => {});
  }

  res.json({ deleted: true, id: materialId });
});

module.exports = router;
