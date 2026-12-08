import { useState, useEffect, useRef, memo } from 'react';
import { createPreviewURL, revokePreviewURL } from '../services/fileService.js';
import { getApiAuthToken, getThumbnailUrl } from '../services/apiService.js';
import { FILE_TYPE, formatFileSize } from '../utils/constants.js';

const Thumbnail = memo(function Thumbnail({
  entry,
  isSelected,
  isFavorite,
  showCheckboxes,
  tags = [],
  onToggleSelect,
  onToggleFavorite,
  onShowInfo,
  onDragStartEntry,
  onClick,
}) {
  const [url, setUrl] = useState(null);
  const urlRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    if (entry.type === FILE_TYPE.IMAGE && entry.mediaUrl && entry.path) {
      getApiAuthToken().then((token) => {
        if (cancelled) return;
        const sharpThumbUrl = getThumbnailUrl(entry, token);
        setUrl(sharpThumbUrl || entry.mediaUrl);
      });
      return () => {
        cancelled = true;
      };
    }

    const objectUrl = createPreviewURL(entry.mediaUrl || entry.file);
    urlRef.current = objectUrl;
    setUrl(objectUrl);

    return () => {
      cancelled = true;
      if (urlRef.current) {
        revokePreviewURL(urlRef.current);
      }
    };
  }, [entry]);

  const handleImageError = () => {
    if (entry.mediaUrl && url !== entry.mediaUrl) {
      setUrl(entry.mediaUrl);
    }
  };

  const handleCheckboxClick = (e) => {
    e.stopPropagation();
    onToggleSelect(entry.id, e);
  };

  const handleCardClick = (e) => {
    onClick(entry, e);
  };

  const handleFavoriteClick = (e) => {
    e.stopPropagation();
    onToggleFavorite(entry.id);
  };

  const handleInfoClick = (e) => {
    e.stopPropagation();
    onShowInfo(entry);
  };

  return (
    <div
      className={`thumbnail-card ${isSelected ? 'selected' : ''} ${showCheckboxes ? 'show-checkboxes' : ''}`}
      draggable={Boolean(entry.path)}
      onDragStart={(e) => onDragStartEntry?.(entry, e)}
      onClick={handleCardClick}
    >
      <div className="thumbnail-media">
        <button
          type="button"
          className={`select-checkbox ${isSelected ? 'checked' : ''}`}
          onClick={handleCheckboxClick}
          title={isSelected ? 'Deselect (Shift+Click for range)' : 'Select (Shift+Click for range)'}
        >
          {isSelected ? '✓' : ''}
        </button>

        <button
          type="button"
          className={`fav-btn ${isFavorite ? 'active' : ''}`}
          onClick={handleFavoriteClick}
          title={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
        >
          {isFavorite ? '★' : '☆'}
        </button>

        <button
          type="button"
          className="info-btn"
          onClick={handleInfoClick}
          title="File path & details"
        >
          ℹ
        </button>

        {entry.type === FILE_TYPE.VIDEO ? (
          <video src={url} muted preload="metadata" />
        ) : (
          <img src={url} alt={entry.name} loading="lazy" onError={handleImageError} />
        )}

        {entry.type === FILE_TYPE.VIDEO && (
          <span className="badge badge-video">▶ Video</span>
        )}
      </div>

      <div className="thumbnail-info">
        <p className="thumbnail-name" title={entry.name}>{entry.name}</p>
        <p className="thumbnail-meta">{formatFileSize(entry.size)}</p>
        <p className="thumbnail-folder" title={entry.path}>
          📂 {entry.folder}
        </p>
        {tags.length > 0 && (
          <div className="thumb-tags">
            {tags.slice(0, 2).map((t) => (
              <span key={t} className="thumb-tag">#{t}</span>
            ))}
            {tags.length > 2 && <span className="thumb-tag">+{tags.length - 2}</span>}
          </div>
        )}
      </div>
    </div>
  );
});

export default Thumbnail;
