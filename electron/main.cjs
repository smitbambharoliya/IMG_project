const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net, session } = require('electron');
const path = require('path');
const fsSync = require('fs');
const fs = require('fs/promises');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const chokidar = require('chokidar');
const { pathToFileURL } = require('url');
const { validateReadPath, validateWritePath } = require('../shared/pathValidator.cjs');
const { getFileCategory } = require('../shared/fileTypes.cjs');
const { MIN_IMAGE_BYTES, scanSingleRoot, shouldSkipDirectory } = require('../shared/scanner.cjs');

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
]);

// Generate random 256-bit auth token at Electron startup
const AUTH_TOKEN = crypto.randomBytes(32).toString('hex');
let backendHandle = null;
let activeScanWorker = null;
let activeWatcher = null;

// Must be called before app.whenReady() so <video> streaming & range requests work
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

function persistRuntimeToken() {
  const userDataDir = app.getPath('userData');
  fsSync.mkdirSync(userDataDir, { recursive: true });
  const tokenPath = path.join(userDataDir, '.api-token');
  fsSync.writeFileSync(tokenPath, AUTH_TOKEN, { encoding: 'utf8', mode: 0o600 });
}

function buildContentSecurityPolicy() {
  const scriptSrc = app.isPackaged ? "script-src 'self'" : "script-src 'self' 'unsafe-inline'";
  return [
    "default-src 'self'",
    scriptSrc,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' media: http://127.0.0.1:4000 blob: data:",
    "media-src 'self' media: blob:",
    "connect-src 'self' media: http://127.0.0.1:4000 ws://localhost:3000 http://localhost:3000",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: '#0f0f0f',
    icon: fsSync.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Prevent navigation to external websites or opening arbitrary popups
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedDev = targetUrl.startsWith('http://localhost:3000');
    const allowedProd = targetUrl.startsWith('file://');
    if (!allowedDev && !allowedProd) {
      event.preventDefault();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
  if (!app.isPackaged) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

async function setupFolderWatcher(rootPaths, webContents) {
  if (activeWatcher) {
    await activeWatcher.close();
    activeWatcher = null;
  }

  const validRoots = (rootPaths || []).filter((p) => typeof p === 'string' && fsSync.existsSync(p));
  if (validRoots.length === 0) return;

  const hasDriveRoot = validRoots.some((p) => path.parse(p).root.toLowerCase() === p.toLowerCase());

  activeWatcher = chokidar.watch(validRoots, {
    ignoreInitial: true,
    ignorePermissionErrors: true,
    depth: hasDriveRoot ? 3 : 6,
    awaitWriteFinish: { stabilityThreshold: 350, pollInterval: 100 },
    ignored: (targetPath) => {
      const segments = targetPath.split(/[/\\]+/).filter(Boolean);
      for (let i = 1; i < segments.length; i++) {
        if (shouldSkipDirectory(segments[i])) return true;
      }
      return false;
    },
  });

  activeWatcher.on('add', async (filePath) => {
    try {
      const ext = path.extname(filePath).toLowerCase();
      const category = getFileCategory(ext);
      if (!category) return;
      const stats = await fs.stat(filePath);
      if (category === 'image' && stats.size < MIN_IMAGE_BYTES) return;
      if (webContents.isDestroyed()) return;

      webContents.send('fs:watcherEvent', {
        event: 'add',
        file: {
          id: `${filePath}-${stats.mtimeMs}`,
          file: null,
          handle: null,
          name: path.basename(filePath),
          path: filePath,
          relativePath: path.basename(filePath),
          folder: path.dirname(filePath),
          type: category,
          ext,
          size: stats.size,
          lastModified: stats.mtimeMs,
          mediaUrl: `media://local/?path=${encodeURIComponent(filePath)}`,
        },
      });
    } catch {
      // Ignore transient/unreadable files
    }
  });

  activeWatcher.on('unlink', (filePath) => {
    if (!webContents.isDestroyed()) {
      webContents.send('fs:watcherEvent', { event: 'unlink', path: filePath });
    }
  });
}

async function copyFilesToDirectory(filePaths, destDir) {
  const safeDestDir = validateWritePath(destDir, { mustExist: true });
  const newFiles = [];

  for (const rawSrcPath of filePaths) {
    const safeSrcPath = validateReadPath(rawSrcPath, { allowDriveRoot: false });
    const ext = path.extname(safeSrcPath);
    const base = path.basename(safeSrcPath, ext);
    let destPath = path.join(safeDestDir, path.basename(safeSrcPath));
    let counter = 1;

    while (true) {
      try {
        await fs.access(destPath);
        const suffix = counter === 1 ? ' - Copy' : ` - Copy (${counter})`;
        destPath = path.join(safeDestDir, `${base}${suffix}${ext}`);
        counter++;
      } catch {
        break;
      }
    }

    validateWritePath(destPath, { mustExist: false });
    await fs.copyFile(safeSrcPath, destPath);
    const stats = await fs.stat(destPath);
    const lowerExt = ext.toLowerCase();

    newFiles.push({
      id: `${destPath}-${stats.mtimeMs}`,
      file: null,
      handle: null,
      name: path.basename(destPath),
      path: destPath,
      relativePath: path.basename(destPath),
      folder: path.basename(safeDestDir) || safeDestDir,
      type: getFileCategory(lowerExt) || 'other',
      ext: lowerExt,
      size: stats.size,
      lastModified: stats.mtimeMs,
      mediaUrl: `media://local/?path=${encodeURIComponent(destPath)}`,
    });
  }

  return {
    count: filePaths.length,
    destFolder: path.basename(safeDestDir) || safeDestDir,
    destDir: safeDestDir,
    newFiles,
  };
}

function buildFileEntry(destPath, destDir) {
  return fs.stat(destPath).then((stats) => {
    const ext = path.extname(destPath);
    const lowerExt = ext.toLowerCase();
    return {
      id: `${destPath}-${stats.mtimeMs}`,
      file: null,
      handle: null,
      name: path.basename(destPath),
      path: destPath,
      relativePath: path.basename(destPath),
      folder: path.basename(destDir) || destDir,
      type: getFileCategory(lowerExt) || 'other',
      ext: lowerExt,
      size: stats.size,
      lastModified: stats.mtimeMs,
      mediaUrl: `media://local/?path=${encodeURIComponent(destPath)}`,
    };
  });
}

async function getUniqueDestPath(destDir, fileName) {
  const ext = path.extname(fileName);
  const base = path.basename(fileName, ext);
  let candidate = path.join(destDir, fileName);
  let counter = 1;
  while (true) {
    try {
      await fs.access(candidate);
      const suffix = counter === 1 ? ' (2)' : ` (${counter + 1})`;
      candidate = path.join(destDir, `${base}${suffix}${ext}`);
      counter++;
    } catch {
      return candidate;
    }
  }
}

async function moveSingleFileCrossDevice(srcPath, destPath) {
  try {
    await fs.rename(srcPath, destPath);
  } catch (err) {
    if (err.code === 'EXDEV') {
      await fs.copyFile(srcPath, destPath);
      await fs.unlink(srcPath);
    } else {
      throw err;
    }
  }
}

async function checkMoveConflicts(filePaths, destDir) {
  const safeDestDir = validateWritePath(destDir, { mustExist: true });
  const conflicts = [];

  for (const rawSrcPath of filePaths) {
    const safeSrcPath = validateWritePath(rawSrcPath, { mustExist: true });
    const fileName = path.basename(safeSrcPath);
    const targetPath = path.join(safeDestDir, fileName);
    if (safeSrcPath.toLowerCase() === targetPath.toLowerCase()) {
      conflicts.push({ srcPath: safeSrcPath, fileName, samePath: true });
      continue;
    }
    try {
      await fs.access(targetPath);
      conflicts.push({ srcPath: safeSrcPath, fileName, samePath: false });
    } catch {
      // No conflict
    }
  }
  return { destDir: safeDestDir, conflicts };
}

async function moveFilesToDirectory(filePaths, destDir, conflictMode = 'keepBoth', onProgress) {
  const safeDestDir = validateWritePath(destDir, { mustExist: true });
  const moved = [];
  const skipped = [];
  const errors = [];

  for (let i = 0; i < filePaths.length; i++) {
    const rawSrcPath = filePaths[i];
    const fileName = path.basename(rawSrcPath || '');
    onProgress?.({ operation: 'move', current: i + 1, total: filePaths.length, fileName });

    try {
      const safeSrcPath = validateWritePath(rawSrcPath, { mustExist: true });
      let destPath = path.join(safeDestDir, path.basename(safeSrcPath));
      const isSamePath = safeSrcPath.toLowerCase() === destPath.toLowerCase();

      let exists = false;
      if (!isSamePath) {
        try {
          await fs.access(destPath);
          exists = true;
        } catch {
          exists = false;
        }
      }

      if (isSamePath) {
        if (conflictMode === 'keepBoth') {
          destPath = await getUniqueDestPath(safeDestDir, path.basename(safeSrcPath));
        } else {
          skipped.push({ path: safeSrcPath, reason: 'Already in destination folder' });
          continue;
        }
      } else if (exists) {
        if (conflictMode === 'skip') {
          skipped.push({ path: safeSrcPath, reason: 'File already exists' });
          continue;
        } else if (conflictMode === 'keepBoth') {
          destPath = await getUniqueDestPath(safeDestDir, path.basename(safeSrcPath));
        } else if (conflictMode === 'replace') {
          validateWritePath(destPath, { mustExist: true });
          await fs.unlink(destPath);
        }
      }

      validateWritePath(destPath, { mustExist: false });
      await moveSingleFileCrossDevice(safeSrcPath, destPath);
      const entry = await buildFileEntry(destPath, safeDestDir);
      moved.push({ oldPath: safeSrcPath, newFile: entry });
    } catch (err) {
      errors.push({ path: rawSrcPath, error: err.message });
    }
  }

  return {
    moved,
    skipped,
    errors,
    destFolder: path.basename(safeDestDir) || safeDestDir,
    destDir: safeDestDir,
  };
}

app.whenReady().then(async () => {
  persistRuntimeToken();

  // Start embedded Express API server inside Electron (no system Node required)
  try {
    const serverModuleUrl = pathToFileURL(
      path.join(__dirname, '..', 'server', 'index.js'),
    ).href;
    const { startServer } = await import(serverModuleUrl);
    backendHandle = await startServer({
      port: 4000,
      authToken: AUTH_TOKEN,
      dataDir: app.getPath('userData'),
    });
  } catch (err) {
    console.error('Failed to start embedded Express server:', err);
  }

  // Enforce Content-Security-Policy on all renderer responses
  const cspHeader = buildContentSecurityPolicy();
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = {
      ...details.responseHeaders,
      'Content-Security-Policy': [cspHeader],
    };
    callback({ responseHeaders });
  });

  // Serve local media files safely via custom media:// protocol
  protocol.handle('media', (request) => {
    try {
      const url = new URL(request.url);
      const rawPath = url.searchParams.get('path');
      const safePath = validateReadPath(rawPath, { allowDriveRoot: false });
      return net.fetch(pathToFileURL(safePath).toString());
    } catch (err) {
      return new Response(err.message || 'Forbidden', { status: 403 });
    }
  });

  ipcMain.handle('auth:getToken', () => AUTH_TOKEN);

  ipcMain.handle('dialog:openFolder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select Media Folder',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const safeFolderPath = validateReadPath(result.filePaths[0], { allowDriveRoot: true });
    return {
      mode: 'electron',
      folderPath: safeFolderPath,
      folderName: path.basename(safeFolderPath) || safeFolderPath,
    };
  });

  ipcMain.handle('fs:readFiles', async (event, payload) => {
    const folderPath = typeof payload === 'string' ? payload : payload?.folderPath;
    const existingMap = typeof payload === 'object' ? payload?.existingMap || {} : {};
    const safeFolderPath = validateReadPath(folderPath, { allowDriveRoot: true });
    return scanSingleRoot(safeFolderPath, {
      existingMap,
      onProgress: (progress) => event.sender.send('fs:scanProgress', progress),
    });
  });

  ipcMain.handle('fs:scanPc', async (event, { existingMap = {} } = {}) => {
    if (activeScanWorker) {
      await activeScanWorker.terminate();
      activeScanWorker = null;
    }

    return new Promise((resolve, reject) => {
      const worker = new Worker(path.join(__dirname, 'scanWorker.cjs'), {
        workerData: { existingMap, minImageBytes: MIN_IMAGE_BYTES },
      });
      activeScanWorker = worker;

      worker.on('message', (msg) => {
        if (msg.type === 'progress') {
          if (!event.sender.isDestroyed()) {
            event.sender.send('fs:scanProgress', {
              filesFound: msg.filesFound,
              currentFolder: msg.currentFolder,
            });
          }
        } else if (msg.type === 'done' || msg.type === 'cancelled') {
          activeScanWorker = null;
          resolve({ cancelled: msg.type === 'cancelled', results: msg.results || [] });
        } else if (msg.type === 'error') {
          activeScanWorker = null;
          reject(new Error(msg.error));
        }
      });

      worker.on('error', (err) => {
        activeScanWorker = null;
        reject(err);
      });
    });
  });

  ipcMain.handle('fs:cancelScan', async () => {
    if (activeScanWorker) {
      activeScanWorker.postMessage({ type: 'cancel' });
      return true;
    }
    return false;
  });

  ipcMain.handle('fs:watchFolders', async (event, rootPaths) => {
    await setupFolderWatcher(rootPaths, event.sender);
    return true;
  });

  ipcMain.handle('fs:deleteFile', async (_event, filePath) => {
    const safePath = validateWritePath(filePath, { mustExist: true });
    await shell.trashItem(safePath);
    return true;
  });

  ipcMain.handle('fs:copyFiles', async (_event, filePaths) => {
    if (!Array.isArray(filePaths) || filePaths.length === 0) return null;
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Select Destination Folder',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return copyFilesToDirectory(filePaths, result.filePaths[0]);
  });

  ipcMain.handle('fs:pasteToPath', async (_event, { filePaths, destDir }) => {
    if (!Array.isArray(filePaths) || filePaths.length === 0) return null;
    return copyFilesToDirectory(filePaths, destDir);
  });

  ipcMain.handle('fs:checkMoveConflicts', async (_event, { filePaths, destDir }) => {
    if (!Array.isArray(filePaths) || filePaths.length === 0) return { destDir, conflicts: [] };
    return checkMoveConflicts(filePaths, destDir);
  });

  ipcMain.handle('fs:moveFiles', async (event, { filePaths, destDir, conflictMode }) => {
    if (!Array.isArray(filePaths) || filePaths.length === 0) {
      return { moved: [], skipped: [], errors: [], destFolder: '', destDir };
    }
    return moveFilesToDirectory(filePaths, destDir, conflictMode, (progress) => {
      event.sender.send('fs:operationProgress', progress);
    });
  });

  ipcMain.handle('shell:showInFolder', async (_event, filePath) => {
    const safePath = validateReadPath(filePath, { allowDriveRoot: false });
    shell.showItemInFolder(safePath);
    return {
      supported: true,
      path: safePath,
      message: `Opened in Explorer: "${safePath}"`,
    };
  });

  ipcMain.handle('shell:openFile', async (_event, filePath) => {
    const safePath = validateReadPath(filePath, { allowDriveRoot: false });
    const errMsg = await shell.openPath(safePath);
    if (errMsg) {
      throw new Error(errMsg);
    }
    return true;
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', async () => {
  if (activeScanWorker) {
    await activeScanWorker.terminate();
  }
  if (activeWatcher) {
    await activeWatcher.close();
  }
  if (backendHandle?.close) {
    await backendHandle.close();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
