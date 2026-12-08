const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getAuthToken: () => ipcRenderer.invoke('auth:getToken'),
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  readFiles: (folderPath) => ipcRenderer.invoke('fs:readFiles', folderPath),
  deleteFile: (filePath) => ipcRenderer.invoke('fs:deleteFile', filePath),
  copyFiles: (filePaths) => ipcRenderer.invoke('fs:copyFiles', filePaths),
  pasteToPath: (filePaths, destDir) => ipcRenderer.invoke('fs:pasteToPath', { filePaths, destDir }),
  checkMoveConflicts: (filePaths, destDir) =>
    ipcRenderer.invoke('fs:checkMoveConflicts', { filePaths, destDir }),
  moveFiles: (filePaths, destDir, conflictMode) =>
    ipcRenderer.invoke('fs:moveFiles', { filePaths, destDir, conflictMode }),
  onOperationProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('fs:operationProgress', listener);
    return () => ipcRenderer.removeListener('fs:operationProgress', listener);
  },
  showInFolder: (filePath) => ipcRenderer.invoke('shell:showInFolder', filePath),
});
