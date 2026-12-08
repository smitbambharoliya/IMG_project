const API_BASE = 'http://127.0.0.1:4000/api';

let cachedToken = null;

export async function getApiAuthToken() {
  if (cachedToken) return cachedToken;
  if (window.electronAPI?.getAuthToken) {
    try {
      cachedToken = await window.electronAPI.getAuthToken();
      return cachedToken;
    } catch {
      return null;
    }
  }
  return null;
}

async function apiFetch(endpoint, options = {}) {
  const token = await getApiAuthToken();
  const headers = {
    ...(options.headers || {}),
  };
  if (token) {
    headers['X-Auth-Token'] = token;
  }
  return fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });
}

export async function checkBackendHealth() {
  try {
    const res = await apiFetch('/health');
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

    const res = await apiFetch('/files/sync', {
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
    await apiFetch('/files', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: filePath }),
    });
  } catch {
    // Ignore if backend is offline
  }
}

export function getThumbnailUrl(entry, token = cachedToken) {
  if (entry.type === 'image' && entry.mediaUrl && entry.path && token) {
    return `${API_BASE}/thumbnail?path=${encodeURIComponent(entry.path)}&token=${encodeURIComponent(token)}`;
  }
  return null;
}

export async function fetchMetadata() {
  try {
    const res = await apiFetch('/metadata');
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function apiToggleFavorite(fileId, isFavorite) {
  try {
    await apiFetch('/favorites/toggle', {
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
    await apiFetch('/tags', {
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
    await apiFetch('/tags', {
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
    const res = await apiFetch('/albums', {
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
    await apiFetch(`/albums/${albumId}/files`, {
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
    await apiFetch(`/albums/${albumId}/files`, {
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
    const res = await apiFetch('/duplicates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: payload }),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
