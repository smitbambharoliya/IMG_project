const path = require('path');
const fs = require('fs');

const PROTECTED_WRITE_SEGMENTS = new Set([
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'appdata',
  '$recycle.bin',
  'system volume information',
  'recovery',
]);

const PROTECTED_READ_SEGMENTS = new Set([
  'windows',
  '$recycle.bin',
  'system volume information',
  'recovery',
]);

function isDriveRoot(normalizedPath) {
  const parsed = path.parse(normalizedPath);
  return parsed.root.toLowerCase() === normalizedPath.toLowerCase();
}

function containsProtectedSegment(normalizedPath, blockedSet) {
  const parts = normalizedPath
    .split(/[/\\]+/)
    .filter(Boolean)
    .map((p) => p.toLowerCase());

  for (const part of parts) {
    if (blockedSet.has(part)) return part;
  }
  return null;
}

/**
 * Validates that a file/folder path is absolute, normalized, free of ".."
 * traversal, optionally exists on disk, and does not target blocked Windows
 * system directories.
 *
 * @param {string} inputPath
 * @param {{ mustExist?: boolean, allowWrite?: boolean, allowDriveRoot?: boolean }} options
 * @returns {string} normalized absolute path
 */
function validatePath(
  inputPath,
  { mustExist = true, allowWrite = false, allowDriveRoot = false } = {},
) {
  if (typeof inputPath !== 'string' || !inputPath.trim()) {
    throw new Error('Invalid path: path must be a non-empty string.');
  }
  if (inputPath.includes('\0')) {
    throw new Error('Invalid path: null bytes are not allowed.');
  }

  const rawSegments = inputPath.split(/[/\\]/);
  if (rawSegments.includes('..')) {
    throw new Error('Invalid path: ".." traversal is not allowed.');
  }

  if (!path.isAbsolute(inputPath)) {
    throw new Error('Invalid path: path must be absolute.');
  }

  const normalized = path.resolve(path.normalize(inputPath));

  if (!allowDriveRoot && isDriveRoot(normalized)) {
    throw new Error(`Operation blocked on drive root: ${normalized}`);
  }

  const blockedSet = allowWrite ? PROTECTED_WRITE_SEGMENTS : PROTECTED_READ_SEGMENTS;
  const blockedSegment = containsProtectedSegment(normalized, blockedSet);
  if (blockedSegment) {
    throw new Error(
      `Access blocked inside protected system folder (${blockedSegment}): ${normalized}`,
    );
  }

  if (mustExist && !fs.existsSync(normalized)) {
    throw new Error(`Path does not exist: ${normalized}`);
  }

  return normalized;
}

function validateReadPath(inputPath, { allowDriveRoot = true } = {}) {
  return validatePath(inputPath, {
    mustExist: true,
    allowWrite: false,
    allowDriveRoot,
  });
}

function validateWritePath(inputPath, { mustExist = true } = {}) {
  return validatePath(inputPath, {
    mustExist,
    allowWrite: true,
    allowDriveRoot: false,
  });
}

module.exports = {
  validatePath,
  validateReadPath,
  validateWritePath,
  isDriveRoot,
};
