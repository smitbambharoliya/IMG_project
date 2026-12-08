import { useState } from 'react';
import { useGallery } from '../context/GalleryContext.jsx';

export default function TagManager({ targetIds, onClose }) {
  const {
    fileTags,
    albums,
    handleAddTag,
    handleRemoveTag,
    handleCreateAlbum,
    handleAddFilesToAlbum,
  } = useGallery();

  const [tagInput, setTagInput] = useState('');
  const [albumInput, setAlbumInput] = useState('');
  const [selectedAlbumId, setSelectedAlbumId] = useState(albums[0]?.id || '');

  const singleFileTags = targetIds.length === 1 ? fileTags[targetIds[0]] || [] : [];

  const submitTag = async (e) => {
    e.preventDefault();
    if (!tagInput.trim()) return;
    await handleAddTag(targetIds, tagInput);
    setTagInput('');
  };

  const submitCreateAlbum = async (e) => {
    e.preventDefault();
    if (!albumInput.trim()) return;
    const created = await handleCreateAlbum(albumInput);
    if (created) {
      await handleAddFilesToAlbum(created.id, targetIds);
      setSelectedAlbumId(created.id);
    }
    setAlbumInput('');
  };

  const submitAddToExistingAlbum = async () => {
    if (!selectedAlbumId) return;
    await handleAddFilesToAlbum(selectedAlbumId, targetIds);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            🏷 Tags &amp; Albums ({targetIds.length} file{targetIds.length > 1 ? 's' : ''})
          </h3>
          <button className="btn-icon" onClick={onClose} title="Close">
            ✕
          </button>
        </div>

        <div className="modal-body">
          {/* Add Tag */}
          <form onSubmit={submitTag} className="inline-form">
            <input
              type="text"
              className="toolbar-input"
              placeholder="Add tag (e.g. vacation, work)..."
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              + Add Tag
            </button>
          </form>

          {singleFileTags.length > 0 && (
            <div className="tag-list">
              {singleFileTags.map((tag) => (
                <span key={tag} className="tag-pill">
                  #{tag}
                  <button
                    type="button"
                    className="tag-remove"
                    onClick={() => handleRemoveTag(targetIds[0], tag)}
                    title="Remove tag"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}

          <hr className="modal-divider" />

          {/* Existing Album */}
          {albums.length > 0 && (
            <div className="inline-form">
              <select
                className="toolbar-select"
                style={{ flex: 1 }}
                value={selectedAlbumId}
                onChange={(e) => setSelectedAlbumId(e.target.value)}
              >
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    📚 {a.name} ({a.fileIds.length})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={submitAddToExistingAlbum}
              >
                Add to Album
              </button>
            </div>
          )}

          {/* Create Album */}
          <form onSubmit={submitCreateAlbum} className="inline-form">
            <input
              type="text"
              className="toolbar-input"
              placeholder="Or create new album..."
              value={albumInput}
              onChange={(e) => setAlbumInput(e.target.value)}
            />
            <button type="submit" className="btn btn-success btn-sm">
              + New Album
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
