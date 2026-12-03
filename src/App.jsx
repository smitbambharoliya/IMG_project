import { GalleryProvider, useGallery } from './context/GalleryContext.jsx';
import FolderPicker from './components/FolderPicker.jsx';
import FolderTree from './components/FolderTree.jsx';
import Toolbar from './components/Toolbar.jsx';
import GalleryGrid from './components/GalleryGrid.jsx';

function HeaderStatus() {
  const { backendStatus } = useGallery();
  if (!backendStatus?.ok) return null;

  const cacheLabel = backendStatus.redis === 'connected' ? 'Redis' : 'MemCache';
  return (
    <span className="backend-pill" title={`SQLite: ${backendStatus.totalFiles} indexed files`}>
      🟢 SQLite · {cacheLabel}
    </span>
  );
}

export default function App() {
  return (
    <GalleryProvider>
      <div className="app">
        <header className="app-header">
          <div className="header-left">
            <h1>🖼 IMG Gallery</h1>
            <HeaderStatus />
          </div>
          <FolderPicker />
        </header>

        <div className="app-layout">
          <FolderTree />
          <main className="app-main">
            <Toolbar />
            <GalleryGrid />
          </main>
        </div>
      </div>
    </GalleryProvider>
  );
}
