import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import scanner from '../shared/scanner.cjs';

const { scanSingleRoot, shouldSkipDirectory } = scanner;

describe('scanner', () => {
  let tempRoot;

  beforeAll(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'img-gallery-scan-'));
    fs.mkdirSync(path.join(tempRoot, 'Photos'));
    fs.mkdirSync(path.join(tempRoot, 'EmptyFolder'));
    fs.mkdirSync(path.join(tempRoot, 'Docs'));
    fs.mkdirSync(path.join(tempRoot, 'node_modules'));

    // Tiny image (< 10 KB) should be skipped
    fs.writeFileSync(path.join(tempRoot, 'Photos', 'tiny.jpg'), Buffer.alloc(1024));
    // Valid image (>= 10 KB)
    fs.writeFileSync(path.join(tempRoot, 'Photos', 'valid.jpg'), Buffer.alloc(12 * 1024));
    // Supported PDF & DOCX & MP3 & TXT & ZIP
    fs.writeFileSync(path.join(tempRoot, 'Docs', 'manual.pdf'), Buffer.from('%PDF-1.4'));
    fs.writeFileSync(path.join(tempRoot, 'Docs', 'slides.pptx'), Buffer.from('pptx'));
    fs.writeFileSync(path.join(tempRoot, 'Docs', 'song.mp3'), Buffer.from('mp3'));
    // Unsupported .exe should be skipped
    fs.writeFileSync(path.join(tempRoot, 'Docs', 'installer.exe'), Buffer.from('mz'));
    // File inside skipped folder node_modules should be ignored
    fs.writeFileSync(path.join(tempRoot, 'node_modules', 'ignored.jpg'), Buffer.alloc(20 * 1024));
  });

  afterAll(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('skips system and development directories', () => {
    expect(shouldSkipDirectory('Windows')).toBe(true);
    expect(shouldSkipDirectory('AppData')).toBe(true);
    expect(shouldSkipDirectory('Program Files')).toBe(true);
    expect(shouldSkipDirectory('node_modules')).toBe(true);
    expect(shouldSkipDirectory('$Recycle.Bin')).toBe(true);
    expect(shouldSkipDirectory('Vacation')).toBe(false);
  });

  it('scans supported media & document files while filtering tiny images and skipped dirs', async () => {
    const result = await scanSingleRoot(tempRoot);
    const names = result.files.map((f) => f.name).sort();
    const folderNames = result.folders.map((f) => f.name).sort();

    expect(names).toEqual(['manual.pdf', 'slides.pptx', 'song.mp3', 'valid.jpg']);
    expect(folderNames).toContain('EmptyFolder');
    expect(folderNames).not.toContain('node_modules');
  });

  it('supports incremental rescan via existingMap', async () => {
    const first = await scanSingleRoot(tempRoot);
    const existingMap = {};
    for (const f of first.files) {
      existingMap[f.path] = f.lastModified;
    }

    const second = await scanSingleRoot(tempRoot, { existingMap });
    expect(second.changedCount).toBe(0);
    expect(second.files.every((f) => f.isChanged === false)).toBe(true);
  });
});
