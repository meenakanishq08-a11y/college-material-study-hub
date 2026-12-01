const express = require('express');
const path = require('path');
const { seedDatabaseIfEmpty } = require('./seed');
const authRoutes = require('./routes/authRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const materialRoutes = require('./routes/materialRoutes');
const statsRoutes = require('./routes/statsRoutes');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

seedDatabaseIfEmpty();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/stats', statsRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'College Material Study Hub' });
});

const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

// Fallback to index.html for client-side navigation
app.get('/{*splat}', (req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Centralized error handler (including Multer upload errors)
app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
  res.status(status).json({ error: err.message || 'Internal server error.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`College Material Study Hub running at http://localhost:${PORT}`);
  });
}

module.exports = { app };
