import { useState } from 'react';
import { useGallery } from '../context/GalleryContext.jsx';
import { CATEGORIES, SORT_KEYS } from '../utils/constants.js';
import TagManager from './TagManager.jsx';
import DuplicateFinder from './DuplicateFinder.jsx';

export default function Toolbar() {
  const {
    files,
    filteredFiles,
    categoryCounts,
    selectedIds,
    selectionMode,
    clipboardFiles,
    clipboardMode,
    searchQuery,
    typeFilter,
    sizeFilter,
    dateFilter,
    folderFilter,
    tagFilter,
    albumFilter,
    favoritesOnly,
    sortBy,
    availableExtensions,
    availableFolders,
    availableTags,
    albums,
    handleDeleteFiles,
    handleCopyToClipboard,
    handlePasteFiles,
    clearSelection,
    dispatch,
  } = useGallery();

  const [showTagModal, setShowTagModal] = useState(false);
  const [showDuplicatesModal, setShowDuplicatesModal] = useState(false);

  if (files.length === 0) return null;

  const hasActiveFilters =
    searchQuery !== '' ||
    typeFilter !== 'all' ||
    sizeFilter !== 'all' ||
    dateFilter !== 'all' ||
    folderFilter !== 'all' ||
    tagFilter !== 'all' ||
    albumFilter !== 'all' ||
    favoritesOnly;

  const handleSelectAll = () => {
    dispatch({ type: 'SELECT_ALL', ids: filteredFiles.map((f) => f.id) });
  };

  const handleCopySelected = () => {
    const selected = files.filter((f) => selectedIds.has(f.id));
    handleCopyToClipboard(selected, 'copy');
  };

  const handleCutSelected = () => {
    const selected = files.filter((f) => selectedIds.has(f.id));
    handleCopyToClipboard(selected, 'move');
  };

  const handleDeleteSelected = async () => {
    const count = selectedIds.size;
    if (count === 0) return;
    const ok = window.confirm(`Delete ${count} selected file${count > 1 ? 's' : ''}?`);
    if (!ok) return;

    const toDelete = files.filter((f) => selectedIds.has(f.id));
    await handleDeleteFiles(toDelete);
  };

  return (
    <>
      <div className="toolbar">
        {/* Category Tabs */}
        <div className="category-tabs">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              className={`category-tab ${typeFilter === cat.key ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'SET_TYPE_FILTER', value: cat.key })}
            >
              {cat.label}
              <span className="category-count">{categoryCounts[cat.key] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="toolbar-row">
          {/* Search */}
          <div className="search-box">
            <input
              type="text"
              className="toolbar-input"
              placeholder="🔍 Search by file name..."
              value={searchQuery}
              onChange={(e) => dispatch({ type: 'SET_SEARCH', value: e.target.value })}
            />
            {searchQuery && (
              <button
                className="clear-search-btn"
                onClick={() => dispatch({ type: 'SET_SEARCH', value: '' })}
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          {/* Favorites Toggle */}
          <button
            className={`btn btn-sm ${favoritesOnly ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => dispatch({ type: 'TOGGLE_FAVORITES_ONLY' })}
            title="Show favorites only"
          >
            {favoritesOnly ? '★ Favorites' : '☆ Favorites'}
          </button>

          {/* Type Filter */}
          <select
            className="toolbar-select"
            value={typeFilter}
            onChange={(e) => dispatch({ type: 'SET_TYPE_FILTER', value: e.target.value })}
            title="Filter by type or extension"
          >
            <option value="all">All Types</option>
            <option value="image">Photos Only</option>
            <option value="video">Videos Only</option>
            <option value="pdf">PDFs Only</option>
            <option value="document">Documents Only</option>
            <option value="audio">Music Only</option>
            <option value="other">Others Only</option>
            {availableExtensions.map((ext) => (
              <option key={ext} value={ext}>
                {ext.toUpperCase()}
              </option>
            ))}
          </select>

          {/* Date Filter */}
          <select
            className="toolbar-select"
            value={dateFilter}
            onChange={(e) => dispatch({ type: 'SET_DATE_FILTER', value: e.target.value })}
            title="Filter by date"
          >
            <option value="all">Any Date</option>
            <option value="today">Last 24 Hours</option>
            <option value="week">Last 7 Days</option>
            <option value="month">Last 30 Days</option>
            <option value="year">Last Year</option>
          </select>

          {/* Size Filter */}
          <select
            className="toolbar-select"
            value={sizeFilter}
            onChange={(e) => dispatch({ type: 'SET_SIZE_FILTER', value: e.target.value })}
            title="Filter by size"
          >
            <option value="all">Any Size</option>
            <option value="small">&lt; 1 MB</option>
            <option value="medium">1 – 10 MB</option>
            <option value="large">&gt; 10 MB</option>
          </select>

          {/* Folder Filter */}
          {availableFolders.length > 1 && (
            <select
              className="toolbar-select"
              value={folderFilter}
              onChange={(e) => dispatch({ type: 'SET_FOLDER_FILTER', value: e.target.value })}
              title="Filter by folder"
            >
              <option value="all">All Folders</option>
              {availableFolders.map((folder) => (
                <option key={folder.key} value={folder.key}>
                  📁 {folder.label}
                </option>
              ))}
            </select>
          )}

          {/* Tag Filter */}
          {availableTags.length > 0 && (
            <select
              className="toolbar-select"
              value={tagFilter}
              onChange={(e) => dispatch({ type: 'SET_TAG_FILTER', value: e.target.value })}
              title="Filter by tag"
            >
              <option value="all">All Tags</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </select>
          )}

          {/* Album Filter */}
          {albums.length > 0 && (
            <select
              className="toolbar-select"
              value={albumFilter}
              onChange={(e) => dispatch({ type: 'SET_ALBUM_FILTER', value: e.target.value })}
              title="Filter by album"
            >
              <option value="all">All Albums</option>
              {albums.map((album) => (
                <option key={album.id} value={album.id}>
                  📚 {album.name}
                </option>
              ))}
            </select>
          )}

          {/* Sort */}
          <select
            className="toolbar-select"
            value={sortBy}
            onChange={(e) => dispatch({ type: 'SET_SORT', value: e.target.value })}
            title="Sort files"
          >
            <option value={SORT_KEYS.NAME_ASC}>Name (A → Z)</option>
            <option value={SORT_KEYS.NAME_DESC}>Name (Z → A)</option>
            <option value={SORT_KEYS.DATE_DESC}>Date (Newest)</option>
            <option value={SORT_KEYS.DATE_ASC}>Date (Oldest)</option>
            <option value={SORT_KEYS.SIZE_DESC}>Size (Largest)</option>
            <option value={SORT_KEYS.SIZE_ASC}>Size (Smallest)</option>
          </select>

          {hasActiveFilters && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => dispatch({ type: 'RESET_FILTERS' })}
            >
              Reset
            </button>
          )}
        </div>

        {/* Selection, Tags, Duplicates & Clipboard Bar */}
        <div className="toolbar-actions">
          <button
            className={`btn btn-sm ${selectionMode ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => dispatch({ type: 'TOGGLE_SELECTION_MODE' })}
            title="Click any image to select/deselect without opening preview"
          >
            {selectionMode ? '☑ Select Mode: ON' : '☐ Select Mode'}
          </button>

          <button className="btn btn-secondary btn-sm" onClick={handleSelectAll}>
            Select All ({filteredFiles.length})
          </button>

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setShowDuplicatesModal(true)}
          >
            🔍 Find Duplicates
          </button>

          {selectedIds.size > 0 && (
            <>
              <button className="btn btn-secondary btn-sm" onClick={clearSelection}>
                Clear ({selectedIds.size})
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowTagModal(true)}
              >
                🏷 Tag / Album ({selectedIds.size})
              </button>
              <button className="btn btn-primary btn-sm" onClick={handleCopySelected}>
                📋 Copy ({selectedIds.size})
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleCutSelected}>
                ✂ Cut ({selectedIds.size})
              </button>
              <button className="btn btn-danger btn-sm" onClick={handleDeleteSelected}>
                🗑 Delete Selected ({selectedIds.size})
              </button>
            </>
          )}

          {clipboardFiles.length > 0 && (
            <>
              <button className="btn btn-success btn-sm" onClick={() => handlePasteFiles()}>
                {clipboardMode === 'move'
                  ? `✂ Move ${clipboardFiles.length} File${clipboardFiles.length > 1 ? 's' : ''} Here`
                  : `📥 Paste ${clipboardFiles.length} File${clipboardFiles.length > 1 ? 's' : ''} Here`}
              </button>
              {clipboardMode === 'copy' && (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => handlePasteFiles(null, true)}
                  title="Choose any folder on any drive to paste into"
                >
                  📂 Paste Into…
                </button>
              )}
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => dispatch({ type: 'CLEAR_CLIPBOARD' })}
                title="Clear clipboard"
              >
                ✕ Clipboard
              </button>
            </>
          )}
        </div>
      </div>

      {showTagModal && selectedIds.size > 0 && (
        <TagManager
          targetIds={Array.from(selectedIds)}
          onClose={() => setShowTagModal(false)}
        />
      )}

      {showDuplicatesModal && (
        <DuplicateFinder onClose={() => setShowDuplicatesModal(false)} />
      )}
    </>
  );
}
