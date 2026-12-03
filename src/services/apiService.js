const API_BASE = 'http://localhost:4000/api';

export async function checkBackendHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function syncFilesToBackend(files) {
  try {
    const payload = files.map((f) => ({
      id: f.id,
      name: f.name,
      path: f.path,
      folder: f.folder,
      type: f.type,
      ext: f.ext,
      size: f.size,
      lastModified: f.lastModified,
    }));

    const res = await fetch(`${API_BASE}/files/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: payload }),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function deleteFileFromBackend(filePath) {
  try {
    await fetch(`${API_BASE}/files`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: filePath }),
    });
  } catch {
    // Ignore if backend is offline
  }
}

export function getThumbnailUrl(entry) {
  if (entry.type === 'image' && entry.mediaUrl && entry.path) {
    return `${API_BASE}/thumbnail?path=${encodeURIComponent(entry.path)}`;
  }
  return null;
}

export async function fetchMetadata() {
  try {
    const res = await fetch(`${API_BASE}/metadata`);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function apiToggleFavorite(fileId, isFavorite) {
  try {
    await fetch(`${API_BASE}/favorites/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, isFavorite }),
    });
  } catch {
    // Ignore if backend is offline
  }
}

export async function apiAddTag(fileIds, tag) {
  try {
    await fetch(`${API_BASE}/tags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileIds, tag }),
    });
  } catch {
    // Ignore if backend is offline
  }
}

export async function apiRemoveTag(fileId, tag) {
  try {
    await fetch(`${API_BASE}/tags`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId, tag }),
    });
  } catch {
    // Ignore if backend is offline
  }
}

export async function apiCreateAlbum(name) {
  try {
    const res = await fetch(`${API_BASE}/albums`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function apiAddFilesToAlbum(albumId, fileIds) {
  try {
    await fetch(`${API_BASE}/albums/${albumId}/files`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileIds }),
    });
  } catch {
    // Ignore if backend is offline
  }
}

export async function apiRemoveFileFromAlbum(albumId, fileId) {
  try {
    await fetch(`${API_BASE}/albums/${albumId}/files`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId }),
    });
  } catch {
    // Ignore if backend is offline
  }
}

export async function apiFindDuplicates(files) {
  try {
    const payload = files.map((f) => ({
      id: f.id,
      name: f.name,
      path: f.path,
      folder: f.folder,
      size: f.size,
      type: f.type,
      mediaUrl: f.mediaUrl || null,
    }));
    const res = await fetch(`${API_BASE}/duplicates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: payload }),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
