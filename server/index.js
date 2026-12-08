import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { initCache, isRedisConnected, getCache, setCache, clearSearchCache } from './cache.js';
import {
  initDatabase,
  closeDatabase,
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
import { generateThumbnail, initThumbnailCache } from './thumbnailService.js';
import { findDuplicateGroups } from './duplicateService.js';
import pathValidator from '../shared/pathValidator.cjs';

const { validateReadPath, validateWritePath } = pathValidator;

const HOST = '127.0.0.1';
const ALLOWED_ORIGINS = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'null', // Electron file:// renderer origin
]);

let runtimeAuthToken = null;

function readFallbackToken() {
  if (process.env.API_AUTH_TOKEN) {
    return process.env.API_AUTH_TOKEN;
  }
  const appDataDir =
    process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const candidatePaths = [
    path.join(appDataDir, 'img-gallery', '.api-token'),
    path.join(appDataDir, 'IMG Gallery', '.api-token'),
    path.join(appDataDir, 'Electron', '.api-token'),
  ];
  for (const tokenPath of candidatePaths) {
    try {
      const token = fs.readFileSync(tokenPath, 'utf8').trim();
      if (token) return token;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function safeTokenEqual(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function requireAuth(req, res, next) {
  const expected = runtimeAuthToken || readFallbackToken();
  if (!expected) {
    return res.status(503).json({ error: 'Auth token not initialized yet.' });
  }
  const provided =
    req.get('x-auth-token') ||
    (req.path === '/thumbnail' ? req.query.token : null);

  if (!safeTokenEqual(provided, expected)) {
    return res.status(401).json({ error: 'Unauthorized: invalid or missing auth token.' });
  }
  return next();
}

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || ALLOWED_ORIGINS.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked origin: ${origin}`));
      },
      allowedHeaders: ['Content-Type', 'X-Auth-Token'],
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    }),
  );
  app.use(express.json({ limit: '25mb' }));
  app.use('/api', requireAuth);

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
      const validFiles = files.filter((f) => {
        try {
          if (!f || typeof f.path !== 'string') return false;
          validateReadPath(f.path, { allowDriveRoot: false });
          return true;
        } catch {
          return false;
        }
      });
      upsertFiles(validFiles);
      await clearSearchCache();
      res.json({ ok: true, synced: validFiles.length });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/files', async (req, res) => {
    try {
      const {
        search = '',
        type = 'all',
        folder = 'all',
        favoritesOnly = 'false',
        sort = 'name-asc',
        page = '1',
        limit = '200',
      } = req.query;

      const safeLimit = Math.min(Math.max(1, Number(limit) || 200), 1000);
      const safePage = Math.max(1, Number(page) || 1);
      const offset = (safePage - 1) * safeLimit;
      const favFlag = favoritesOnly === 'true' || favoritesOnly === '1';

      const cacheKey = `search:${search}:${type}:${folder}:${favFlag}:${sort}:${safePage}:${safeLimit}`;

      const cached = await getCache(cacheKey);
      if (cached) {
        return res.json({ cached: true, ...JSON.parse(cached) });
      }

      const result = queryFiles({
        search,
        type,
        folder,
        favoritesOnly: favFlag,
        sort,
        limit: safeLimit,
        offset,
      });
      const payload = {
        ...result,
        page: safePage,
        totalPages: Math.max(1, Math.ceil(result.total / safeLimit)),
      };
      await setCache(cacheKey, JSON.stringify(payload), 120);
      res.json({ cached: false, ...payload });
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
      const safePath = validateWritePath(filePath, { mustExist: false });
      deleteFileByPath(safePath);
      await clearSearchCache();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/thumbnail', async (req, res) => {
    try {
      const rawPath = req.query.path;
      if (!rawPath || typeof rawPath !== 'string') {
        return res.status(400).send('Missing path');
      }

      const safePath = validateReadPath(rawPath, { allowDriveRoot: false });
      const buffer = await generateThumbnail(safePath);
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
      const safeFiles = files.filter((f) => {
        try {
          validateReadPath(f.path, { allowDriveRoot: false });
          return true;
        } catch {
          return false;
        }
      });
      const groups = await findDuplicateGroups(safeFiles);
      res.json({ ok: true, groups });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return app;
}

export async function startServer({
  port = Number(process.env.API_PORT || 4000),
  authToken,
  dataDir,
} = {}) {
  if (authToken) {
    runtimeAuthToken = authToken;
  }
  initDatabase(dataDir);
  initThumbnailCache(dataDir);
  await initCache();

  const app = createApp();
  const server = await new Promise((resolve, reject) => {
    const srv = app.listen(port, HOST, () => resolve(srv));
    srv.on('error', reject);
  });

  console.log(`🚀 API server listening on http://${HOST}:${port}`);
  return {
    app,
    server,
    port,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          closeDatabase();
          resolve();
        });
      }),
  };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  startServer();
}
