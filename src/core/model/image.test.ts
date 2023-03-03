import { describe, it, expect } from 'vitest';
import { fileToImageNode, insertImageSteps, IMAGE_MAX_BYTES, IMAGE_MAX_SIDE } from './image';
import { createNode } from './factories';

const fakeReader = (url: string) => async () => url;
describe('fileToImageNode', () => {
  it('生成 image 节点,dataUrl 入 model', async () => {
    const n = await fileToImageNode({ type: 'image/png', size: 1000 }, fakeReader('data:image/png;base64,AAA'), 10, 20, 'n1');
    expect(n.type).toBe('image');
    expect(n.image?.dataUrl).toBe('data:image/png;base64,AAA');
  });
  it('拒绝非图片', () => expect(fileToImageNode({ type: 'text/plain', size: 1 }, fakeReader(''), 0, 0)).rejects.toThrow('图片'));
  it('拒绝超 2MB', () => expect(fileToImageNode({ type: 'image/png', size: IMAGE_MAX_BYTES + 1 }, fakeReader(''), 0, 0)).rejects.toThrow('2MB'));

  it('守卫在读取文件之前：非法文件不触发 readAsDataURL', async () => {
    let called = 0;
    const reader = async () => {
      called += 1;
      return '';
    };
    await expect(fileToImageNode({ type: 'text/plain', size: 1 }, reader, 0, 0)).rejects.toThrow('图片');
    await expect(fileToImageNode({ type: 'image/png', size: IMAGE_MAX_BYTES + 1 }, reader, 0, 0)).rejects.toThrow('2MB');
    expect(called).toBe(0);
  });

  it('恰好 2MB 放行', async () => {
    const probe = async () => ({ width: 10, height: 10 });
    const n = await fileToImageNode({ type: 'image/png', size: IMAGE_MAX_BYTES }, fakeReader('data:x'), 0, 0, 'nb', probe);
    expect(n.type).toBe('image');
  });
});

describe('尺寸换算（注入 probeSize 固定值）', () => {
  const probe = (width: number, height: number) => async () => ({ width, height });

  it('最长边超过 300 时等比缩小', async () => {
    const n = await fileToImageNode({ type: 'image/png', size: 100 }, fakeReader('data:x'), 10, 20, 'n2', probe(600, 400));
    expect([n.width, n.height]).toEqual([300, 200]);
    expect(n.image?.naturalWidth).toBe(600);
    expect(n.image?.naturalHeight).toBe(400);
    expect([n.x, n.y]).toEqual([10, 20]);
  });

  it('最长边不超过 300 时保持原始尺寸', async () => {
    const n = await fileToImageNode({ type: 'image/png', size: 100 }, fakeReader('data:x'), 0, 0, 'n3', probe(200, 120));
    expect([n.width, n.height]).toEqual([200, 120]);
  });

  it('竖图以高为最长边缩放', async () => {
    const n = await fileToImageNode({ type: 'image/png', size: 100 }, fakeReader('data:x'), 0, 0, 'n4', probe(100, 900));
    expect([n.width, n.height]).toEqual([33, 300]);
  });

  it('节点 JSON 序列化往返无损', async () => {
    const n = await fileToImageNode({ type: 'image/png', size: 100 }, fakeReader('data:image/png;base64,AAA'), 1, 2, 'n5', probe(600, 400));
    expect(JSON.parse(JSON.stringify(n))).toEqual(n);
  });
});

function pngDataUrl(width: number, height: number): string {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0); // PNG signature
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width); // IHDR width（大端）
  view.setUint32(20, height); // IHDR height
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `data:image/png;base64,${btoa(bin)}`;
}

function gifDataUrl(width: number, height: number): string {
  const bytes = new Uint8Array(10);
  bytes.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0); // 'GIF89a'
  const view = new DataView(bytes.buffer);
  view.setUint16(6, width, true); // 小端
  view.setUint16(8, height, true);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `data:image/gif;base64,${btoa(bin)}`;
}

describe('默认 probeSize（纯 dataURL 头解析，无 DOM）', () => {
  it('解析 PNG 头获得 natural 尺寸', async () => {
    const n = await fileToImageNode({ type: 'image/png', size: 10 }, fakeReader(pngDataUrl(800, 600)), 0, 0, 'n6');
    expect(n.image?.naturalWidth).toBe(800);
    expect(n.image?.naturalHeight).toBe(600);
    expect([n.width, n.height]).toEqual([300, 225]);
  });

  it('解析 GIF 头获得 natural 尺寸', async () => {
    const n = await fileToImageNode({ type: 'image/gif', size: 10 }, fakeReader(gifDataUrl(64, 32)), 0, 0, 'n7');
    expect(n.image?.naturalWidth).toBe(64);
    expect(n.image?.naturalHeight).toBe(32);
    expect([n.width, n.height]).toEqual([64, 32]);
  });

  it('无法解析时退化为正方形上限尺寸', async () => {
    const n = await fileToImageNode({ type: 'image/png', size: 10 }, fakeReader('data:image/png;base64,AAA'), 0, 0, 'n8');
    expect([n.width, n.height]).toEqual([IMAGE_MAX_SIDE, IMAGE_MAX_SIDE]);
  });
});

describe('insertImageSteps', () => {
  it('复用 insertNode step 并选中新节点', () => {
    const node = createNode('image', 0, 0, 'n9');
    expect(insertImageSteps('p1', node)).toEqual([
      { kind: 'insertNode', pageId: 'p1', node },
      { kind: 'setSelection', selection: { nodeIds: ['n9'], edgeIds: [] } },
    ]);
  });
});
