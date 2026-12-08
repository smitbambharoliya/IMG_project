const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.bmp',
  '.webp',
  '.svg',
  '.ico',
  '.tiff',
  '.tif',
]);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv', '.wmv', '.flv']);
const PDF_EXTENSIONS = new Set(['.pdf']);
const DOCUMENT_EXTENSIONS = new Set(['.pptx', '.ppt', '.docx', '.doc', '.xlsx', '.xls', '.txt']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.flac']);
const OTHER_EXTENSIONS = new Set(['.zip', '.rar', '.7z']);

function getFileCategory(ext) {
  const lower = (ext || '').toLowerCase();
  if (IMAGE_EXTENSIONS.has(lower)) return 'image';
  if (VIDEO_EXTENSIONS.has(lower)) return 'video';
  if (PDF_EXTENSIONS.has(lower)) return 'pdf';
  if (DOCUMENT_EXTENSIONS.has(lower)) return 'document';
  if (AUDIO_EXTENSIONS.has(lower)) return 'audio';
  if (OTHER_EXTENSIONS.has(lower)) return 'other';
  return null;
}

module.exports = {
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  PDF_EXTENSIONS,
  DOCUMENT_EXTENSIONS,
  AUDIO_EXTENSIONS,
  OTHER_EXTENSIONS,
  getFileCategory,
};
