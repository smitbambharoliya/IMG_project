import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  initDatabase,
  closeDatabase,
  upsertFiles,
  queryFiles,
  deleteFileByPath,
  toggleFavoriteRecord,
  addTagToFilesRecord,
  removeTagFromFileRecord,
  createAlbumRecord,
  addFilesToAlbumRecord,
  getAllMetadata,
} from '../server/db.js';

describe('SQLite db queries', () => {
  let tempDbDir;

  beforeAll(() => {
    tempDbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'img-gallery-db-'));
    initDatabase(tempDbDir);
    upsertFiles([
      {
        id: 'f1',
        name: 'beach.jpg',
        path: 'D:\\Photos\\beach.jpg',
        folder: 'Photos',
        type: 'image',
        ext: '.jpg',
        size: 50000,
        lastModified: 1000,
      },
      {
        id: 'f2',
        name: 'report.pdf',
        path: 'D:\\Docs\\report.pdf',
        folder: 'Docs',
        type: 'pdf',
        ext: '.pdf',
        size: 120000,
        lastModified: 3000,
      },
      {
        id: 'f3',
        name: 'clip.mp4',
        path: 'D:\\Videos\\clip.mp4',
        folder: 'Videos',
        type: 'video',
        ext: '.mp4',
        size: 900000,
        lastModified: 2000,
      },
    ]);
  });

  afterAll(() => {
    closeDatabase();
    fs.rmSync(tempDbDir, { recursive: true, force: true });
  });

  it('filters by search query, type, and supports pagination', () => {
    const all = queryFiles({ sort: 'name-asc', limit: 2, offset: 0 });
    expect(all.total).toBe(3);
    expect(all.files.map((f) => f.name)).toEqual(['beach.jpg', 'clip.mp4']);

    const pdfs = queryFiles({ type: 'pdf' });
    expect(pdfs.total).toBe(1);
    expect(pdfs.files[0].name).toBe('report.pdf');

    const searched = queryFiles({ search: 'beach' });
    expect(searched.total).toBe(1);
    expect(searched.files[0].id).toBe('f1');
  });

  it('manages favorites, tags, and albums', () => {
    toggleFavoriteRecord('f1', true);
    addTagToFilesRecord(['f1', 'f2'], 'Work');
    removeTagFromFileRecord('f2', 'Work');
    const album = createAlbumRecord('Trip');
    addFilesToAlbumRecord(album.id, ['f1', 'f3']);

    const meta = getAllMetadata();
    expect(meta.favorites).toEqual(['f1']);
    expect(meta.fileTags.f1).toEqual(['work']);
    expect(meta.fileTags.f2).toBeUndefined();
    expect(meta.albums[0].name).toBe('Trip');
    expect(meta.albums[0].fileIds.sort()).toEqual(['f1', 'f3']);
  });

  it('deletes file record by path', () => {
    deleteFileByPath('D:\\Videos\\clip.mp4');
    const remaining = queryFiles();
    expect(remaining.total).toBe(2);
  });
});
