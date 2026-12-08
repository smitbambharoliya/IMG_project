import { useGallery } from '../context/GalleryContext.jsx';

export default function FolderPicker() {
  const {
    handleOpenFolder,
    handleScanMyPc,
    handleCancelScan,
    roots,
    folderName,
    isLoading,
    scanCount,
    scanFolder,
  } = useGallery();

  return (
    <div className="folder-picker">
      <button
        className="btn btn-primary"
        onClick={() => handleOpenFolder(false)}
        disabled={isLoading}
      >
        {isLoading ? `Scanning… (${scanCount})` : '📁 Open Folder'}
      </button>

      <button
        className="btn btn-secondary"
        onClick={handleScanMyPc}
        disabled={isLoading}
        title="Scan all Windows drives in a background worker thread (skips system folders and tiny <10KB icons)"
      >
        💻 Scan My PC
      </button>

      {roots.length > 0 && !isLoading && (
        <button
          className="btn btn-secondary"
          onClick={() => handleOpenFolder(true)}
          title="Add another drive or folder alongside the current one"
        >
          ➕ Add Folder / Drive
        </button>
      )}

      {isLoading && (
        <div className="scan-progress-pill">
          <span className="scan-folder-text" title={scanFolder}>
            {scanFolder || 'Scanning drives…'}
          </span>
          <button
            className="btn btn-danger btn-sm"
            onClick={handleCancelScan}
            title="Cancel current scan"
          >
            ✕ Cancel
          </button>
        </div>
      )}

      {folderName && !isLoading && (
        <span className="folder-name" title={folderName}>
          📂 {folderName}
        </span>
      )}
    </div>
  );
}
