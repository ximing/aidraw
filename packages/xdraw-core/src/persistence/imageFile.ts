/** 图片文件的 DOM 侧读取（persistence 是唯一允许接触 文件/Blob 的层；纯逻辑见 core/model/image.ts） */

/** FileReader → dataURL 字符串 */
export function readFileAsDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error('图片读取失败'));
    r.readAsDataURL(file);
  });
}

/** new Image() onload 探测 natural 尺寸（浏览器实现，覆盖 webp/svg 等全格式） */
export function probeImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = dataUrl;
  });
}
