export const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tiff', '.tif'];

export const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv', '.wmv', '.flv'];

export const ALL_SUPPORTED_EXTENSIONS = [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS];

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
};

export const isImage = (name) => {
  const ext = '.' + name.split('.').pop().toLowerCase();
  return IMAGE_EXTENSIONS.includes(ext);
};

export const isVideo = (name) => {
  const ext = '.' + name.split('.').pop().toLowerCase();
  return VIDEO_EXTENSIONS.includes(ext);
};

export const getFileType = (name) => {
  if (isImage(name)) return FILE_TYPE.IMAGE;
  if (isVideo(name)) return FILE_TYPE.VIDEO;
  return null;
};

export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
};
