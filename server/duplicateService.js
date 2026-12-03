import crypto from 'node:crypto';
import fs from 'node:fs';
import { updateFileHashRecord } from './db.js';

export function computeFileHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export async function findDuplicateGroups(files) {
  // Pre-group by exact file size so we only hash potential matches
  const bySize = new Map();
  for (const file of files) {
    const list = bySize.get(file.size) || [];
    list.push(file);
    bySize.set(file.size, list);
  }

  const byHash = new Map();
  for (const group of bySize.values()) {
    if (group.length < 2) continue;

    for (const file of group) {
      try {
        const hash = await computeFileHash(file.path);
        updateFileHashRecord(file.id, hash);
        const list = byHash.get(hash) || [];
        list.push({ ...file, hash });
        byHash.set(hash, list);
      } catch {
        // Skip unreadable files
      }
    }
  }

  const duplicates = [];
  for (const [hash, group] of byHash.entries()) {
    if (group.length > 1) {
      duplicates.push({
        hash,
        size: group[0].size,
        files: group,
      });
    }
  }

  return duplicates.sort((a, b) => b.size * b.files.length - a.size * a.files.length);
}
