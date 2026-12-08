import { useState, useEffect, useRef, memo } from 'react';
import { createPreviewURL, revokePreviewURL } from '../services/fileService.js';
import { getApiAuthToken, getThumbnailUrl } from '../services/apiService.js';
import { FILE_TYPE, formatFileSize, getFileBadgeInfo } from '../utils/constants.js';
import { renderPdfFirstPageThumbnail } from '../utils/pdfRenderer.js';

const Thumbnail = memo(function Thumbnail({
  entry,
  isSelected,
  isFavorite,
  showCheckboxes,
  tags = [],
  onToggleSelect,
  onToggleFavorite,
  onShowInfo,
  onOpenExternal,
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

    if (entry.type === FILE_TYPE.PDF) {
      const source = entry.mediaUrl || entry.file;
      if (source) {
        renderPdfFirstPageThumbnail(entry.id, source, 300)
          .then((dataUrl) => {
            if (!cancelled) setUrl(dataUrl);
          })
          .catch(() => {
            if (!cancelled) setUrl(null);
          });
      }
      return () => {
        cancelled = true;
      };
    }

    if (entry.type === FILE_TYPE.IMAGE || entry.type === FILE_TYPE.VIDEO) {
      const objectUrl = createPreviewURL(entry.mediaUrl || entry.file);
      urlRef.current = objectUrl;
      setUrl(objectUrl);

      return () => {
        cancelled = true;
        if (urlRef.current) {
          revokePreviewURL(urlRef.current);
        }
      };
    }

    setUrl(null);
    return undefined;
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

  const handleOpenClick = (e) => {
    e.stopPropagation();
    onOpenExternal?.(entry);
  };

  const badge = getFileBadgeInfo(entry.ext, entry.type);
  const isDocOrOther =
    entry.type === FILE_TYPE.DOCUMENT ||
    entry.type === FILE_TYPE.AUDIO ||
    entry.type === FILE_TYPE.OTHER;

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
        ) : entry.type === FILE_TYPE.IMAGE ? (
          <img src={url} alt={entry.name} loading="lazy" onError={handleImageError} />
        ) : entry.type === FILE_TYPE.PDF && url ? (
          <img src={url} alt={entry.name} loading="lazy" />
        ) : (
          <div className="doc-thumb-placeholder" style={{ borderColor: badge.color }}>
            <span className="doc-thumb-icon">{badge.icon}</span>
            <span className="doc-thumb-ext" style={{ background: badge.color }}>
              {badge.label}
            </span>
            {isDocOrOther && entry.path && (
              <button
                type="button"
                className="btn btn-secondary btn-sm doc-open-btn"
                onClick={handleOpenClick}
              >
                ↗ Open
              </button>
            )}
          </div>
        )}

        {entry.type === FILE_TYPE.VIDEO && <span className="badge badge-video">▶ Video</span>}
        {entry.type === FILE_TYPE.PDF && (
          <span className="badge" style={{ background: '#e54545', color: '#fff' }}>
            PDF
          </span>
        )}
      </div>

      <div className="thumbnail-info">
        <p className="thumbnail-name" title={entry.name}>
          {entry.name}
        </p>
        <p className="thumbnail-meta">{formatFileSize(entry.size)}</p>
        <p className="thumbnail-folder" title={entry.path}>
          📂 {entry.folder}
        </p>
        {tags.length > 0 && (
          <div className="thumb-tags">
            {tags.slice(0, 2).map((t) => (
              <span key={t} className="thumb-tag">
                #{t}
              </span>
            ))}
            {tags.length > 2 && <span className="thumb-tag">+{tags.length - 2}</span>}
          </div>
        )}
      </div>
    </div>
  );
});

export default Thumbnail;
