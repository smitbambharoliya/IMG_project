const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { pathToFileURL } = require('url');

const IMAGE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tiff', '.tif',
]);
const VIDEO_EXTENSIONS = new Set([
  '.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv', '.wmv', '.flv',
]);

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

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: '#0f0f0f',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
  if (!app.isPackaged) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

const SKIP_DIRS = new Set([
  '$recycle.bin',
  'system volume information',
  'windows',
  'programdata',
  'recovery',
  'node_modules',
  '.git',
]);

async function scanDirectoryRecursive(rootDir, currentDir, files, folders) {
  let entries;
  try {
    entries = await fs.readdir(currentDir, { withFileTypes: true });
  } catch {
    // Skip protected/unreadable directories (e.g. EPERM / EACCES)
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name.toLowerCase()) || entry.name.startsWith('$')) continue;
      const relFolder = path.relative(rootDir, fullPath);
      folders.push({
        name: entry.name,
        path: fullPath,
        relativePath: relFolder,
      });
      await scanDirectoryRecursive(rootDir, fullPath, files, folders);
      continue;
    }

    if (!entry.isFile()) continue;

    const ext = path.extname(entry.name).toLowerCase();
    const isImg = IMAGE_EXTENSIONS.has(ext);
    const isVid = VIDEO_EXTENSIONS.has(ext);
    if (!isImg && !isVid) continue;

    try {
      const stats = await fs.stat(fullPath);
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
        type: isImg ? 'image' : 'video',
        ext,
        size: stats.size,
        lastModified: stats.mtimeMs,
        mediaUrl: `media://local/?path=${encodeURIComponent(fullPath)}`,
      });
    } catch {
      // Skip files that cannot be stat'd
    }
  }
}

app.whenReady().then(() => {
  // Serve local media files safely via custom media:// protocol
  protocol.handle('media', (request) => {
    const url = new URL(request.url);
    const filePath = url.searchParams.get('path');
    if (!filePath) {
      return new Response('Missing file path', { status: 400 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });

  ipcMain.handle('dialog:openFolder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select Media Folder',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const folderPath = result.filePaths[0];
    return {
      mode: 'electron',
      folderPath,
      folderName: path.basename(folderPath),
    };
  });

  ipcMain.handle('fs:readFiles', async (_event, folderPath) => {
    const files = [];
    const folders = [];
    await scanDirectoryRecursive(folderPath, folderPath, files, folders);
    return { files, folders, rootPath: folderPath };
  });

  ipcMain.handle('fs:deleteFile', async (_event, filePath) => {
    await shell.trashItem(filePath);
    return true;
  });

  ipcMain.handle('fs:copyFiles', async (_event, filePaths) => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Select Destination Folder',
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const destDir = result.filePaths[0];
    const newFiles = [];
    for (const srcPath of filePaths) {
      const ext = path.extname(srcPath);
      const base = path.basename(srcPath, ext);
      let destPath = path.join(destDir, path.basename(srcPath));
      let counter = 1;
      while (true) {
        try {
          await fs.access(destPath);
          const suffix = counter === 1 ? ' - Copy' : ` - Copy (${counter})`;
          destPath = path.join(destDir, `${base}${suffix}${ext}`);
          counter++;
        } catch {
          break;
        }
      }
      await fs.copyFile(srcPath, destPath);
      const stats = await fs.stat(destPath);
      const lowerExt = ext.toLowerCase();
      newFiles.push({
        id: `${destPath}-${stats.mtimeMs}`,
        file: null,
        handle: null,
        name: path.basename(destPath),
        path: destPath,
        relativePath: path.basename(destPath),
        folder: path.basename(destDir) || destDir,
        type: IMAGE_EXTENSIONS.has(lowerExt) ? 'image' : 'video',
        ext: lowerExt,
        size: stats.size,
        lastModified: stats.mtimeMs,
        mediaUrl: `media://local/?path=${encodeURIComponent(destPath)}`,
      });
    }

    return {
      count: filePaths.length,
      destFolder: path.basename(destDir),
      destDir,
      newFiles,
    };
  });

  ipcMain.handle('fs:pasteToPath', async (_event, { filePaths, destDir }) => {
    const newFiles = [];
    for (const srcPath of filePaths) {
      const ext = path.extname(srcPath);
      const base = path.basename(srcPath, ext);
      let destPath = path.join(destDir, path.basename(srcPath));
      let counter = 1;
      while (true) {
        try {
          await fs.access(destPath);
          const suffix = counter === 1 ? ' - Copy' : ` - Copy (${counter})`;
          destPath = path.join(destDir, `${base}${suffix}${ext}`);
          counter++;
        } catch {
          break;
        }
      }
      await fs.copyFile(srcPath, destPath);
      const stats = await fs.stat(destPath);
      const lowerExt = ext.toLowerCase();
      newFiles.push({
        id: `${destPath}-${stats.mtimeMs}`,
        file: null,
        handle: null,
        name: path.basename(destPath),
        path: destPath,
        relativePath: path.basename(destPath),
        folder: path.basename(destDir) || destDir,
        type: IMAGE_EXTENSIONS.has(lowerExt) ? 'image' : 'video',
        ext: lowerExt,
        size: stats.size,
        lastModified: stats.mtimeMs,
        mediaUrl: `media://local/?path=${encodeURIComponent(destPath)}`,
      });
    }

    return {
      count: filePaths.length,
      destFolder: path.basename(destDir) || destDir,
      destDir,
      newFiles,
    };
  });

  ipcMain.handle('shell:showInFolder', async (_event, filePath) => {
    shell.showItemInFolder(filePath);
    return {
      supported: true,
      path: filePath,
      message: `Opened in Explorer: "${filePath}"`,
    };
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
