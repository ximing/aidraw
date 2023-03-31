import { describe, it, expect } from 'vitest';
import { renderPagePNG, PNG_MAX_DIMENSION } from './png';
import { createNode, createPage } from '../core/model/factories';

describe('renderPagePNG 尺寸守卫', () => {
  it('导出边长超 PNG_MAX_DIMENSION 抛出明确错误（不静默失败）', async () => {
    const page = createPage('P1', 'p1');
    const big = createNode('rect', 0, 0, 'big');
    big.width = PNG_MAX_DIMENSION; // +PAD*2 后 scale=2 必超
    page.nodes = { big };
    page.nodeOrder = ['big'];
    await expect(renderPagePNG(page, 2)).rejects.toThrow(/8192/);
  });

  it('scale 放大导致超限同样报错', async () => {
    const page = createPage('P1', 'p1');
    const n = createNode('rect', 0, 0, 'n'); // 默认 120x80
    page.nodes = { n };
    page.nodeOrder = ['n'];
    await expect(renderPagePNG(page, 100)).rejects.toThrow(/8192/);
  });
});
