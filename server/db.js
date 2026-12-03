import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'gallery.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    path TEXT NOT NULL UNIQUE,
    folder TEXT,
    type TEXT,
    ext TEXT,
    size INTEGER DEFAULT 0,
    last_modified INTEGER DEFAULT 0,
    hash TEXT,
    is_favorite INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (unixepoch() * 1000)
  );

  CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS file_tags (
    file_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (file_id, tag_id),
    FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    created_at INTEGER DEFAULT (unixepoch() * 1000)
  );

  CREATE TABLE IF NOT EXISTS album_files (
    album_id INTEGER NOT NULL,
    file_id TEXT NOT NULL,
    PRIMARY KEY (album_id, file_id),
    FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE CASCADE,
    FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_files_name ON files(name);
  CREATE INDEX IF NOT EXISTS idx_files_hash ON files(hash);
`);

const upsertStmt = db.prepare(`
  INSERT INTO files (id, name, path, folder, type, ext, size, last_modified)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(path) DO UPDATE SET
    id = excluded.id,
    name = excluded.name,
    folder = excluded.folder,
    type = excluded.type,
    ext = excluded.ext,
    size = excluded.size,
    last_modified = excluded.last_modified
`);

export function upsertFiles(files) {
  db.exec('BEGIN');
  try {
    for (const f of files) {
      upsertStmt.run(
        f.id,
        f.name,
        f.path,
        f.folder || '(root)',
        f.type,
        f.ext,
        f.size || 0,
        Math.floor(f.lastModified || 0),
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function deleteFileByPath(filePath) {
  const stmt = db.prepare('DELETE FROM files WHERE path = ?');
  return stmt.run(filePath);
}

export function queryFiles({ search = '', type = 'all', sort = 'name-asc' } = {}) {
  const conditions = [];
  const params = [];

  if (search.trim()) {
    conditions.push('LOWER(name) LIKE ?');
    params.push(`%${search.trim().toLowerCase()}%`);
  }

  if (type !== 'all') {
    if (type === 'image' || type === 'video') {
      conditions.push('type = ?');
      params.push(type);
    } else {
      conditions.push('ext = ?');
      params.push(type);
    }
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const orderMap = {
    'name-asc': 'name COLLATE NOCASE ASC',
    'name-desc': 'name COLLATE NOCASE DESC',
    'date-desc': 'last_modified DESC',
    'date-asc': 'last_modified ASC',
    'size-desc': 'size DESC',
    'size-asc': 'size ASC',
  };
  const orderBy = orderMap[sort] || orderMap['name-asc'];

  const stmt = db.prepare(`SELECT * FROM files ${where} ORDER BY ${orderBy}`);
  return stmt.all(...params);
}

export function getDbStats() {
  const row = db.prepare('SELECT COUNT(*) as total FROM files').get();
  return { totalFiles: row?.total ?? 0, dbPath: DB_PATH };
}

export function toggleFavoriteRecord(fileId, isFavorite) {
  db.prepare('UPDATE files SET is_favorite = ? WHERE id = ?').run(isFavorite ? 1 : 0, fileId);
}

export function addTagToFilesRecord(fileIds, tagName) {
  const clean = tagName.trim().toLowerCase();
  if (!clean) return;

  db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(clean);
  const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(clean);
  if (!tag) return;

  const insertFileTag = db.prepare('INSERT OR IGNORE INTO file_tags (file_id, tag_id) VALUES (?, ?)');
  db.exec('BEGIN');
  try {
    for (const fileId of fileIds) {
      insertFileTag.run(fileId, tag.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function removeTagFromFileRecord(fileId, tagName) {
  const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(tagName.trim().toLowerCase());
  if (!tag) return;
  db.prepare('DELETE FROM file_tags WHERE file_id = ? AND tag_id = ?').run(fileId, tag.id);
}

export function createAlbumRecord(name) {
  const clean = name.trim();
  if (!clean) throw new Error('Album name is required');
  db.prepare('INSERT OR IGNORE INTO albums (name) VALUES (?)').run(clean);
  return db.prepare('SELECT id, name, created_at FROM albums WHERE name = ?').get(clean);
}

export function addFilesToAlbumRecord(albumId, fileIds) {
  const stmt = db.prepare('INSERT OR IGNORE INTO album_files (album_id, file_id) VALUES (?, ?)');
  db.exec('BEGIN');
  try {
    for (const fileId of fileIds) {
      stmt.run(albumId, fileId);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function removeFileFromAlbumRecord(albumId, fileId) {
  db.prepare('DELETE FROM album_files WHERE album_id = ? AND file_id = ?').run(albumId, fileId);
}

export function deleteAlbumRecord(albumId) {
  db.prepare('DELETE FROM albums WHERE id = ?').run(albumId);
}

export function updateFileHashRecord(fileId, hash) {
  db.prepare('UPDATE files SET hash = ? WHERE id = ?').run(hash, fileId);
}

export function getAllMetadata() {
  const favRows = db.prepare('SELECT id FROM files WHERE is_favorite = 1').all();
  const tagRows = db.prepare(`
    SELECT ft.file_id, t.name
    FROM file_tags ft
    JOIN tags t ON t.id = ft.tag_id
    ORDER BY t.name ASC
  `).all();
  const allTags = db.prepare('SELECT name FROM tags ORDER BY name ASC').all().map((r) => r.name);
  const albumRows = db.prepare('SELECT id, name FROM albums ORDER BY name ASC').all();
  const albumFileRows = db.prepare('SELECT album_id, file_id FROM album_files').all();

  const fileTags = {};
  for (const row of tagRows) {
    if (!fileTags[row.file_id]) fileTags[row.file_id] = [];
    fileTags[row.file_id].push(row.name);
  }

  const albumFilesMap = new Map();
  for (const row of albumFileRows) {
    if (!albumFilesMap.has(row.album_id)) albumFilesMap.set(row.album_id, []);
    albumFilesMap.get(row.album_id).push(row.file_id);
  }

  const albums = albumRows.map((a) => ({
    id: a.id,
    name: a.name,
    fileIds: albumFilesMap.get(a.id) || [],
  }));

  return {
    favorites: favRows.map((r) => r.id),
    fileTags,
    allTags,
    albums,
  };
}

export default db;
