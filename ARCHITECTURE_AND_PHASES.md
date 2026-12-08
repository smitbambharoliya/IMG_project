# IMG Gallery — Architecture & Phase-by-Phase Guide

This document explains **every phase** of the IMG Gallery project, **what each feature does**, and **how the system works under the hood**.

---

## System Architecture

```
+-------------------------------------------------------------------+
|                        React + Vite Frontend                      |
|  App.jsx -> Toolbar / GalleryGrid / Thumbnail / Preview           |
|  TagManager / DuplicateFinder / FileInfo                          |
|  State: GalleryContext.jsx (useReducer + memoized filters)        |
+----------------------------+--------------------------------------+
                             |
             +---------------+---------------+
             |                               |
             v                               v
+---------------------------+   +-----------------------------------+
|  src/services/fileService |   |     src/services/apiService       |
|  (Swappable File I/O)     |   |     (HTTP -> Express :4000)       |
+------------+--------------+   +----------------+------------------+
             |                                   |
     +-------+-------+                           v
     |               |               +------------------------------+
     v               v               |   Express Backend (server/)  |
+---------+   +--------------+       |  - SQLite (data/gallery.db)  |
| Browser |   |   Electron   |       |  - sharp (WebP thumbnails)   |
|  FSAPI  |   | main.cjs IPC |       |  - Redis / MemCache fallback |
| / input |   |  media://    |       |  - SHA-256 Duplicate Finder  |
+---------+   +--------------+       +------------------------------+
```

### Core Design Rule: Swappable `fileService.js`

All file-system operations (`openFolder`, `readFiles`, `deleteFile`, `copyFile`, `showInFolder`) live inside [`src/services/fileService.js`](src/services/fileService.js). React components never call browser APIs or Node.js `fs` directly, which allowed the exact same React UI to move from browser to Electron Desktop in Phase 4.

---

## Phase-by-Phase Breakdown

### Phase 1 — Folder Picker & Media Grid

- **What we built:**
  - `FolderPicker.jsx` triggers `openFolder()` and scans the selected folder and all subfolders recursively.
  - `GalleryGrid.jsx` and `Thumbnail.jsx` render images and videos in a responsive CSS grid.
  - `Preview.jsx` provides a full-screen lightbox with next/previous navigation (`←`, `→`, `Esc`).
- **How it works:**
  - In Chromium browsers (`Chrome`/`Edge`), `showDirectoryPicker()` gives a `FileSystemDirectoryHandle`.
  - In other browsers (`Brave`/`Firefox`/`Safari`), `<input webkitdirectory>` provides a read-only `FileList` fallback.
  - `Thumbnail.jsx` creates lazy Object URLs (`URL.createObjectURL`) and revokes them on unmount to prevent memory leaks.

### Phase 2 — Search, Filter, Sort & Delete

- **What we built:**
  - `Toolbar.jsx` adds live search by file name, filters (Type/Extension, Date, Size, Folder), sorting (Name, Date, Size), and multi-select checkboxes.
  - Single or bulk delete from the toolbar or inside `Preview.jsx` (`Delete` key).
- **How it works:**
  - `GalleryContext.jsx` computes `filteredFiles` using `useMemo`, so filtering and sorting are instant without mutating the original `files` array.
  - In browser native mode, `deleteFile()` calls `parentHandle.removeEntry()`.

### Phase 3 — Folder Path Display & Copy/Paste

- **What we built:**
  - Each `Thumbnail.jsx` card displays its stored folder (`📂 ...`) and an **ℹ** button that opens `FileInfo.jsx`.
  - `Toolbar.jsx` and `Preview.jsx` support **Copy** (stores selected files in clipboard state) and **Paste into Folder…**.
  - **📂 Show in Folder** copies the file path in browser mode and opens Windows Explorer in Electron mode.
- **How it works:**
  - `copyFile(entries)` writes file buffers into the chosen destination folder handle (browser) or copies directly on disk (Electron).

### Phase 4 — Electron Desktop Wrapper (Full PC Access & Recycle Bin)

- **What we built:**
  - `electron/main.cjs` and `electron/preload.cjs` wrap the React app into a native Windows desktop application.
- **How it works:**
  - **Custom `media://` protocol:** Registered with `protocol.registerSchemesAsPrivileged` so local images and videos stream securely (including `<video>` seeking) without disabling `webSecurity`.
  - **Recycle Bin Deletion:** `deleteFile` calls Electron's `shell.trashItem(filePath)` instead of permanently erasing files.
  - **Show in Explorer:** `showInFolder` calls `shell.showItemInFolder(filePath)` to open Windows Explorer with the file selected.
  - **Full Disk Copy:** `fs.copyFile` copies files directly between any folders on the PC.

### Phase 5 — Express Backend, SQLite Database, Redis Cache & `sharp` Thumbnails

- **What we built:**
  - `server/db.js`: SQLite database (`data/gallery.db`) using Node 24's built-in `node:sqlite` (`files`, `tags`, `file_tags`, `albums`, `album_files`).
  - `server/cache.js`: Connects to Redis (`127.0.0.1:6379`) via `ioredis` and automatically falls back to an in-memory `Map` cache if Redis is not running.
  - `server/thumbnailService.js`: Uses `sharp` to resize images into fast `320×320` WebP thumbnails cached in Redis/memory.
  - `server/index.js`: Express API on `http://localhost:4000` (`/api/health`, `/api/files/sync`, `/api/files`, `DELETE /api/files`, `/api/thumbnail`).
- **How it works:**
  - When you open a folder, scanned metadata is synced to SQLite.
  - In Electron mode, `Thumbnail.jsx` requests `/api/thumbnail?path=...` so large photos load as tiny, fast WebP thumbnails (with automatic fallback to `media://` if the backend is offline).

### Phase 6 — Tags, Favorites, Albums & SHA-256 Duplicate Finder

- **What we built:**
  - **Favorites:** Click `☆`/`★` on any thumbnail to favorite it, and use the **☆ Favorites** toggle in the toolbar to filter favorites.
  - **Tags & Albums (`TagManager.jsx`):** Select one or more files → click **🏷 Tag / Album** to add/remove `#tags`, create albums, or add files to existing albums. Filter by any tag or album from the toolbar.
  - **Duplicate Finder (`DuplicateFinder.jsx`):** Click **🔍 Find Duplicates** to find byte-identical files using SHA-256 hashing and delete extra copies safely.
- **How it works:**
  - Favorites, tags, and albums are persisted in SQLite (`data/gallery.db`) via the Express API.
  - **Fast Duplicate Detection (`server/duplicateService.js` & `src/utils/hash.js`):** Files are first grouped by exact byte `size` (unique sizes cannot be duplicates). Only files sharing the same size are streamed and hashed with `SHA-256`, making duplicate scans fast even on large folders.
