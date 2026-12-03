import { useEffect, useState, useCallback } from 'react';
import { createPreviewURL, revokePreviewURL } from '../services/fileService.js';
import { FILE_TYPE, formatFileSize } from '../utils/constants.js';

export default function Preview({
  entry,
  onClose,
  onPrev,
  onNext,
  onDelete,
  onCopy,
  onShowInFolder,
  current,
  total,
}) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    const objectUrl = createPreviewURL(entry.mediaUrl || entry.file);
    setUrl(objectUrl);
    return () => revokePreviewURL(objectUrl);
  }, [entry.mediaUrl, entry.file]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
      if (e.key === 'Delete') onDelete?.();
    },
    [onClose, onPrev, onNext, onDelete],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [handleKeyDown]);

  return (
    <div className="preview-overlay" onClick={onClose}>
      <div className="preview-container" onClick={(e) => e.stopPropagation()}>
        {/* Header bar */}
        <div className="preview-header">
          <span className="preview-title" title={entry.path}>
            {entry.name}
          </span>
          <span className="preview-counter">
            {current} / {total}
          </span>
          {onCopy && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={onCopy}
              title="Copy file"
            >
              📋 Copy
            </button>
          )}
          {onShowInFolder && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={onShowInFolder}
              title="Show in folder / Copy path"
            >
              📂 Show in Folder
            </button>
          )}
          {onDelete && (
            <button
              className="btn btn-danger btn-sm"
              onClick={onDelete}
              title="Delete file (Del)"
            >
              🗑 Delete
            </button>
          )}
          <button className="btn-icon" onClick={onClose} title="Close (Esc)">
            ✕
          </button>
        </div>

        {/* Media */}
        <div className="preview-media">
          <button className="nav-btn nav-prev" onClick={onPrev} title="Previous (←)">
            ‹
          </button>

          {entry.type === FILE_TYPE.VIDEO ? (
            <video src={url} controls autoPlay className="preview-content" />
          ) : (
            <img src={url} alt={entry.name} className="preview-content" />
          )}

          <button className="nav-btn nav-next" onClick={onNext} title="Next (→)">
            ›
          </button>
        </div>

        {/* Footer info */}
        <div className="preview-footer">
          <span>📂 {entry.path}</span>
          <span>{formatFileSize(entry.size)}</span>
          <span>{new Date(entry.lastModified).toLocaleDateString()}</span>
        </div>
      </div>
    </div>
  );
}
