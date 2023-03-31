import type { Page } from '../core/model/types';
import { EXPORT_BG, pageExportBBox, renderPageSVG } from './export';

// ---------- PNG 导出（SVG → Image → canvas → toBlob；浏览器环境） ----------

/** PNG 导出边长上限：超出时 canvas 栅格化会静默失败或 OOM，提前抛错提示降低 scale */
export const PNG_MAX_DIMENSION = 8192;

export async function renderPagePNG(page: Page, scale = 2): Promise<Blob> {
  const bb = pageExportBBox(page);
  const width = Math.max(1, Math.round(bb.width * scale));
  const height = Math.max(1, Math.round(bb.height * scale));
  if (width > PNG_MAX_DIMENSION || height > PNG_MAX_DIMENSION) {
    throw new Error(`导出图片超过最大尺寸 ${PNG_MAX_DIMENSION}px，请降低 scale`);
  }
  const svg = renderPageSVG(page);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('SVG rasterize failed'));
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    ctx.fillStyle = EXPORT_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas.toBlob failed'))), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
