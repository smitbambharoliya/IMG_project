# 🖼 IMG Gallery — Desktop Image, Video & Document Manager

A fast, secure desktop **Image, Video & Document Gallery** for Windows built with **React (Vite)**, **Electron**, **Node.js + Express**, **SQLite (`node:sqlite`)**, **Sharp**, **PDF.js**, **Chokidar**, and **Redis** (with automatic in-memory fallback).

> ### ⬇ Download for Windows
>
> - **Direct Installer Download:** [IMG.Gallery.Setup.1.0.0.exe](https://github.com/smitbambharoliya/IMG_project/releases/download/v1.0.0/IMG.Gallery.Setup.1.0.0.exe)
> - **All Releases:** [GitHub Releases](https://github.com/smitbambharoliya/IMG_project/releases/latest)
>
> _(If Windows SmartScreen appears on first launch, click **More info → Run anyway**.)_

---

## ✨ Features

- **Folder & Whole-PC Scanning:** Scan specific folders, open multiple drives side-by-side (`C:` + `D:`), or click **Scan My PC** to scan all drives in a background worker thread with live progress and Cancel support.
- **Photos, Videos, PDFs & Documents:** Browse categories (`All | Photos | Videos | PDFs | Documents | Music | Others`) including `.jpg`, `.png`, `.mp4`, `.pdf`, `.pptx`, `.docx`, `.xlsx`, `.mp3`, `.txt`, and `.zip`.
- **Fast Virtualized Grid:** Smoothly scrolls 50,000+ files using `react-virtuoso` with persistent `sharp` WebP disk thumbnails cached in `userData` + Redis/memory.
- **Rich Preview:** Lightbox for images/videos, multi-page **PDF.js** viewer (with page-1 thumbnails), inline **MP3** & **TXT** preview, and **Open** button for PPTX/DOCX/XLSX in default Windows apps.
- **Drag & Drop Move + Copy/Paste:** Copy, cut, or drag files directly onto sidebar folders with **Replace / Skip / Keep both** conflict handling and cross-drive support.
- **Safe Delete & Explorer Integration:** Moves deleted files to the **Windows Recycle Bin** and reveals files in Windows Explorer via **Show in Folder**.
- **Favorites, Tags, Albums & Duplicate Finder:** Persistent SQLite metadata, SHA-256 duplicate finder, and live `chokidar` folder watching.
- **Hardened Security:** `127.0.0.1`-only Express binding, restricted CORS, per-launch random auth token, strict path validation (blocks `C:\Windows`, `Program Files`, `AppData`), `sandbox: true`, and CSP headers.

---

## 📸 Screenshots

> _Add screenshots of your running app inside `docs/screenshots/` and link them here:_
>
> - **Main Gallery & Folder Tree:** `![Main Gallery](docs/screenshots/gallery.png)`
> - **PDF & Media Preview:** `![Preview](docs/screenshots/preview.png)`
> - **Duplicate Finder:** `![Duplicate Finder](docs/screenshots/duplicates.png)`

---

## 📋 Prerequisites

1. **Node.js (v22+ or v24+ recommended)** — [Download Node.js](https://nodejs.org/)
   _(Node 24+ includes built-in `node:sqlite`, so no C++ build tools are needed.)_
2. **Git** — [Download Git](https://git-scm.com/)
3. **Redis** (optional) — Automatically uses Redis on `127.0.0.1:6379` if running, otherwise falls back to in-memory + disk caching.

---

## 🚀 How to Download & Run

### 1. Clone the Repository
+
```bash
git clone https://github.com/smitbambharoliya/IMG_project.git
cd IMG_project
```

### 2. Install Dependencies

```bash
npm install
```

> **Windows Note (npm 11+):** If npm warns about install scripts for `esbuild` or `electron`, approve them:
>
> ```bash
> npm install-scripts approve esbuild electron
> node node_modules/electron/install.js
> ```

### 3. Run in Development

Starts Vite dev server (`http://localhost:3000`) and launches Electron (which starts the embedded Express server automatically):

```bash
npm run electron:dev
```

### 4. Build Windows `.exe` Installer

Creates `release/IMG Gallery Setup 1.0.0.exe` using `electron-builder`:

```bash
npm run dist
```

---

## 🧪 Testing & Code Quality

```bash
npm test          # Run Vitest unit tests (scanner, pathValidator, SQLite DB)
npm run lint      # Run ESLint across src, electron, server, shared, tests
npm run format    # Format codebase with Prettier
```

---

## 📁 Project Structure

```
IMG_project/
├── build/                    # Windows app icon (icon.ico)
├── electron/                 # Electron main process, preload bridge, scan worker
├── server/                   # Express API, SQLite DB, disk+Redis cache, sharp, duplicates
├── shared/                   # Shared pathValidator, fileTypes, and scanner modules
├── src/
│   ├── components/           # UI components (Toolbar, FolderTree, GalleryGrid, Preview, etc.)
│   ├── context/              # Global state (GalleryContext.jsx)
│   ├── services/             # fileService.js & apiService.js
│   └── utils/                # constants.js, hash.js, pdfRenderer.js
├── tests/                    # Vitest unit tests
├── ARCHITECTURE_AND_PHASES.md
└── README.md
```

---

## 🛠 Available Scripts

| Command                  | Description                                                     |
| ------------------------ | --------------------------------------------------------------- |
| `npm run electron:dev`   | Runs Vite + Electron desktop app (with embedded Express server) |
| `npm run electron:start` | Builds production React bundle and launches Electron            |
| `npm run dist`           | Builds Windows `.exe` installer into `release/`                 |
| `npm test`               | Runs Vitest unit tests                                          |
| `npm run lint`           | Runs ESLint code quality checks                                 |
| `npm run format`         | Formats all files with Prettier                                 |
| `npm run dev`            | Runs Vite web dev server only (`http://localhost:3000`)         |
| `npm run build`          | Builds React bundle into `dist/`                                |
