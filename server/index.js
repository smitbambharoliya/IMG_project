import express from 'express';
import cors from 'cors';
import { initCache, isRedisConnected, getCache, setCache, clearSearchCache } from './cache.js';
import {
  upsertFiles,
  deleteFileByPath,
  queryFiles,
  getDbStats,
  toggleFavoriteRecord,
  addTagToFilesRecord,
  removeTagFromFileRecord,
  createAlbumRecord,
  addFilesToAlbumRecord,
  removeFileFromAlbumRecord,
  deleteAlbumRecord,
  getAllMetadata,
} from './db.js';
import { generateThumbnail } from './thumbnailService.js';
import { findDuplicateGroups } from './duplicateService.js';

const PORT = Number(process.env.API_PORT || 4000);
const app = express();

app.use(cors());
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    db: 'sqlite',
    redis: isRedisConnected() ? 'connected' : 'fallback-memory',
    ...getDbStats(),
  });
});

app.post('/api/files/sync', async (req, res) => {
  try {
    const { files } = req.body;
    if (!Array.isArray(files)) {
      return res.status(400).json({ error: 'files array is required' });
    }
    upsertFiles(files);
    await clearSearchCache();
    res.json({ ok: true, synced: files.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/files', async (req, res) => {
  try {
    const { search = '', type = 'all', sort = 'name-asc' } = req.query;
    const cacheKey = `search:${search}:${type}:${sort}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ cached: true, files: JSON.parse(cached) });
    }

    const files = queryFiles({ search, type, sort });
    await setCache(cacheKey, JSON.stringify(files), 120);
    res.json({ cached: false, files });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/files', async (req, res) => {
  try {
    const { path: filePath } = req.body;
    if (!filePath) {
      return res.status(400).json({ error: 'path is required' });
    }
    deleteFileByPath(filePath);
    await clearSearchCache();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/thumbnail', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath || typeof filePath !== 'string') {
      return res.status(400).send('Missing path');
    }

    const buffer = await generateThumbnail(filePath);
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
  } catch (err) {
    res.status(404).send(err.message);
  }
});

app.get('/api/metadata', (_req, res) => {
  try {
    res.json(getAllMetadata());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/favorites/toggle', (req, res) => {
  try {
    const { fileId, isFavorite } = req.body;
    if (!fileId) return res.status(400).json({ error: 'fileId is required' });
    toggleFavoriteRecord(fileId, Boolean(isFavorite));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tags', (req, res) => {
  try {
    const { fileIds, tag } = req.body;
    if (!Array.isArray(fileIds) || !tag) {
      return res.status(400).json({ error: 'fileIds and tag are required' });
    }
    addTagToFilesRecord(fileIds, tag);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tags', (req, res) => {
  try {
    const { fileId, tag } = req.body;
    if (!fileId || !tag) return res.status(400).json({ error: 'fileId and tag are required' });
    removeTagFromFileRecord(fileId, tag);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/albums', (req, res) => {
  try {
    const { name } = req.body;
    const album = createAlbumRecord(name);
    res.json({ ok: true, album });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/albums/:id/files', (req, res) => {
  try {
    const albumId = Number(req.params.id);
    const { fileIds } = req.body;
    if (!Array.isArray(fileIds)) return res.status(400).json({ error: 'fileIds is required' });
    addFilesToAlbumRecord(albumId, fileIds);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/albums/:id/files', (req, res) => {
  try {
    const albumId = Number(req.params.id);
    const { fileId } = req.body;
    removeFileFromAlbumRecord(albumId, fileId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/albums/:id', (req, res) => {
  try {
    deleteAlbumRecord(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/duplicates', async (req, res) => {
  try {
    const { files } = req.body;
    if (!Array.isArray(files)) return res.status(400).json({ error: 'files array is required' });
    const groups = await findDuplicateGroups(files);
    res.json({ ok: true, groups });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

initCache().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 API server listening on http://localhost:${PORT}`);
  });
});
