/**
 * fileService.js — Abstraction layer for all file I/O.
 *
 * Phase 1-3: Uses the browser File System Access API (Chrome/Edge)
 *            with <input webkitdirectory> fallback (Brave/Firefox/Safari).
 * Phase 4+:  Uses Electron's Node.js fs/shell APIs via window.electronAPI.
 *
 * Every component imports from here — never touches the FS API directly.
 */

import { ALL_SUPPORTED_EXTENSIONS, getFileType } from '../utils/constants.js';

/** @type {FileSystemDirectoryHandle | null} */
let rootDirHandle = null;
let rootFolderName = null;

/**
 * Check whether running inside Electron.
 */
export function isElectron() {
  return Boolean(window.electronAPI?.isElectron);
}

/**
 * Check whether the modern File System Access API is available.
 */
export function isNativePickerSupported() {
  return typeof window.showDirectoryPicker === 'function';
}

/**
 * Open a folder using the native File System Access API (Chrome/Edge).
 */
async function openFolderNative() {
  rootDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  return rootDirHandle;
}

/**
 * Recursively scan a directory handle for supported media files.
 */
async function* scanDirectory(dirHandle, path = '') {
  for await (const [name, handle] of dirHandle.entries()) {
    const entryPath = path ? `${path}/${name}` : name;

    if (handle.kind === 'directory') {
      yield* scanDirectory(handle, entryPath);
    } else {
      const ext = '.' + name.split('.').pop().toLowerCase();
      if (!ALL_SUPPORTED_EXTENSIONS.includes(ext)) continue;

      const file = await handle.getFile();
      const type = getFileType(name);

      yield {
        id: `${entryPath}-${file.lastModified}`,
        file,
        handle,
        name,
        path: entryPath,
        folder: path || '(root)',
        type,
        ext,
        size: file.size,
        lastModified: file.lastModified,
      };
    }
  }
}

/**
 * Open a folder using the <input webkitdirectory> fallback.
 * Works in ALL browsers (Brave, Firefox, Safari, Chrome, Edge).
 * Returns a promise that resolves with an array of File objects.
 */
function openFolderFallback() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.multiple = true;

    input.addEventListener('change', () => {
      if (input.files && input.files.length > 0) {
        resolve(input.files);
      } else {
        resolve(null);
      }
    });

    input.addEventListener('cancel', () => resolve(null));

    input.click();
  });
}

/**
 * Prompt the user to pick a folder.
 * Tries native API first, falls back to <input webkitdirectory>.
 *
 * @returns {{ mode: 'native' | 'fallback', handle?: FileSystemDirectoryHandle, files?: FileList, folderName: string } | null}
 */
export async function openFolder() {
  if (isElectron()) {
    const res = await window.electronAPI.openFolder();
    if (res) rootFolderName = res.folderName;
    return res;
  }

  if (isNativePickerSupported()) {
    try {
      const handle = await openFolderNative();
      rootFolderName = handle.name;
      return { mode: 'native', handle, folderName: handle.name };
    } catch (err) {
      if (err.name === 'AbortError') return null;
      // If native fails for other reasons, try fallback
      console.warn('Native picker failed, trying fallback:', err.message);
    }
  }

  // Fallback: <input webkitdirectory>
  const files = await openFolderFallback();
  if (!files || files.length === 0) return null;

  // Extract folder name from the first file's path
  const firstPath = files[0].webkitRelativePath || '';
  const folderName = firstPath.split('/')[0] || 'Selected Folder';
  rootFolderName = folderName;

  return { mode: 'fallback', files, folderName };
}

/**
 * Read all supported files from the opened folder.
 *
 * @param {object}   source      — the result from openFolder()
 * @param {function} onProgress  — called with (count) after each file found
 * @returns {Promise<Array>}
 */
export async function readFiles(source, onProgress, existingMap = {}) {
  if (isElectron() && source.mode === 'electron') {
    const data = await window.electronAPI.readFiles(source.folderPath, existingMap);
    onProgress?.(data.files.length);
    return data;
  }

  const result = [];
  const folderSet = new Set();

  if (source.mode === 'native') {
    // Use async generator with directory handle
    for await (const entry of scanDirectory(source.handle)) {
      result.push(entry);
      if (entry.folder && entry.folder !== '(root)') {
        folderSet.add(entry.folder);
      }
      onProgress?.(result.length);
    }
  } else {
    // Fallback: process FileList from <input>
    const fileList = source.files;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const relativePath = file.webkitRelativePath || file.name;
      const name = file.name;
      const ext = '.' + name.split('.').pop().toLowerCase();

      if (!ALL_SUPPORTED_EXTENSIONS.includes(ext)) continue;

      const type = getFileType(name);
      const pathParts = relativePath.split('/');
      const folder = pathParts.length > 1
        ? pathParts.slice(0, -1).join('/')
        : '(root)';

      if (folder !== '(root)') {
        folderSet.add(folder);
      }

      result.push({
        id: `${relativePath}-${file.lastModified}`,
        file,
        handle: null,
        name,
        path: relativePath,
        folder,
        type,
        ext,
        size: file.size,
        lastModified: file.lastModified,
      });

      onProgress?.(result.length);
    }
  }

  const folders = Array.from(folderSet).map((rel) => ({
    name: rel.split(/[/\\]/).pop(),
    path: rel,
    relativePath: rel,
  }));

  return { files: result, folders, rootPath: source.folderName };
}

/**
 * Create a preview URL for a File object or return an existing media:// URL.
 * Caller is responsible for revoking blob URLs when done.
 */
export function createPreviewURL(fileOrUrl) {
  if (typeof fileOrUrl === 'string') return fileOrUrl;
  return URL.createObjectURL(fileOrUrl);
}

/**
 * Revoke a previously created Object URL (no-op for media:// URLs).
 */
export function revokePreviewURL(url) {
  if (typeof url === 'string' && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

/**
 * Delete a file (Electron: moves to Recycle Bin; Browser: permanent remove via FSAPI).
 */
export async function deleteFile(entry) {
  if (isElectron()) {
    return window.electronAPI.deleteFile(entry.path);
  }

  if (!rootDirHandle) {
    throw new Error('Delete is only supported in Chrome/Edge or Electron.');
  }

  const parentParts = entry.path.split('/');
  parentParts.pop();

  let parentHandle = rootDirHandle;
  for (const part of parentParts) {
    if (part) {
      parentHandle = await parentHandle.getDirectoryHandle(part);
    }
  }

  await parentHandle.removeEntry(entry.name);
}

/**
 * Copy a single file to a destination directory handle.
 */
async function writeEntryToDir(entry, destDirHandle) {
  const newFileHandle = await destDirHandle.getFileHandle(entry.name, { create: true });
  const writable = await newFileHandle.createWritable();
  await writable.write(await entry.file.arrayBuffer());
  await writable.close();
}

/**
 * Copy a file (or array of files) to a user-chosen destination folder.
 * Phase 4 (Electron) will swap this for fs.copyFile + dialog.showOpenDialog.
 *
 * @param {object|Array<object>} entries
 * @returns {Promise<{ count: number, destFolder: string } | null>}
 */
export async function copyFile(entries, destDir = null) {
  const list = Array.isArray(entries) ? entries : [entries];
  if (list.length === 0) return null;

  if (isElectron()) {
    if (destDir) {
      return window.electronAPI.pasteToPath(
        list.map((e) => e.path),
        destDir,
      );
    }
    return window.electronAPI.copyFiles(list.map((e) => e.path));
  }

  if (!isNativePickerSupported()) {
    throw new Error(
      'Copy/Paste to another folder requires Google Chrome, Microsoft Edge, or Electron (Phase 4).'
    );
  }

  try {
    const destDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    for (const entry of list) {
      await writeEntryToDir(entry, destDirHandle);
    }
    return { count: list.length, destFolder: destDirHandle.name };
  } catch (err) {
    if (err.name === 'AbortError') return null;
    throw err;
  }
}

/**
 * Check whether moving files to destDir has filename conflicts.
 */
export async function checkMoveConflicts(entries, destDir) {
  const list = Array.isArray(entries) ? entries : [entries];
  if (!isElectron()) {
    throw new Error('Move is only supported in the Electron desktop app.');
  }
  return window.electronAPI.checkMoveConflicts(
    list.map((e) => e.path),
    destDir,
  );
}

/**
 * Move files to destDir with conflictMode: 'replace' | 'skip' | 'keepBoth'.
 */
export async function moveFiles(entries, destDir, conflictMode = 'keepBoth') {
  const list = Array.isArray(entries) ? entries : [entries];
  if (!isElectron()) {
    throw new Error('Move is only supported in the Electron desktop app.');
  }
  return window.electronAPI.moveFiles(
    list.map((e) => e.path),
    destDir,
    conflictMode,
  );
}

export function subscribeOperationProgress(callback) {
  if (!isElectron() || !window.electronAPI?.onOperationProgress) {
    return () => {};
  }
  return window.electronAPI.onOperationProgress(callback);
}

export async function scanWholePc(existingMap = {}) {
  if (!isElectron() || !window.electronAPI?.scanPc) {
    throw new Error('Scan My PC is only supported in the Electron desktop app.');
  }
  return window.electronAPI.scanPc(existingMap);
}

export async function cancelActiveScan() {
  if (!isElectron() || !window.electronAPI?.cancelScan) return false;
  return window.electronAPI.cancelScan();
}

export async function watchFolders(rootPaths) {
  if (!isElectron() || !window.electronAPI?.watchFolders) return false;
  return window.electronAPI.watchFolders(rootPaths);
}

export function subscribeScanProgress(callback) {
  if (!isElectron() || !window.electronAPI?.onScanProgress) {
    return () => {};
  }
  return window.electronAPI.onScanProgress(callback);
}

export function subscribeWatcherEvents(callback) {
  if (!isElectron() || !window.electronAPI?.onWatcherEvent) {
    return () => {};
  }
  return window.electronAPI.onWatcherEvent(callback);
}

/**
 * Reveal a file in its parent folder.
 * Phase 1-3 (Browser): Browsers cannot open Windows Explorer, so we copy the path
 * and return a message. Phase 4 (Electron) will swap this for shell.showItemInFolder().
 */
export async function showInFolder(entry) {
  if (isElectron()) {
    return window.electronAPI.showInFolder(entry.path);
  }

  const rootName = getRootDirName();
  const fullDisplayPath = rootName ? `${rootName}/${entry.path}` : entry.path;

  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fullDisplayPath);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return {
    supported: false,
    path: fullDisplayPath,
    message: `Path copied: "${fullDisplayPath}" (Opening Windows Explorer directly will be enabled in Phase 4 Electron).`,
  };
}

/**
 * Open a file (PDF, PPTX, DOCX, XLSX, etc.) in its default Windows program.
 */
export async function openWithDefaultApp(entry) {
  if (!isElectron() || !window.electronAPI?.openFile) {
    throw new Error('Opening files in default Windows program requires the Electron desktop app.');
  }
  return window.electronAPI.openFile(entry.path);
}

/**
 * Get the root directory handle (for display purposes).
 */
export function getRootDirName() {
  return rootFolderName ?? rootDirHandle?.name ?? null;
}
