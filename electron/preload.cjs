const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getAuthToken: () => ipcRenderer.invoke('auth:getToken'),
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  readFiles: (folderPath, existingMap) =>
    ipcRenderer.invoke('fs:readFiles', { folderPath, existingMap }),
  scanPc: (existingMap) => ipcRenderer.invoke('fs:scanPc', { existingMap }),
  cancelScan: () => ipcRenderer.invoke('fs:cancelScan'),
  watchFolders: (rootPaths) => ipcRenderer.invoke('fs:watchFolders', rootPaths),
  onScanProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('fs:scanProgress', listener);
    return () => ipcRenderer.removeListener('fs:scanProgress', listener);
  },
  onWatcherEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('fs:watcherEvent', listener);
    return () => ipcRenderer.removeListener('fs:watcherEvent', listener);
  },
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
  openFile: (filePath) => ipcRenderer.invoke('shell:openFile', filePath),
});
