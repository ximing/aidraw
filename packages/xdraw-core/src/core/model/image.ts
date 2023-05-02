import { createNode } from './factories';
import type { ShapeNode } from './types';
import type { Step } from '../state/transaction';

/** 图片文件大小上限：2MB（按文件字节数前置拒绝，避免读取大文件） */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** 插入图片的初始最长边（世界单位），超出则等比缩小 */
export const IMAGE_MAX_SIDE = 300;

export interface ImageFileInfo {
  type: string;
  size: number;
}
export type ProbeSize = (dataUrl: string) => Promise<{ width: number; height: number }>;

// ---------- 纯 dataURL 头解析（png/gif/jpeg/bmp），无 DOM ----------

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** 从 dataURL 解析图片原始尺寸；格式不识别或字节不足返回 null */
export function parseDataUrlSize(dataUrl: string): { width: number; height: number } | null {
  const m = /^data:image\/(png|gif|jpeg|jpg|bmp);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const bytes = base64ToBytes(m[2]);
  if (!bytes) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const format = m[1];
  if (format === 'png' && bytes.length >= 24) {
    // 8 字节签名 + 4 长度 + 4 "IHDR" 之后是宽/高（大端）
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (format === 'gif' && bytes.length >= 10) {
    return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (format === 'bmp' && bytes.length >= 26) {
    return { width: Math.abs(view.getInt32(18, true)), height: Math.abs(view.getInt32(22, true)) };
  }
  if ((format === 'jpeg' || format === 'jpg') && bytes.length >= 4) {
    // 扫描 SOF0-SOF15 标记段（排除 DHT/JPG/DAC），段内第 5/7 字节为高/宽（大端）
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: view.getUint16(i + 7), height: view.getUint16(i + 5) };
      }
      i += 2 + view.getUint16(i + 2);
    }
  }
  return null;
}

/** 默认 probeSize：纯头解析；无法解析（webp/svg 等）时退化为正方形上限尺寸 */
export const probeDataUrlSize: ProbeSize = (dataUrl) =>
  Promise.resolve(parseDataUrlSize(dataUrl) ?? { width: IMAGE_MAX_SIDE, height: IMAGE_MAX_SIDE });

/**
 * 图片文件 → image ShapeNode。
 * 守卫前置：非 image/* 或超 2MB 在 readAsDataURL 之前拒绝（抛中文错误信息）。
 * 宽高取 natural 尺寸等比缩放到最长边 IMAGE_MAX_SIDE；超出 natural 尺寸不放大。
 * probeSize 默认纯头解析；浏览器调用方应注入 new Image() 实现以覆盖全格式。
 */
export async function fileToImageNode(
  file: ImageFileInfo,
  readAsDataURL: (f: ImageFileInfo) => Promise<string>,
  x: number,
  y: number,
  id?: string,
  probeSize: ProbeSize = probeDataUrlSize,
): Promise<ShapeNode> {
  if (!file.type.startsWith('image/')) throw new Error(`只能插入图片文件（当前类型：${file.type || '未知'}）`);
  if (file.size > IMAGE_MAX_BYTES) throw new Error('图片大小超过 2MB 限制');
  const dataUrl = await readAsDataURL(file);
  const { width: naturalWidth, height: naturalHeight } = await probeSize(dataUrl);
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(naturalWidth, naturalHeight));
  const node = createNode('image', x, y, id);
  node.width = Math.max(1, Math.round(naturalWidth * scale));
  node.height = Math.max(1, Math.round(naturalHeight * scale));
  node.image = { dataUrl, naturalWidth, naturalHeight };
  return node;
}

/** 插入图片节点的 Transaction steps：复用 insertNode，并选中新节点 */
export function insertImageSteps(pageId: string, node: ShapeNode): Step[] {
  return [
    { kind: 'insertNode', pageId, node },
    { kind: 'setSelection', selection: { nodeIds: [node.id], edgeIds: [] } },
  ];
}
