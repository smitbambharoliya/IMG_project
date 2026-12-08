import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

const pdfThumbCache = new Map();

export async function loadPdfDocument(source) {
  if (typeof source === 'string') {
    const task = pdfjsLib.getDocument({ url: source });
    return task.promise;
  }
  const buffer = await source.arrayBuffer();
  const task = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  return task.promise;
}

export async function renderPdfFirstPageThumbnail(cacheKey, source, targetWidth = 300) {
  if (pdfThumbCache.has(cacheKey)) {
    return pdfThumbCache.get(cacheKey);
  }

  const pdfDoc = await loadPdfDocument(source);
  const page = await pdfDoc.getPage(1);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = targetWidth / baseViewport.width;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  pdfThumbCache.set(cacheKey, dataUrl);
  await pdfDoc.destroy();
  return dataUrl;
}
