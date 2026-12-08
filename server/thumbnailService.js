import sharp from 'sharp';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBufferCache, setBufferCache } from './cache.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let thumbCacheDir = path.resolve(__dirname, '..', 'data', 'thumbnails');

export function initThumbnailCache(dataDir) {
  const baseDir = dataDir || process.env.GALLERY_DATA_DIR || path.resolve(__dirname, '..', 'data');
  thumbCacheDir = path.join(baseDir, 'thumbnails');
  fsSync.mkdirSync(thumbCacheDir, { recursive: true });
  return thumbCacheDir;
}

export async function generateThumbnail(filePath) {
  const stats = await fs.stat(filePath);
  const hashKey = crypto
    .createHash('md5')
    .update(`${filePath}:${Math.floor(stats.mtimeMs)}`)
    .digest('hex');
  const cacheKey = `thumb:${hashKey}`;

  // 1. Check fast memory / Redis cache
  const cached = await getBufferCache(cacheKey);
  if (cached) {
    return cached;
  }

  // 2. Check persistent disk cache in userData/thumbnails
  fsSync.mkdirSync(thumbCacheDir, { recursive: true });
  const diskThumbPath = path.join(thumbCacheDir, `${hashKey}.webp`);
  try {
    const diskBuf = await fs.readFile(diskThumbPath);
    await setBufferCache(cacheKey, diskBuf, 3600);
    return diskBuf;
  } catch {
    // Disk miss — generate with sharp
  }

  // 3. Generate resized WebP thumbnail and persist to disk + Redis/memory
  const buffer = await sharp(filePath)
    .rotate()
    .resize(320, 320, { fit: 'cover', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  fs.writeFile(diskThumbPath, buffer).catch(() => {});
  await setBufferCache(cacheKey, buffer, 3600);
  return buffer;
}
