import { useMemo, useState } from 'react';
import { useGallery } from '../context/GalleryContext.jsx';

function buildRootTree(root, folders, files) {
  const rootFiles = files.filter((f) => f.rootId === root.id);
  const rootFolders = folders.filter((f) => f.rootId === root.id);

  const countsByFolder = new Map();
  for (const f of rootFiles) {
    const key = f.folder || '(root)';
    countsByFolder.set(key, (countsByFolder.get(key) || 0) + 1);
  }

  const rootFolderKey = `${root.id}::(root)`;
  const tree = {
    name: '(root)',
    relativePath: '(root)',
    folderKey: rootFolderKey,
    fullPath: root.rootPath,
    children: new Map(),
    count: countsByFolder.get('(root)') || 0,
    totalCount: rootFiles.length,
  };

  for (const folder of rootFolders) {
    const parts = folder.relativePath.split(/[/\\]/).filter(Boolean);
    let current = tree;
    let acc = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      acc = acc ? `${acc}\\${part}` : part;
      const rel = folder.relativePath.includes('/') ? acc.replace(/\\/g, '/') : acc;
      if (!current.children.has(part)) {
        current.children.set(part, {
          name: part,
          relativePath: rel,
          folderKey: `${root.id}::${rel}`,
          fullPath: i === parts.length - 1 ? folder.path : null,
          children: new Map(),
          count: 0,
        });
      }
      current = current.children.get(part);
      if (i === parts.length - 1) {
        current.fullPath = folder.path;
        current.relativePath = folder.relativePath;
        current.folderKey = folder.folderKey;
        current.count = countsByFolder.get(folder.relativePath) || 0;
      }
    }
  }

  return tree;
}

function TreeNode({ node, depth, activeFolder, clipboardCount, onSelect, onPaste }) {
  const [expanded, setExpanded] = useState(depth < 1);
  const children = Array.from(node.children.values()).sort((a, b) => a.name.localeCompare(b.name));
  const hasChildren = children.length > 0;
  const isActive = activeFolder === node.folderKey;

  return (
    <div>
      <div
        className={`tree-row ${isActive ? 'active' : ''} ${node.count === 0 ? 'empty' : ''}`}
        style={{ paddingLeft: `${12 + depth * 14}px` }}
        onClick={() => onSelect(node.folderKey)}
        title={node.fullPath || node.relativePath}
      >
        <span
          className="tree-arrow"
          onClick={(e) => {
            if (!hasChildren) return;
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          {hasChildren ? (expanded ? '▾' : '▸') : '•'}
        </span>
        <span className="tree-label">📁 {node.name}</span>
        <span className="tree-count">{node.count}</span>

        {clipboardCount > 0 && node.fullPath && (
          <button
            type="button"
            className="tree-paste-btn"
            title={`Paste ${clipboardCount} copied file(s) into ${node.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onPaste(node.fullPath);
            }}
          >
            📥
          </button>
        )}
      </div>

      {hasChildren && expanded && (
        <div>
          {children.map((child) => (
            <TreeNode
              key={child.folderKey}
              node={child}
              depth={depth + 1}
              activeFolder={activeFolder}
              clipboardCount={clipboardCount}
              onSelect={onSelect}
              onPaste={onPaste}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function FolderTree() {
  const {
    roots,
    files,
    folders,
    folderFilter,
    clipboardFiles,
    handlePasteFiles,
    handleRemoveRoot,
    dispatch,
  } = useGallery();

  const rootTrees = useMemo(
    () => roots.map((root) => ({ root, tree: buildRootTree(root, folders, files) })),
    [roots, folders, files],
  );

  if (roots.length === 0) return null;

  return (
    <aside className="folder-sidebar">
      <div className="sidebar-header">
        <span>📂 Drives &amp; Folders</span>
        <span className="tree-count">{roots.length}</span>
      </div>

      <div className="tree-list">
        <div
          className={`tree-row ${folderFilter === 'all' ? 'active' : ''}`}
          onClick={() => dispatch({ type: 'SET_FOLDER_FILTER', value: 'all' })}
        >
          <span className="tree-arrow">★</span>
          <span className="tree-label">All Media</span>
          <span className="tree-count">{files.length}</span>
        </div>

        {rootTrees.map(({ root, tree }) => {
          const children = Array.from(tree.children.values()).sort((a, b) =>
            a.name.localeCompare(b.name),
          );

          return (
            <div key={root.id} className="tree-root-group">
              <div
                className={`tree-row tree-root-header ${folderFilter === tree.folderKey ? 'active' : ''}`}
                onClick={() => dispatch({ type: 'SET_FOLDER_FILTER', value: tree.folderKey })}
                title={root.rootPath || root.folderName}
              >
                <span className="tree-arrow">💽</span>
                <span className="tree-label">{root.folderName}</span>
                <span className="tree-count">{tree.totalCount}</span>
                {clipboardFiles.length > 0 && root.rootPath && (
                  <button
                    type="button"
                    className="tree-paste-btn"
                    title={`Paste ${clipboardFiles.length} file(s) into ${root.folderName}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePasteFiles(root.rootPath);
                    }}
                  >
                    📥
                  </button>
                )}
                {roots.length > 1 && (
                  <button
                    type="button"
                    className="tree-remove-btn"
                    title={`Remove ${root.folderName} from view`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveRoot(root.id);
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>

              {children.map((node) => (
                <TreeNode
                  key={node.folderKey}
                  node={node}
                  depth={0}
                  activeFolder={folderFilter}
                  clipboardCount={clipboardFiles.length}
                  onSelect={(key) => dispatch({ type: 'SET_FOLDER_FILTER', value: key })}
                  onPaste={(destDir) => handlePasteFiles(destDir)}
                />
              ))}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
