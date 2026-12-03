import { useGallery } from '../context/GalleryContext.jsx';

export default function FolderPicker() {
  const { handleOpenFolder, roots, folderName, isLoading, scanCount } = useGallery();

  return (
    <div className="folder-picker">
      <button
        className="btn btn-primary"
        onClick={() => handleOpenFolder(false)}
        disabled={isLoading}
      >
        {isLoading ? `Scanning… (${scanCount} files found)` : '📁 Open Folder'}
      </button>

      {roots.length > 0 && (
        <button
          className="btn btn-secondary"
          onClick={() => handleOpenFolder(true)}
          disabled={isLoading}
          title="Add another drive or folder alongside the current one"
        >
          ➕ Add Folder / Drive
        </button>
      )}

      {folderName && !isLoading && (
        <span className="folder-name" title={folderName}>
          📂 {folderName}
        </span>
      )}
    </div>
  );
}
