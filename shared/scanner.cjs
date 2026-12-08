const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { getFileCategory } = require('./fileTypes.cjs');

const MIN_IMAGE_BYTES = 10 * 1024; // 10 KB

const SKIP_DIRS = new Set([
  '$recycle.bin',
  'system volume information',
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'appdata',
  'recovery',
  'node_modules',
  '.git',
  '.vscode',
  'windows.old',
]);

function shouldSkipDirectory(dirName) {
  if (!dirName) return true;
  const lower = dirName.toLowerCase();
  return SKIP_DIRS.has(lower) || lower.startsWith('$');
}

function getAvailableWindowsDrives() {
  const drives = [];
  for (let code = 65; code <= 90; code++) {
    const drive = `${String.fromCharCode(code)}:\\`;
    try {
      fs.accessSync(drive, fs.constants.R_OK);
      drives.push(drive);
    } catch {
      // Drive not present or unreadable
    }
  }
  return drives;
}

async function scanSingleRoot(
  rootDir,
  {
    minImageBytes = MIN_IMAGE_BYTES,
    existingMap = {},
    onProgress,
    shouldCancel,
  } = {},
) {
  const files = [];
  const folders = [];
  let changedCount = 0;
  let lastReportAt = 0;

  async function walk(currentDir) {
    if (shouldCancel?.()) return;

    const now = Date.now();
    if (onProgress && now - lastReportAt >= 120) {
      lastReportAt = now;
      onProgress({ filesFound: files.length, currentFolder: currentDir });
    }

    let entries;
    try {
      entries = await fsp.readdir(currentDir, { withFileTypes: true });
    } catch {
      // Ignore EPERM / EACCES / unreadable folders
      return;
    }

    for (const entry of entries) {
      if (shouldCancel?.()) return;

      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        if (shouldSkipDirectory(entry.name)) continue;
        const relFolder = path.relative(rootDir, fullPath);
        folders.push({
          name: entry.name,
          path: fullPath,
          relativePath: relFolder,
        });
        await walk(fullPath);
        continue;
      }

      if (!entry.isFile()) continue;

      const ext = path.extname(entry.name).toLowerCase();
      const category = getFileCategory(ext);
      if (!category) continue;

      try {
        const stats = await fsp.stat(fullPath);
        if (category === 'image' && stats.size < minImageBytes) {
          continue;
        }

        const prevMtime = existingMap[fullPath];
        const isChanged = prevMtime === undefined || Math.floor(prevMtime) !== Math.floor(stats.mtimeMs);
        if (isChanged) changedCount++;

        const relativePath = path.relative(rootDir, fullPath);
        const relDir = path.dirname(relativePath);

        files.push({
          id: `${fullPath}-${stats.mtimeMs}`,
          file: null,
          handle: null,
          name: entry.name,
          path: fullPath,
          relativePath,
          folder: relDir === '.' ? '(root)' : relDir,
          type: category,
          ext,
          size: stats.size,
          lastModified: stats.mtimeMs,
          mediaUrl: `media://local/?path=${encodeURIComponent(fullPath)}`,
          isChanged,
        });
      } catch {
        // Skip unreadable/locked files
      }
    }
  }

  await walk(rootDir);
  onProgress?.({ filesFound: files.length, currentFolder: rootDir });

  return {
    rootPath: rootDir,
    folderName: path.basename(rootDir) || rootDir,
    files,
    folders,
    changedCount,
  };
}

module.exports = {
  MIN_IMAGE_BYTES,
  SKIP_DIRS,
  shouldSkipDirectory,
  getAvailableWindowsDrives,
  scanSingleRoot,
};
