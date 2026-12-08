import { useState, forwardRef } from 'react';
import { VirtuosoGrid } from 'react-virtuoso';
import { useGallery } from '../context/GalleryContext.jsx';
import Thumbnail from './Thumbnail.jsx';
import Preview from './Preview.jsx';
import FileInfo from './FileInfo.jsx';
import MoveConfirmModal from './MoveConfirmModal.jsx';

const GridList = forwardRef(({ style, children, ...props }, ref) => (
  <div ref={ref} {...props} style={style} className="gallery-grid">
    {children}
  </div>
));

const GridItem = ({ children, ...props }) => (
  <div {...props} className="gallery-grid-item">
    {children}
  </div>
);

export default function GalleryGrid() {
  const {
    roots,
    files,
    folders,
    rootPath,
    folderFilter,
    clipboardFiles,
    filteredFiles,
    selectedIds,
    lastSelectedId,
    selectionMode,
    favorites,
    fileTags,
    toggleSelect,
    selectRange,
    handleToggleFavorite,
    handleDeleteFiles,
    handleCopyToClipboard,
    handlePasteFiles,
    handleShowInFolder,
    handleOpenInDefaultApp,
    isLoading,
    error,
    statusMessage,
    operationProgress,
    dispatch,
  } = useGallery();
  const [previewIndex, setPreviewIndex] = useState(null);
  const [infoEntry, setInfoEntry] = useState(null);

  const handleSelectWithModifiers = (entryId, e) => {
    if (e?.shiftKey && lastSelectedId) {
      const startIdx = filteredFiles.findIndex((f) => f.id === lastSelectedId);
      const endIdx = filteredFiles.findIndex((f) => f.id === entryId);
      if (startIdx !== -1 && endIdx !== -1) {
        const [from, to] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        const rangeIds = filteredFiles.slice(from, to + 1).map((f) => f.id);
        selectRange(rangeIds, entryId);
        return;
      }
    }
    toggleSelect(entryId);
  };

  const handleThumbnailClick = (entry, e) => {
    if (selectionMode || e?.ctrlKey || e?.metaKey || e?.shiftKey) {
      handleSelectWithModifiers(entry.id, e);
      return;
    }
    const idx = filteredFiles.findIndex((f) => f.id === entry.id);
    setPreviewIndex(idx);
  };

  const handleClose = () => setPreviewIndex(null);

  const handlePrev = () => {
    setPreviewIndex((i) => (i > 0 ? i - 1 : filteredFiles.length - 1));
  };

  const handleNext = () => {
    setPreviewIndex((i) => (i < filteredFiles.length - 1 ? i + 1 : 0));
  };

  const handleDeleteFromPreview = async (entry) => {
    const ok = window.confirm(`Delete "${entry.name}"?`);
    if (!ok) return;

    const deleted = await handleDeleteFiles([entry]);
    if (!deleted) return;

    if (filteredFiles.length <= 1) {
      setPreviewIndex(null);
    } else if (previewIndex >= filteredFiles.length - 1) {
      setPreviewIndex(filteredFiles.length - 2);
    }
  };

  const handleDragStartEntry = (entry, e) => {
    const dragIds = selectedIds.has(entry.id)
      ? Array.from(selectedIds)
      : [entry.id];
    e.dataTransfer.setData('application/x-img-gallery-ids', JSON.stringify(dragIds));
    e.dataTransfer.effectAllowed = 'move';
  };

  if (isLoading) {
    return <div className="gallery-message">⏳ Scanning folder…</div>;
  }

  if (files.length === 0) {
    return (
      <>
        {error && <div className="gallery-banner error">❌ {error}</div>}
        <div className="gallery-message">
          No media files yet. Click <strong>"Open Folder"</strong> to get started.
        </div>
      </>
    );
  }

  const activePreviewEntry = previewIndex !== null ? filteredFiles[previewIndex] : null;

  return (
    <>
      {error && (
        <div className="gallery-banner error">
          <span>❌ {error}</span>
          <button
            className="btn-icon"
            onClick={() => dispatch({ type: 'SET_ERROR', error: null })}
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="gallery-banner info">
          <span>{statusMessage}</span>
          <button
            className="btn-icon"
            onClick={() => dispatch({ type: 'SET_STATUS', message: null })}
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {operationProgress && (
        <div className="gallery-banner info">
          <span>
            ⏳ Moving {operationProgress.current} / {operationProgress.total}
            {operationProgress.fileName ? ` — ${operationProgress.fileName}` : '…'}
          </span>
        </div>
      )}

      <div className="gallery-status">
        🖼 Showing {filteredFiles.length} of {files.length} file{files.length !== 1 ? 's' : ''}
      </div>

      {filteredFiles.length === 0 ? (
        <div className="gallery-message">
          <p>No media files in this view.</p>
          {folderFilter !== 'all' && clipboardFiles.length > 0 && (
            <button
              className="btn btn-success btn-sm"
              style={{ marginTop: '14px' }}
              onClick={() => {
                const sepIdx = folderFilter.indexOf('::');
                const targetRootId = sepIdx !== -1 ? folderFilter.slice(0, sepIdx) : null;
                const relFolder = sepIdx !== -1 ? folderFilter.slice(sepIdx + 2) : folderFilter;
                const targetFolder =
                  relFolder === '(root)'
                    ? roots.find((r) => r.id === targetRootId)?.rootPath || rootPath
                    : folders.find((f) => f.folderKey === folderFilter)?.path;
                handlePasteFiles(targetFolder || null);
              }}
            >
              📥 Paste {clipboardFiles.length} Copied File{clipboardFiles.length > 1 ? 's' : ''} Here
            </button>
          )}
        </div>
      ) : (
        <VirtuosoGrid
          useWindowScroll
          totalCount={filteredFiles.length}
          overscan={400}
          components={{ List: GridList, Item: GridItem }}
          computeItemKey={(index) => filteredFiles[index]?.id || index}
          itemContent={(index) => {
            const entry = filteredFiles[index];
            if (!entry) return null;
            return (
              <Thumbnail
                entry={entry}
                isSelected={selectedIds.has(entry.id)}
                isFavorite={favorites.has(entry.id)}
                showCheckboxes={selectionMode || selectedIds.size > 0}
                tags={fileTags[entry.id] || []}
                onToggleSelect={(id, e) => handleSelectWithModifiers(id, e)}
                onToggleFavorite={handleToggleFavorite}
                onShowInfo={setInfoEntry}
                onOpenExternal={handleOpenInDefaultApp}
                onDragStartEntry={handleDragStartEntry}
                onClick={handleThumbnailClick}
              />
            );
          }}
        />
      )}

      {activePreviewEntry && (
        <Preview
          entry={activePreviewEntry}
          onClose={handleClose}
          onPrev={handlePrev}
          onNext={handleNext}
          onCopy={() => handleCopyToClipboard([activePreviewEntry])}
          onShowInFolder={() => handleShowInFolder(activePreviewEntry)}
          onOpenExternal={() => handleOpenInDefaultApp(activePreviewEntry)}
          onDelete={() => handleDeleteFromPreview(activePreviewEntry)}
          current={previewIndex + 1}
          total={filteredFiles.length}
        />
      )}

      {infoEntry && (
        <FileInfo entry={infoEntry} onClose={() => setInfoEntry(null)} />
      )}

      <MoveConfirmModal />
    </>
  );
}
