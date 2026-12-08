import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { createPreviewURL, revokePreviewURL } from '../services/fileService.js';
import { FILE_TYPE, formatFileSize, getFileBadgeInfo } from '../utils/constants.js';
import { loadPdfDocument } from '../utils/pdfRenderer.js';

function PdfViewer({ source }) {
  const canvasRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    let loadedDoc = null;

    loadPdfDocument(source)
      .then((doc) => {
        if (!active) {
          doc.destroy();
          return;
        }
        loadedDoc = doc;
        setError(null);
        setPageNum(1);
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load PDF');
      });

    return () => {
      active = false;
      loadedDoc?.destroy();
    };
  }, [source]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    pdfDoc.getPage(pageNum).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      page.render({ canvasContext: ctx, viewport });
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, scale]);

  if (error) {
    return <div className="gallery-message error">❌ {error}</div>;
  }

  return (
    <div className="pdf-viewer">
      <div className="pdf-controls">
        <button
          className="btn btn-secondary btn-sm"
          disabled={pageNum <= 1}
          onClick={() => setPageNum((p) => Math.max(1, p - 1))}
        >
          ◀ Prev Page
        </button>
        <span>
          Page {pageNum} / {numPages || '…'}
        </span>
        <button
          className="btn btn-secondary btn-sm"
          disabled={pageNum >= numPages}
          onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
        >
          Next Page ▶
        </button>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setScale((s) => Math.max(0.6, +(s - 0.2).toFixed(2)))}
        >
          −
        </button>
        <span>{Math.round(scale * 100)}%</span>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setScale((s) => Math.min(2.5, +(s + 0.2).toFixed(2)))}
        >
          +
        </button>
      </div>
      <div className="pdf-canvas-wrap">
        <canvas ref={canvasRef} className="pdf-canvas" />
      </div>
    </div>
  );
}

export default function Preview({
  entry,
  onClose,
  onPrev,
  onNext,
  onDelete,
  onCopy,
  onShowInFolder,
  onOpenExternal,
  current,
  total,
}) {
  const [textContent, setTextContent] = useState(null);
  const url = useMemo(() => createPreviewURL(entry.mediaUrl || entry.file), [entry.mediaUrl, entry.file]);

  useEffect(() => {
    let active = true;
    if (entry.ext === '.txt') {
      fetch(url)
        .then((r) => r.text())
        .then((txt) => {
          if (active) setTextContent(txt.slice(0, 20000));
        })
        .catch(() => {
          if (active) setTextContent(null);
        });
    }

    return () => {
      active = false;
      revokePreviewURL(url);
    };
  }, [url, entry.ext]);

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

  const badge = getFileBadgeInfo(entry.ext, entry.type);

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
          {onOpenExternal && entry.path && (
            <button
              className="btn btn-primary btn-sm"
              onClick={onOpenExternal}
              title="Open in default Windows program"
            >
              ↗ Open
            </button>
          )}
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
          ) : entry.type === FILE_TYPE.IMAGE ? (
            <img src={url} alt={entry.name} className="preview-content" />
          ) : entry.type === FILE_TYPE.PDF ? (
            <PdfViewer key={entry.mediaUrl || entry.id} source={entry.mediaUrl || entry.file} />
          ) : entry.type === FILE_TYPE.AUDIO ? (
            <div className="doc-preview-card">
              <span className="doc-preview-icon">{badge.icon}</span>
              <h3>{entry.name}</h3>
              <audio src={url} controls autoPlay style={{ width: '360px', maxWidth: '80vw' }} />
            </div>
          ) : entry.ext === '.txt' && textContent !== null ? (
            <pre className="txt-preview">{textContent}</pre>
          ) : (
            <div className="doc-preview-card">
              <span className="doc-preview-icon">{badge.icon}</span>
              <h3>{entry.name}</h3>
              <p className="thumbnail-meta">
                {badge.label} · {formatFileSize(entry.size)}
              </p>
              {onOpenExternal && entry.path && (
                <button className="btn btn-primary" onClick={onOpenExternal}>
                  ↗ Open in Default Program
                </button>
              )}
            </div>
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
