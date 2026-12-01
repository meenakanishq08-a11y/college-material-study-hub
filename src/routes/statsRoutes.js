const express = require('express');
const { db } = require('../db');
const { optionalAuth } = require('../auth');

const router = express.Router();

router.get('/', optionalAuth, (req, res) => {
  const totalMaterials = db.prepare('SELECT COUNT(*) AS cnt FROM materials').get().cnt;
  const totalSubjects = db.prepare('SELECT COUNT(*) AS cnt FROM subjects').get().cnt;
  const totalDepartments = db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt;
  const totalDownloads = db.prepare('SELECT COALESCE(SUM(downloads), 0) AS total FROM materials').get().total;
  const totalStudents = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'student'").get().cnt;

  const byType = db.prepare(`
    SELECT material_type, COUNT(*) AS count
    FROM materials
    GROUP BY material_type
    ORDER BY count DESC
  `).all();

  let userStats = null;
  if (req.user) {
    const user = db.prepare('SELECT department_code, semester FROM users WHERE id = ?').get(req.user.id);
    const bookmarkCount = db.prepare('SELECT COUNT(*) AS cnt FROM bookmarks WHERE user_id = ?').get(req.user.id).cnt;
    const mySemMaterials = user
      ? db.prepare('SELECT COUNT(*) AS cnt FROM materials WHERE department_code = ? AND semester = ?').get(
          user.department_code,
          user.semester
        ).cnt
      : 0;
    userStats = {
      bookmark_count: bookmarkCount,
      my_semester_materials: mySemMaterials
    };
  }

  res.json({
    total_materials: totalMaterials,
    total_subjects: totalSubjects,
    total_departments: totalDepartments,
    total_downloads: totalDownloads,
    total_students: totalStudents,
    by_type: byType,
    user_stats: userStats
  });
});

module.exports = router;
