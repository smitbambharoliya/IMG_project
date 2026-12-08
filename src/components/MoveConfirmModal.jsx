import { useState } from 'react';
import { useGallery } from '../context/GalleryContext.jsx';

export default function MoveConfirmModal() {
  const { pendingMove, confirmMoveFiles, cancelPendingMove } = useGallery();
  const [conflictMode, setConflictMode] = useState('keepBoth');

  if (!pendingMove) return null;

  const { entries, destDir, destFolderName, conflicts } = pendingMove;

  return (
    <div className="modal-overlay" onClick={cancelPendingMove}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>✂ Confirm Move</h3>
          <button className="btn-icon" onClick={cancelPendingMove} title="Cancel">
            ✕
          </button>
        </div>

        <div className="modal-body">
          <p className="info-value">
            Move <strong>{entries.length}</strong> file{entries.length > 1 ? 's' : ''} to{' '}
            <strong>📂 {destFolderName}</strong>?
          </p>
          <code className="info-path">{destDir}</code>

          {conflicts.length > 0 && (
            <div className="conflict-box">
              <p className="conflict-title">
                ⚠️ {conflicts.length} file{conflicts.length > 1 ? 's' : ''} already exist in this
                folder:
              </p>
              <ul className="conflict-list">
                {conflicts.slice(0, 5).map((c) => (
                  <li key={c.srcPath}>{c.fileName}</li>
                ))}
                {conflicts.length > 5 && <li>…and {conflicts.length - 5} more</li>}
              </ul>

              <div className="conflict-options">
                <label>
                  <input
                    type="radio"
                    name="conflictMode"
                    value="replace"
                    checked={conflictMode === 'replace'}
                    onChange={() => setConflictMode('replace')}
                  />
                  Replace existing files
                </label>
                <label>
                  <input
                    type="radio"
                    name="conflictMode"
                    value="skip"
                    checked={conflictMode === 'skip'}
                    onChange={() => setConflictMode('skip')}
                  />
                  Skip conflicting files
                </label>
                <label>
                  <input
                    type="radio"
                    name="conflictMode"
                    value="keepBoth"
                    checked={conflictMode === 'keepBoth'}
                    onChange={() => setConflictMode('keepBoth')}
                  />
                  Keep both (rename new file)
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary btn-sm" onClick={cancelPendingMove}>
            Cancel
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => confirmMoveFiles(conflictMode)}
          >
            Confirm Move
          </button>
        </div>
      </div>
    </div>
  );
}
