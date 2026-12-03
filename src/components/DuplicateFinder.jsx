import { useState, useEffect } from 'react';
import { useGallery } from '../context/GalleryContext.jsx';
import { formatFileSize } from '../utils/constants.js';

export default function DuplicateFinder({ onClose }) {
  const { files, handleFindDuplicates, handleDeleteFiles } = useGallery();
  const [groups, setGroups] = useState([]);
  const [scanning, setScanning] = useState(true);

  useEffect(() => {
    let active = true;
    setScanning(true);
    handleFindDuplicates().then((res) => {
      if (active) {
        setGroups(res || []);
        setScanning(false);
      }
    });
    return () => {
      active = false;
    };
  }, [handleFindDuplicates]);

  const handleDeleteDuplicate = async (entry, groupHash) => {
    const ok = window.confirm(`Delete duplicate "${entry.name}"?`);
    if (!ok) return;

    const fullEntry = files.find((f) => f.id === entry.id) || entry;
    const deleted = await handleDeleteFiles([fullEntry]);
    if (!deleted) return;

    setGroups((prev) =>
      prev
        .map((g) =>
          g.hash === groupHash
            ? { ...g, files: g.files.filter((f) => f.id !== entry.id) }
            : g,
        )
        .filter((g) => g.files.length > 1),
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>🔍 Duplicate Finder (SHA-256)</h3>
          <button className="btn-icon" onClick={onClose} title="Close">
            ✕
          </button>
        </div>

        <div className="modal-body duplicate-body">
          {scanning ? (
            <p className="gallery-message" style={{ padding: '30px 0' }}>
              ⏳ Hashing files to find exact duplicates…
            </p>
          ) : groups.length === 0 ? (
            <p className="gallery-message" style={{ padding: '30px 0' }}>
              ✅ No duplicate files found!
            </p>
          ) : (
            groups.map((group) => (
              <div key={group.hash} className="duplicate-group">
                <div className="duplicate-group-header">
                  <span>
                    {group.files.length} identical copies · {formatFileSize(group.size)} each
                  </span>
                  <code className="hash-badge">{group.hash.slice(0, 12)}…</code>
                </div>
                {group.files.map((item, idx) => (
                  <div key={item.id} className="duplicate-item">
                    <div className="duplicate-item-info">
                      <strong>{item.name}</strong>
                      <span className="duplicate-path">{item.path}</span>
                    </div>
                    {idx === 0 ? (
                      <span className="keep-badge">Original (Keep)</span>
                    ) : (
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteDuplicate(item, group.hash)}
                      >
                        🗑 Delete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
