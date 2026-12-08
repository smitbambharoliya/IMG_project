import { createContext, useContext, useReducer, useCallback, useMemo, useEffect } from 'react';
import {
  openFolder,
  readFiles,
  deleteFile,
  copyFile,
  showInFolder,
  openWithDefaultApp,
  checkMoveConflicts,
  moveFiles,
  subscribeOperationProgress,
  scanWholePc,
  cancelActiveScan,
  watchFolders,
  subscribeScanProgress,
  subscribeWatcherEvents,
} from '../services/fileService.js';
import {
  checkBackendHealth,
  syncFilesToBackend,
  deleteFileFromBackend,
  fetchMetadata,
  apiToggleFavorite,
  apiAddTag,
  apiRemoveTag,
  apiCreateAlbum,
  apiAddFilesToAlbum,
  apiFindDuplicates,
} from '../services/apiService.js';
import { findDuplicatesInBrowser } from '../utils/hash.js';
import { SORT_KEYS } from '../utils/constants.js';

const GalleryContext = createContext(null);

const initialState = {
  roots: [],
  files: [],
  folders: [],
  rootPath: null,
  folderName: null,
  isLoading: false,
  scanCount: 0,
  scanFolder: '',
  error: null,
  statusMessage: null,
  backendStatus: null,
  selectedIds: new Set(),
  lastSelectedId: null,
  selectionMode: false,
  clipboardFiles: [],
  clipboardMode: 'copy',
  pendingMove: null,
  operationProgress: null,
  favorites: new Set(),
  fileTags: {},
  albums: [],
  searchQuery: '',
  typeFilter: 'all',
  sizeFilter: 'all',
  dateFilter: 'all',
  folderFilter: 'all',
  tagFilter: 'all',
  albumFilter: 'all',
  favoritesOnly: false,
  sortBy: SORT_KEYS.NAME_ASC,
  filterNow: Date.now(),
};

function reducer(state, action) {
  switch (action.type) {
    case 'SCAN_START':
      if (action.append) {
        return {
          ...state,
          isLoading: true,
          scanCount: 0,
          error: null,
          statusMessage: null,
        };
      }
      return {
        ...state,
        isLoading: true,
        scanCount: 0,
        error: null,
        statusMessage: null,
        roots: [],
        files: [],
        folders: [],
        rootPath: null,
        selectedIds: new Set(),
        folderFilter: 'all',
      };
    case 'SCAN_PROGRESS':
      return {
        ...state,
        scanCount: action.count ?? state.scanCount,
        scanFolder: action.currentFolder ?? state.scanFolder,
      };
    case 'SCAN_COMPLETE': {
      const rootEntry = {
        id: action.rootId,
        rootPath: action.rootPath || null,
        folderName: action.folderName,
      };
      if (action.append) {
        const nextRoots = state.roots.some((r) => r.id === action.rootId)
          ? state.roots
          : [...state.roots, rootEntry];
        const nextFiles = [
          ...state.files.filter((f) => f.rootId !== action.rootId),
          ...action.files,
        ];
        const nextFolders = [
          ...state.folders.filter((f) => f.rootId !== action.rootId),
          ...(action.folders || []),
        ];
        return {
          ...state,
          isLoading: false,
          roots: nextRoots,
          files: nextFiles,
          folders: nextFolders,
          rootPath: state.rootPath || action.rootPath || null,
          folderName: nextRoots.map((r) => r.folderName).join(', '),
        };
      }
      return {
        ...state,
        isLoading: false,
        roots: [rootEntry],
        files: action.files,
        folders: action.folders || [],
        rootPath: action.rootPath || null,
        folderName: action.folderName,
      };
    }
    case 'REMOVE_ROOT': {
      const nextRoots = state.roots.filter((r) => r.id !== action.rootId);
      const nextFiles = state.files.filter((f) => f.rootId !== action.rootId);
      const nextFolders = state.folders.filter((f) => f.rootId !== action.rootId);
      const isActiveRoot = state.folderFilter.startsWith(`${action.rootId}::`);
      return {
        ...state,
        roots: nextRoots,
        files: nextFiles,
        folders: nextFolders,
        rootPath: nextRoots[0]?.rootPath || null,
        folderName: nextRoots.length > 0 ? nextRoots.map((r) => r.folderName).join(', ') : null,
        folderFilter: isActiveRoot ? 'all' : state.folderFilter,
      };
    }
    case 'SCAN_ERROR':
      return { ...state, isLoading: false, error: action.error };
    case 'SET_ERROR':
      return { ...state, error: action.error };
    case 'SET_STATUS':
      return { ...state, statusMessage: action.message };
    case 'SET_BACKEND_STATUS':
      return { ...state, backendStatus: action.status };
    case 'HYDRATE_METADATA':
      return {
        ...state,
        favorites: new Set(action.favorites || []),
        fileTags: action.fileTags || {},
        albums: action.albums || [],
      };
    case 'TOGGLE_FAVORITE': {
      const next = new Set(state.favorites);
      if (next.has(action.id)) next.delete(action.id);
      else next.add(action.id);
      return { ...state, favorites: next };
    }
    case 'ADD_TAG': {
      const nextTags = { ...state.fileTags };
      for (const id of action.fileIds) {
        const existing = nextTags[id] || [];
        if (!existing.includes(action.tag)) {
          nextTags[id] = [...existing, action.tag].sort();
        }
      }
      return { ...state, fileTags: nextTags };
    }
    case 'REMOVE_TAG': {
      const nextTags = { ...state.fileTags };
      nextTags[action.fileId] = (nextTags[action.fileId] || []).filter((t) => t !== action.tag);
      return { ...state, fileTags: nextTags };
    }
    case 'ADD_ALBUM': {
      const exists = state.albums.some((a) => a.id === action.album.id);
      if (exists) return state;
      return {
        ...state,
        albums: [...state.albums, { ...action.album, fileIds: [] }],
      };
    }
    case 'ADD_FILES_TO_ALBUM': {
      return {
        ...state,
        albums: state.albums.map((a) => {
          if (a.id !== action.albumId) return a;
          const merged = new Set([...a.fileIds, ...action.fileIds]);
          return { ...a, fileIds: Array.from(merged) };
        }),
      };
    }
    case 'ADD_FILES': {
      const existingIds = new Set(state.files.map((f) => f.id));
      const uniqueNew = (action.files || []).filter((f) => !existingIds.has(f.id));
      return {
        ...state,
        files: [...state.files, ...uniqueNew],
      };
    }
    case 'REMOVE_FILES_BY_PATH': {
      const removedPath = action.path;
      return {
        ...state,
        files: state.files.filter((f) => f.path !== removedPath),
      };
    }
    case 'REMOVE_FILES': {
      const removedSet = new Set(action.ids);
      const nextSelected = new Set(state.selectedIds);
      const nextFavs = new Set(state.favorites);
      action.ids.forEach((id) => {
        nextSelected.delete(id);
        nextFavs.delete(id);
      });
      return {
        ...state,
        files: state.files.filter((f) => !removedSet.has(f.id)),
        selectedIds: nextSelected,
        favorites: nextFavs,
      };
    }
    case 'TOGGLE_SELECT': {
      const next = new Set(state.selectedIds);
      next.has(action.id) ? next.delete(action.id) : next.add(action.id);
      return { ...state, selectedIds: next, lastSelectedId: action.id };
    }
    case 'SELECT_RANGE': {
      const next = new Set(state.selectedIds);
      (action.ids || []).forEach((id) => next.add(id));
      return { ...state, selectedIds: next, lastSelectedId: action.lastId ?? state.lastSelectedId };
    }
    case 'SELECT_ALL':
      return { ...state, selectedIds: new Set(action.ids) };
    case 'CLEAR_SELECTION':
      return { ...state, selectedIds: new Set(), lastSelectedId: null };
    case 'TOGGLE_SELECTION_MODE':
      return { ...state, selectionMode: !state.selectionMode };
    case 'SET_CLIPBOARD':
      return {
        ...state,
        clipboardFiles: action.files,
        clipboardMode: action.mode || 'copy',
      };
    case 'CLEAR_CLIPBOARD':
      return { ...state, clipboardFiles: [], clipboardMode: 'copy' };
    case 'SET_PENDING_MOVE':
      return { ...state, pendingMove: action.payload };
    case 'SET_OPERATION_PROGRESS':
      return { ...state, operationProgress: action.progress };
    case 'SET_SEARCH':
      return { ...state, searchQuery: action.value };
    case 'SET_TYPE_FILTER':
      return { ...state, typeFilter: action.value };
    case 'SET_SIZE_FILTER':
      return { ...state, sizeFilter: action.value };
    case 'SET_DATE_FILTER':
      return { ...state, dateFilter: action.value, filterNow: Date.now() };
    case 'SET_FOLDER_FILTER':
      return { ...state, folderFilter: action.value };
    case 'SET_TAG_FILTER':
      return { ...state, tagFilter: action.value };
    case 'SET_ALBUM_FILTER':
      return { ...state, albumFilter: action.value };
    case 'TOGGLE_FAVORITES_ONLY':
      return { ...state, favoritesOnly: !state.favoritesOnly };
    case 'SET_SORT':
      return { ...state, sortBy: action.value };
    case 'RESET_FILTERS':
      return {
        ...state,
        searchQuery: '',
        typeFilter: 'all',
        sizeFilter: 'all',
        dateFilter: 'all',
        folderFilter: 'all',
        tagFilter: 'all',
        albumFilter: 'all',
        favoritesOnly: false,
        sortBy: SORT_KEYS.NAME_ASC,
      };
    default:
      return state;
  }
}

export function GalleryProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    checkBackendHealth().then((status) => {
      dispatch({ type: 'SET_BACKEND_STATUS', status });
      if (status?.ok) {
        fetchMetadata().then((meta) => {
          if (meta) dispatch({ type: 'HYDRATE_METADATA', ...meta });
        });
      }
    });
    const unsubOp = subscribeOperationProgress((progress) => {
      dispatch({ type: 'SET_OPERATION_PROGRESS', progress });
    });
    const unsubScan = subscribeScanProgress(({ filesFound, currentFolder }) => {
      dispatch({ type: 'SCAN_PROGRESS', count: filesFound, currentFolder });
    });
    return () => {
      unsubOp();
      unsubScan();
    };
  }, []);

  useEffect(() => {
    const rootPaths = state.roots.map((r) => r.rootPath).filter(Boolean);
    watchFolders(rootPaths);
  }, [state.roots]);

  useEffect(() => {
    return subscribeWatcherEvents((payload) => {
      if (payload.event === 'add' && payload.file) {
        const nf = payload.file;
        const owningRoot = state.roots.find(
          (r) => r.rootPath && nf.path.toLowerCase().startsWith(r.rootPath.toLowerCase()),
        );
        const mapped = owningRoot
          ? {
              ...nf,
              rootId: owningRoot.id,
              rootName: owningRoot.folderName,
              relativePath: nf.path.slice(owningRoot.rootPath.length).replace(/^[/\\]+/, ''),
              folder: (() => {
                const parts = nf.path
                  .slice(owningRoot.rootPath.length)
                  .replace(/^[/\\]+/, '')
                  .split(/[/\\]/);
                parts.pop();
                return parts.length > 0 ? parts.join('/') : '(root)';
              })(),
              folderKey: (() => {
                const parts = nf.path
                  .slice(owningRoot.rootPath.length)
                  .replace(/^[/\\]+/, '')
                  .split(/[/\\]/);
                parts.pop();
                return `${owningRoot.id}::${parts.length > 0 ? parts.join('/') : '(root)'}`;
              })(),
            }
          : nf;
        dispatch({ type: 'ADD_FILES', files: [mapped] });
        syncFilesToBackend([mapped]);
      } else if (payload.event === 'unlink' && payload.path) {
        dispatch({ type: 'REMOVE_FILES_BY_PATH', path: payload.path });
        deleteFileFromBackend(payload.path);
      }
    });
  }, [state.roots]);

  const buildExistingMap = useCallback(() => {
    const map = {};
    for (const f of state.files) {
      if (f.path) map[f.path] = f.lastModified;
    }
    return map;
  }, [state.files]);

  const handleOpenFolder = useCallback(
    async (append = false) => {
      try {
        const source = await openFolder();
        if (!source) return;

        dispatch({ type: 'SCAN_START', append });

        const data = await readFiles(
          source,
          (count) => {
            dispatch({ type: 'SCAN_PROGRESS', count });
          },
          buildExistingMap(),
        );

        const rawFiles = Array.isArray(data) ? data : data.files;
        const rawFolders = Array.isArray(data) ? [] : data.folders;
        const rootPath = Array.isArray(data) ? null : data.rootPath;
        const rootId = rootPath || source.folderName;

        const files = rawFiles.map((f) => ({
          ...f,
          rootId,
          rootName: source.folderName,
          folderKey: `${rootId}::${f.folder || '(root)'}`,
        }));

        const folders = rawFolders.map((fl) => ({
          ...fl,
          rootId,
          folderKey: `${rootId}::${fl.relativePath}`,
        }));

        dispatch({
          type: 'SCAN_COMPLETE',
          append,
          rootId,
          files,
          folders,
          rootPath,
          folderName: source.folderName,
        });

        const changedFiles = files.filter((f) => f.isChanged !== false);
        syncFilesToBackend(changedFiles.length > 0 ? changedFiles : files).then((res) => {
          if (res?.ok) {
            checkBackendHealth().then((status) => {
              dispatch({ type: 'SET_BACKEND_STATUS', status });
            });
            fetchMetadata().then((meta) => {
              if (meta) dispatch({ type: 'HYDRATE_METADATA', ...meta });
            });
          }
        });
      } catch (err) {
        console.error('Open folder error:', err);
        dispatch({ type: 'SCAN_ERROR', error: err.message });
      }
    },
    [buildExistingMap],
  );

  const handleScanMyPc = useCallback(async () => {
    try {
      dispatch({ type: 'SCAN_START', append: false });
      const { cancelled, results } = await scanWholePc(buildExistingMap());

      let isFirst = true;
      const allChanged = [];
      for (const res of results) {
        const rootId = res.rootPath;
        const mappedFiles = res.files.map((f) => ({
          ...f,
          rootId,
          rootName: res.folderName,
          folderKey: `${rootId}::${f.folder || '(root)'}`,
        }));
        const mappedFolders = res.folders.map((fl) => ({
          ...fl,
          rootId,
          folderKey: `${rootId}::${fl.relativePath}`,
        }));
        dispatch({
          type: 'SCAN_COMPLETE',
          append: !isFirst,
          rootId,
          files: mappedFiles,
          folders: mappedFolders,
          rootPath: res.rootPath,
          folderName: res.folderName,
        });
        isFirst = false;
        allChanged.push(...mappedFiles.filter((f) => f.isChanged !== false));
      }

      if (results.length === 0) {
        dispatch({
          type: 'SCAN_ERROR',
          error: cancelled ? 'Scan cancelled.' : 'No media files found on PC.',
        });
      } else {
        dispatch({
          type: 'SET_STATUS',
          message: cancelled
            ? `⏹ Scan cancelled (${results.reduce((s, r) => s + r.files.length, 0)} files loaded so far).`
            : `💻 PC Scan complete — ${allChanged.length} new/updated file(s) indexed.`,
        });
        if (allChanged.length > 0) {
          syncFilesToBackend(allChanged).then((res) => {
            if (res?.ok) {
              checkBackendHealth().then((status) => {
                dispatch({ type: 'SET_BACKEND_STATUS', status });
              });
            }
          });
        }
      }
    } catch (err) {
      dispatch({ type: 'SCAN_ERROR', error: err.message });
    }
  }, [buildExistingMap]);

  const handleCancelScan = useCallback(async () => {
    await cancelActiveScan();
  }, []);

  const handleRemoveRoot = useCallback((rootId) => {
    dispatch({ type: 'REMOVE_ROOT', rootId });
  }, []);

  const handleDeleteFiles = useCallback(async (entries) => {
    if (!entries || entries.length === 0) return false;

    const deletedIds = [];
    try {
      dispatch({ type: 'SET_ERROR', error: null });
      for (const entry of entries) {
        await deleteFile(entry);
        await deleteFileFromBackend(entry.path);
        deletedIds.push(entry.id);
      }
      dispatch({ type: 'REMOVE_FILES', ids: deletedIds });
      dispatch({
        type: 'SET_STATUS',
        message: `🗑 Deleted ${deletedIds.length} file${deletedIds.length > 1 ? 's' : ''}.`,
      });
      return true;
    } catch (err) {
      if (deletedIds.length > 0) {
        dispatch({ type: 'REMOVE_FILES', ids: deletedIds });
      }
      dispatch({ type: 'SET_ERROR', error: err.message });
      return false;
    }
  }, []);

  const handleCopyToClipboard = useCallback((entries, mode = 'copy') => {
    const list = Array.isArray(entries) ? entries : [entries];
    if (list.length === 0) return;

    dispatch({ type: 'SET_ERROR', error: null });
    dispatch({ type: 'SET_CLIPBOARD', files: list, mode });
    dispatch({
      type: 'SET_STATUS',
      message:
        mode === 'move'
          ? `✂ Cut ${list.length} file${list.length > 1 ? 's' : ''} — click "Move Here" or drop onto a folder.`
          : `📋 Copied ${list.length} file${list.length > 1 ? 's' : ''} — click "Paste Here" or drop onto a folder.`,
    });
  }, []);

  const mapFilesToLoadedRoots = useCallback(
    (rawList) =>
      rawList.map((nf) => {
        const owningRoot = state.roots.find(
          (r) => r.rootPath && nf.path.toLowerCase().startsWith(r.rootPath.toLowerCase()),
        );
        if (owningRoot) {
          const rel = nf.path.slice(owningRoot.rootPath.length).replace(/^[/\\]+/, '');
          const parts = rel.split(/[/\\]/);
          parts.pop();
          const relFolder = parts.length > 0 ? parts.join('/') : '(root)';
          return {
            ...nf,
            rootId: owningRoot.id,
            rootName: owningRoot.folderName,
            relativePath: rel,
            folder: relFolder,
            folderKey: `${owningRoot.id}::${relFolder}`,
          };
        }
        return nf;
      }),
    [state.roots],
  );

  const requestMoveFiles = useCallback(async (entries, destDir, destFolderName) => {
    const list = Array.isArray(entries) ? entries : [entries];
    if (list.length === 0 || !destDir) return;

    try {
      dispatch({ type: 'SET_ERROR', error: null });
      const check = await checkMoveConflicts(list, destDir);
      dispatch({
        type: 'SET_PENDING_MOVE',
        payload: {
          entries: list,
          destDir: check.destDir,
          destFolderName: destFolderName || check.destDir,
          conflicts: check.conflicts || [],
        },
      });
    } catch (err) {
      dispatch({ type: 'SET_ERROR', error: err.message });
    }
  }, []);

  const cancelPendingMove = useCallback(() => {
    dispatch({ type: 'SET_PENDING_MOVE', payload: null });
  }, []);

  const confirmMoveFiles = useCallback(
    async (conflictMode = 'keepBoth') => {
      const pending = state.pendingMove;
      if (!pending) return false;

      dispatch({ type: 'SET_PENDING_MOVE', payload: null });
      dispatch({
        type: 'SET_OPERATION_PROGRESS',
        progress: { operation: 'move', current: 0, total: pending.entries.length, fileName: '' },
      });

      try {
        const result = await moveFiles(pending.entries, pending.destDir, conflictMode);
        const movedOldPaths = new Set((result.moved || []).map((m) => m.oldPath));
        const removedIds = pending.entries
          .filter((e) => movedOldPaths.has(e.path))
          .map((e) => e.id);

        if (removedIds.length > 0) {
          dispatch({ type: 'REMOVE_FILES', ids: removedIds });
          for (const oldPath of movedOldPaths) {
            await deleteFileFromBackend(oldPath);
          }
        }

        const addedEntries = mapFilesToLoadedRoots((result.moved || []).map((m) => m.newFile));
        if (addedEntries.length > 0) {
          dispatch({ type: 'ADD_FILES', files: addedEntries });
          syncFilesToBackend(addedEntries);
        }

        if (state.clipboardMode === 'move') {
          dispatch({ type: 'CLEAR_CLIPBOARD' });
        }

        const movedCount = result.moved?.length || 0;
        const skippedCount = result.skipped?.length || 0;
        const errCount = result.errors?.length || 0;

        dispatch({
          type: 'SET_STATUS',
          message: `✅ Moved ${movedCount} file${movedCount !== 1 ? 's' : ''} to "${result.destFolder}"${skippedCount ? ` (${skippedCount} skipped)` : ''}.`,
        });
        if (errCount > 0) {
          dispatch({
            type: 'SET_ERROR',
            error: `${errCount} file(s) failed to move: ${result.errors[0].error}`,
          });
        }
        return true;
      } catch (err) {
        dispatch({ type: 'SET_ERROR', error: err.message });
        return false;
      } finally {
        dispatch({ type: 'SET_OPERATION_PROGRESS', progress: null });
      }
    },
    [state.pendingMove, state.clipboardMode, mapFilesToLoadedRoots],
  );

  const handlePasteFiles = useCallback(
    async (explicitDestDir = null, useDialog = false) => {
      if (state.clipboardFiles.length === 0) return false;

      let destDir = explicitDestDir;
      if (!useDialog && !destDir) {
        if (state.folderFilter && state.folderFilter !== 'all') {
          const sepIdx = state.folderFilter.indexOf('::');
          const targetRootId = sepIdx !== -1 ? state.folderFilter.slice(0, sepIdx) : null;
          const relFolder =
            sepIdx !== -1 ? state.folderFilter.slice(sepIdx + 2) : state.folderFilter;
          if (relFolder === '(root)') {
            destDir = state.roots.find((r) => r.id === targetRootId)?.rootPath || state.rootPath;
          } else {
            const match = state.folders.find((f) => f.folderKey === state.folderFilter);
            destDir = match ? match.path : null;
          }
        }
        if (!destDir) {
          destDir =
            state.rootPath ||
            (state.clipboardFiles[0]?.path
              ? state.clipboardFiles[0].path.replace(/[/\\][^/\\]+$/, '')
              : null);
        }
      }

      if (state.clipboardMode === 'move' && destDir) {
        await requestMoveFiles(state.clipboardFiles, destDir);
        return true;
      }

      try {
        dispatch({ type: 'SET_ERROR', error: null });
        const result = await copyFile(state.clipboardFiles, useDialog ? null : destDir);
        if (!result) return false;

        if (result.newFiles?.length > 0) {
          const adjustedFiles = mapFilesToLoadedRoots(result.newFiles);
          dispatch({ type: 'ADD_FILES', files: adjustedFiles });
          syncFilesToBackend(adjustedFiles);
        }

        dispatch({
          type: 'SET_STATUS',
          message: `✅ Pasted ${result.count} file${result.count > 1 ? 's' : ''} directly into "${result.destFolder}".`,
        });
        return true;
      } catch (err) {
        dispatch({ type: 'SET_ERROR', error: err.message });
        return false;
      }
    },
    [
      state.clipboardFiles,
      state.clipboardMode,
      state.folderFilter,
      state.folders,
      state.rootPath,
      state.roots,
      mapFilesToLoadedRoots,
      requestMoveFiles,
    ],
  );

  const handleShowInFolder = useCallback(async (entry) => {
    const result = await showInFolder(entry);
    dispatch({ type: 'SET_STATUS', message: `📂 ${result.message}` });
  }, []);

  const handleOpenInDefaultApp = useCallback(async (entry) => {
    try {
      dispatch({ type: 'SET_ERROR', error: null });
      await openWithDefaultApp(entry);
    } catch (err) {
      dispatch({ type: 'SET_ERROR', error: err.message });
    }
  }, []);

  const handleToggleFavorite = useCallback(
    async (id) => {
      const nextFav = !state.favorites.has(id);
      dispatch({ type: 'TOGGLE_FAVORITE', id });
      await apiToggleFavorite(id, nextFav);
    },
    [state.favorites],
  );

  const handleAddTag = useCallback(async (fileIds, tag) => {
    const clean = tag.trim().toLowerCase();
    if (!clean || fileIds.length === 0) return;
    dispatch({ type: 'ADD_TAG', fileIds, tag: clean });
    await apiAddTag(fileIds, clean);
  }, []);

  const handleRemoveTag = useCallback(async (fileId, tag) => {
    dispatch({ type: 'REMOVE_TAG', fileId, tag });
    await apiRemoveTag(fileId, tag);
  }, []);

  const handleCreateAlbum = useCallback(async (name) => {
    const clean = name.trim();
    if (!clean) return null;
    const res = await apiCreateAlbum(clean);
    const album = res?.album || { id: Date.now(), name: clean, fileIds: [] };
    dispatch({ type: 'ADD_ALBUM', album });
    return album;
  }, []);

  const handleAddFilesToAlbum = useCallback(async (albumId, fileIds) => {
    if (!albumId || fileIds.length === 0) return;
    dispatch({ type: 'ADD_FILES_TO_ALBUM', albumId: Number(albumId), fileIds });
    await apiAddFilesToAlbum(albumId, fileIds);
  }, []);

  const handleFindDuplicates = useCallback(async () => {
    if (state.files.length === 0) return [];
    const backendRes = await apiFindDuplicates(state.files);
    if (backendRes?.ok) {
      return backendRes.groups;
    }
    return findDuplicatesInBrowser(state.files);
  }, [state.files]);

  const toggleSelect = useCallback((id) => {
    dispatch({ type: 'TOGGLE_SELECT', id });
  }, []);

  const selectRange = useCallback((ids, lastId) => {
    dispatch({ type: 'SELECT_RANGE', ids, lastId });
  }, []);

  const clearSelection = useCallback(() => {
    dispatch({ type: 'CLEAR_SELECTION' });
  }, []);

  const categoryCounts = useMemo(() => {
    const counts = {
      all: state.files.length,
      image: 0,
      video: 0,
      pdf: 0,
      document: 0,
      audio: 0,
      other: 0,
    };
    for (const f of state.files) {
      if (counts[f.type] !== undefined) counts[f.type]++;
    }
    return counts;
  }, [state.files]);

  const availableExtensions = useMemo(() => {
    const exts = new Set(state.files.map((f) => f.ext));
    return Array.from(exts).sort();
  }, [state.files]);

  const availableFolders = useMemo(() => {
    const map = new Map();
    for (const f of state.files) {
      const key = f.folderKey || f.folder;
      if (!map.has(key)) {
        const label =
          state.roots.length > 1 && f.rootName ? `${f.rootName} / ${f.folder}` : f.folder;
        map.set(key, { key, label });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [state.files, state.roots.length]);

  const availableTags = useMemo(() => {
    const tags = new Set();
    Object.values(state.fileTags).forEach((list) => {
      list.forEach((t) => tags.add(t));
    });
    return Array.from(tags).sort();
  }, [state.fileTags]);

  const filteredFiles = useMemo(() => {
    const query = state.searchQuery.trim().toLowerCase();
    const now = state.filterNow;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const activeAlbum =
      state.albumFilter !== 'all'
        ? state.albums.find((a) => String(a.id) === String(state.albumFilter))
        : null;
    const albumFileSet = activeAlbum ? new Set(activeAlbum.fileIds) : null;

    const filtered = state.files.filter((file) => {
      if (query && !file.name.toLowerCase().includes(query)) {
        return false;
      }

      if (state.favoritesOnly && !state.favorites.has(file.id)) {
        return false;
      }

      if (state.tagFilter !== 'all') {
        const tags = state.fileTags[file.id] || [];
        if (!tags.includes(state.tagFilter)) return false;
      }

      if (albumFileSet && !albumFileSet.has(file.id)) {
        return false;
      }

      if (state.typeFilter !== 'all') {
        if (['image', 'video', 'pdf', 'document', 'audio', 'other'].includes(state.typeFilter)) {
          if (file.type !== state.typeFilter) return false;
        } else if (file.ext !== state.typeFilter) {
          return false;
        }
      }

      if (state.sizeFilter !== 'all') {
        const mb = file.size / (1024 * 1024);
        if (state.sizeFilter === 'small' && mb >= 1) return false;
        if (state.sizeFilter === 'medium' && (mb < 1 || mb > 10)) return false;
        if (state.sizeFilter === 'large' && mb <= 10) return false;
      }

      if (state.dateFilter !== 'all') {
        const age = now - file.lastModified;
        if (state.dateFilter === 'today' && age > DAY_MS) return false;
        if (state.dateFilter === 'week' && age > 7 * DAY_MS) return false;
        if (state.dateFilter === 'month' && age > 30 * DAY_MS) return false;
        if (state.dateFilter === 'year' && age > 365 * DAY_MS) return false;
      }

      if (state.folderFilter !== 'all' && (file.folderKey || file.folder) !== state.folderFilter) {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (state.sortBy) {
        case SORT_KEYS.NAME_ASC:
          return a.name.localeCompare(b.name);
        case SORT_KEYS.NAME_DESC:
          return b.name.localeCompare(a.name);
        case SORT_KEYS.DATE_DESC:
          return b.lastModified - a.lastModified;
        case SORT_KEYS.DATE_ASC:
          return a.lastModified - b.lastModified;
        case SORT_KEYS.SIZE_DESC:
          return b.size - a.size;
        case SORT_KEYS.SIZE_ASC:
          return a.size - b.size;
        default:
          return 0;
      }
    });
  }, [
    state.files,
    state.searchQuery,
    state.favoritesOnly,
    state.favorites,
    state.tagFilter,
    state.fileTags,
    state.albumFilter,
    state.albums,
    state.typeFilter,
    state.sizeFilter,
    state.dateFilter,
    state.filterNow,
    state.folderFilter,
    state.sortBy,
  ]);

  const value = {
    ...state,
    filteredFiles,
    categoryCounts,
    availableExtensions,
    availableFolders,
    availableTags,
    handleOpenFolder,
    handleScanMyPc,
    handleCancelScan,
    handleRemoveRoot,
    handleDeleteFiles,
    handleCopyToClipboard,
    handlePasteFiles,
    requestMoveFiles,
    confirmMoveFiles,
    cancelPendingMove,
    handleShowInFolder,
    handleOpenInDefaultApp,
    handleToggleFavorite,
    handleAddTag,
    handleRemoveTag,
    handleCreateAlbum,
    handleAddFilesToAlbum,
    handleFindDuplicates,
    toggleSelect,
    selectRange,
    clearSelection,
    dispatch,
  };

  return <GalleryContext.Provider value={value}>{children}</GalleryContext.Provider>;
}

export function useGallery() {
  const ctx = useContext(GalleryContext);
  if (!ctx) throw new Error('useGallery must be used inside GalleryProvider');
  return ctx;
}
