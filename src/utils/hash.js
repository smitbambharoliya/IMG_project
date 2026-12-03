/**
 * Browser-side SHA-256 hashing fallback (used when backend is offline).
 */
export async function hashFileInBrowser(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = Array.from(new Uint8Array(digest));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function findDuplicatesInBrowser(files) {
  const bySize = new Map();
  for (const entry of files) {
    if (!entry.file) continue;
    const list = bySize.get(entry.size) || [];
    list.push(entry);
    bySize.set(entry.size, list);
  }

  const byHash = new Map();
  for (const group of bySize.values()) {
    if (group.length < 2) continue;
    for (const entry of group) {
      const hash = await hashFileInBrowser(entry.file);
      const list = byHash.get(hash) || [];
      list.push({ ...entry, hash });
      byHash.set(hash, list);
    }
  }

  const duplicates = [];
  for (const [hash, group] of byHash.entries()) {
    if (group.length > 1) {
      duplicates.push({ hash, size: group[0].size, files: group });
    }
  }
  return duplicates;
}
