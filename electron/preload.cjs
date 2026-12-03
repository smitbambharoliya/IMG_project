const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  readFiles: (folderPath) => ipcRenderer.invoke('fs:readFiles', folderPath),
  deleteFile: (filePath) => ipcRenderer.invoke('fs:deleteFile', filePath),
  copyFiles: (filePaths) => ipcRenderer.invoke('fs:copyFiles', filePaths),
  pasteToPath: (filePaths, destDir) => ipcRenderer.invoke('fs:pasteToPath', { filePaths, destDir }),
  showInFolder: (filePath) => ipcRenderer.invoke('shell:showInFolder', filePath),
});
