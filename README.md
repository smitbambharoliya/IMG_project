# 🖼 IMG Gallery — Desktop Image & Video Manager

A fast, modern desktop **Image & Video Gallery** built with **React (Vite)**, **Electron**, **Node.js + Express**, **SQLite**, **Sharp**, and **Redis** (with automatic in-memory fallback).

---

## ✨ Features

- **Folder Scanning:** Pick any folder and scan all subfolders for images and videos.
- **Fast Thumbnail Grid:** `sharp`-powered WebP thumbnails cached in Redis / memory.
- **Full-Screen Lightbox Preview:** View images and play videos with `←` / `→` / `Esc` keyboard navigation.
- **Search, Filter & Sort:** Search by name; filter by type/extension, date, size, folder, favorites, tags, or albums; sort by name, date, or size.
- **Safe Delete:** Moves deleted files to the **Windows Recycle Bin** in desktop mode.
- **Copy & Paste:** Copy one or many files and paste them into another folder.
- **File Details & Explorer:** View full file path and click **Show in Folder** to open Windows Explorer directly on that file.
- **Favorites, Tags & Albums:** Organize media with persistent SQLite metadata.
- **Duplicate Finder:** Find exact duplicate images/videos using SHA-256 hashing and delete extra copies.

---

## 📋 Prerequisites

Before downloading and running this project, install:

1. **Node.js (v22+ or v24+ recommended)** — [Download Node.js](https://nodejs.org/)
   *(Node 24+ is recommended because SQLite uses Node's built-in `node:sqlite` module — no C++ build tools required.)*
2. **Git** (optional, if cloning from GitHub) — [Download Git](https://git-scm.com/)
3. **Redis** (optional) — If Redis is running on `127.0.0.1:6379`, the app uses it automatically; otherwise it falls back to an in-memory cache with zero setup.

---

## 🚀 How to Download & Run

### 1. Download the Project
Clone the repository (or download and extract the ZIP):

```bash
git clone <your-repo-url>
cd IMG_project
```

### 2. Install Dependencies

```bash
npm install
```

> **Windows Note (npm 11+):** If npm prompts or warns about install scripts for `esbuild` or `electron`, approve them:
> ```bash
> npm install-scripts approve esbuild electron
> node node_modules/electron/install.js
> ```

### 3. Run the Desktop App (Recommended)
This starts the **Express Backend** (port `4000`), **Vite Dev Server** (port `3000`), and the **Electron Desktop Window**:

```bash
npm run electron:dev
```

### 4. Run as a Web App Only (Optional)
If you only want to preview the React UI in a browser (Chrome/Edge recommended):

```bash
npm run dev
```
Then open **http://localhost:3000**. *(Note: Recycle Bin deletion and opening Windows Explorer require Electron desktop mode.)*

---

## 📁 Project Structure

```
IMG_project/
├── electron/                 # Electron desktop shell (main.cjs, preload.cjs)
├── server/                   # Express API, SQLite DB, Redis cache, sharp, duplicates
├── src/
│   ├── components/           # UI components (Toolbar, GalleryGrid, Thumbnail, Preview, etc.)
│   ├── context/              # Global state (GalleryContext.jsx)
│   ├── services/             # fileService.js (FS abstraction) & apiService.js
│   └── utils/                # constants.js & browser SHA-256 hash.js
├── data/                     # Auto-created SQLite database (gallery.db)
├── ARCHITECTURE_AND_PHASES.md
└── README.md
```

---

## 🛠 Available Scripts

| Command | Description |
|---|---|
| `npm run electron:dev` | Runs backend + Vite + Electron desktop app in development |
| `npm run electron:start` | Builds production React bundle and launches backend + Electron |
| `npm run server` | Starts only the Express backend (`http://localhost:4000`) |
| `npm run dev` | Starts only the Vite web dev server (`http://localhost:3000`) |
| `npm run build` | Builds the React app into `dist/` |
