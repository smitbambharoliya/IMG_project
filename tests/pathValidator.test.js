import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import pathValidator from '../shared/pathValidator.cjs';

const { validateReadPath, validateWritePath, isDriveRoot } = pathValidator;

describe('pathValidator', () => {
  let tempDir;
  let sampleFile;

  beforeAll(() => {
    tempDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-test-pv-'));
    sampleFile = path.join(tempDir, 'photo.jpg');
    fs.writeFileSync(sampleFile, 'test');
  });

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('allows valid existing absolute file paths for read and write', () => {
    expect(validateReadPath(sampleFile)).toBe(path.resolve(sampleFile));
    expect(validateWritePath(sampleFile)).toBe(path.resolve(sampleFile));
  });

  it('rejects relative paths and path traversal', () => {
    expect(() => validateReadPath('photos/a.jpg')).toThrow(/absolute/i);
    expect(() => validateReadPath(`${tempDir}\\..\\secret.txt`)).toThrow(/\.\./);
    expect(() => validateReadPath('D:\\Photos\\..\\Windows\\win.ini')).toThrow(/\.\./);
  });

  it('rejects empty strings and null bytes', () => {
    expect(() => validateReadPath('')).toThrow();
    expect(() => validateReadPath('D:\\Photos\0evil.jpg')).toThrow(/null bytes/i);
  });

  it('rejects non-existent paths when mustExist is true', () => {
    expect(() => validateReadPath(path.join(tempDir, 'missing.jpg'))).toThrow(/does not exist/i);
  });

  it('blocks writing or deleting inside protected Windows directories', () => {
    expect(() =>
      validateWritePath('C:\\Windows\\System32\\notepad.exe', { mustExist: false }),
    ).toThrow(/protected system folder/i);
    expect(() =>
      validateWritePath('C:\\Program Files\\SomeApp\\file.jpg', { mustExist: false }),
    ).toThrow(/protected system folder/i);
    expect(() =>
      validateWritePath('C:\\Users\\Admin\\AppData\\Roaming\\file.jpg', { mustExist: false }),
    ).toThrow(/protected system folder/i);
  });

  it('blocks deleting or writing directly on a drive root', () => {
    expect(isDriveRoot('C:\\')).toBe(true);
    expect(() => validateWritePath('C:\\')).toThrow(/drive root/i);
  });
});
