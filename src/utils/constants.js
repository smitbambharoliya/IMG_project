export const IMAGE_EXTENSIONS = [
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
];
export const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv', '.wmv', '.flv'];
export const PDF_EXTENSIONS = ['.pdf'];
export const DOCUMENT_EXTENSIONS = ['.pptx', '.ppt', '.docx', '.doc', '.xlsx', '.xls', '.txt'];
export const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.flac'];
export const OTHER_EXTENSIONS = ['.zip', '.rar', '.7z'];

export const ALL_SUPPORTED_EXTENSIONS = [
  ...IMAGE_EXTENSIONS,
  ...VIDEO_EXTENSIONS,
  ...PDF_EXTENSIONS,
  ...DOCUMENT_EXTENSIONS,
  ...AUDIO_EXTENSIONS,
  ...OTHER_EXTENSIONS,
];

export const SORT_KEYS = {
  NAME_ASC: 'name-asc',
  NAME_DESC: 'name-desc',
  DATE_ASC: 'date-asc',
  DATE_DESC: 'date-desc',
  SIZE_ASC: 'size-asc',
  SIZE_DESC: 'size-desc',
};

export const FILE_TYPE = {
  IMAGE: 'image',
  VIDEO: 'video',
  PDF: 'pdf',
  DOCUMENT: 'document',
  AUDIO: 'audio',
  OTHER: 'other',
};

export const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: FILE_TYPE.IMAGE, label: 'Photos' },
  { key: FILE_TYPE.VIDEO, label: 'Videos' },
  { key: FILE_TYPE.PDF, label: 'PDFs' },
  { key: FILE_TYPE.DOCUMENT, label: 'Documents' },
  { key: FILE_TYPE.AUDIO, label: 'Music' },
  { key: FILE_TYPE.OTHER, label: 'Others' },
];

export const getFileType = (name) => {
  const ext = '.' + name.split('.').pop().toLowerCase();
  if (IMAGE_EXTENSIONS.includes(ext)) return FILE_TYPE.IMAGE;
  if (VIDEO_EXTENSIONS.includes(ext)) return FILE_TYPE.VIDEO;
  if (PDF_EXTENSIONS.includes(ext)) return FILE_TYPE.PDF;
  if (DOCUMENT_EXTENSIONS.includes(ext)) return FILE_TYPE.DOCUMENT;
  if (AUDIO_EXTENSIONS.includes(ext)) return FILE_TYPE.AUDIO;
  if (OTHER_EXTENSIONS.includes(ext)) return FILE_TYPE.OTHER;
  return null;
};

export const isImage = (name) => getFileType(name) === FILE_TYPE.IMAGE;
export const isVideo = (name) => getFileType(name) === FILE_TYPE.VIDEO;

export const getFileBadgeInfo = (ext, type) => {
  const lower = (ext || '').toLowerCase();
  if (lower === '.pdf' || type === FILE_TYPE.PDF)
    return { icon: '📕', label: 'PDF', color: '#e54545' };
  if (lower === '.pptx' || lower === '.ppt') return { icon: '📊', label: 'PPTX', color: '#d24726' };
  if (lower === '.docx' || lower === '.doc') return { icon: '📘', label: 'DOCX', color: '#2b579a' };
  if (lower === '.xlsx' || lower === '.xls') return { icon: '📗', label: 'XLSX', color: '#217346' };
  if (lower === '.txt') return { icon: '📃', label: 'TXT', color: '#8a8f98' };
  if (type === FILE_TYPE.AUDIO || lower === '.mp3')
    return { icon: '🎵', label: lower.replace('.', '').toUpperCase() || 'MP3', color: '#9b59b6' };
  if (lower === '.zip' || lower === '.rar' || lower === '.7z')
    return { icon: '🗜', label: lower.replace('.', '').toUpperCase(), color: '#e67e22' };
  return { icon: '📄', label: lower.replace('.', '').toUpperCase() || 'FILE', color: '#6c63ff' };
};

export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
};
