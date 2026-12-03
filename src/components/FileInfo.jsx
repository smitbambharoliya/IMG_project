import { useEffect } from 'react';
import { useGallery } from '../context/GalleryContext.jsx';
import { formatFileSize } from '../utils/constants.js';

export default function FileInfo({ entry, onClose }) {
  const { folderName, handleCopyToClipboard, handleShowInFolder } = useGallery();

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!entry) return null;

  const fullDisplayPath = folderName ? `${folderName}/${entry.path}` : entry.path;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>📄 File Details</h3>
          <button className="btn-icon" onClick={onClose} title="Close (Esc)">
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="info-row">
            <span className="info-label">Name</span>
            <span className="info-value">{entry.name}</span>
          </div>
          <div className="info-row">
            <span className="info-label">Type</span>
            <span className="info-value">{entry.type.toUpperCase()} ({entry.ext})</span>
          </div>
          <div className="info-row">
            <span className="info-label">Size</span>
            <span className="info-value">{formatFileSize(entry.size)}</span>
          </div>
          <div className="info-row">
            <span className="info-label">Modified</span>
            <span className="info-value">{new Date(entry.lastModified).toLocaleString()}</span>
          </div>
          <div className="info-row">
            <span className="info-label">Folder</span>
            <span className="info-value">{entry.folder}</span>
          </div>
          <div className="info-row">
            <span className="info-label">Full Path</span>
            <code className="info-path">{fullDisplayPath}</code>
          </div>
        </div>

        <div className="modal-footer">
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => handleShowInFolder(entry)}
          >
            📂 Show in Folder
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              handleCopyToClipboard([entry]);
              onClose();
            }}
          >
            📋 Copy File
          </button>
        </div>
      </div>
    </div>
  );
}
