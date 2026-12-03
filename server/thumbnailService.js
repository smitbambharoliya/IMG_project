import sharp from 'sharp';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { getBufferCache, setBufferCache } from './cache.js';

export async function generateThumbnail(filePath) {
  const cacheKey = `thumb:${crypto.createHash('md5').update(filePath).digest('hex')}`;
  const cached = await getBufferCache(cacheKey);
  if (cached) {
    return cached;
  }

  await fs.access(filePath);

  const buffer = await sharp(filePath)
    .rotate()
    .resize(320, 320, { fit: 'cover', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  await setBufferCache(cacheKey, buffer, 3600);
  return buffer;
}
