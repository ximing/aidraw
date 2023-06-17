import { describe, it, expect } from 'vitest';
import { nodeDisplayName } from './nodename';
import { createNode } from './factories';

describe('nodeDisplayName', () => {
  it('用户重命名优先：node.name 非空时直接返回', () => {
    const n = { ...createNode('rect', 0, 0, 'n1'), name: '底板' };
    expect(nodeDisplayName(n)).toBe('底板');
  });

  it('text 节点：取首行文本', () => {
    const n = { ...createNode('text', 0, 0, 'n1'), text: '第一行\n第二行' };
    expect(nodeDisplayName(n)).toBe('第一行');
  });

  it('text 节点：首行超过 12 字符截断并补省略号', () => {
    const n = { ...createNode('text', 0, 0, 'n1'), text: '这是一段非常非常长的文本内容' };
    const name = nodeDisplayName(n);
    expect(name).toBe('这是一段非常非常长的文本…');
    expect(name.length).toBe(13); // 12 字 + …
  });

  it('text 节点：空 text / 首行为空白时兜底形状 label', () => {
    expect(nodeDisplayName(createNode('text', 0, 0, 'n1'))).toBe('文本');
    const blank = { ...createNode('text', 0, 0, 'n2'), text: '\n第二行' };
    expect(nodeDisplayName(blank)).toBe('文本');
  });

  it('非 text 节点：兜底注册表 label', () => {
    expect(nodeDisplayName(createNode('rect', 0, 0, 'n1'))).toBe('矩形');
    expect(nodeDisplayName(createNode('diamond', 0, 0, 'n2'))).toBe('菱形');
  });

  it('未注册 type：兜底 type 字符串本身（getShape 会抛错，必须绕开）', () => {
    const n = { ...createNode('rect', 0, 0, 'n1'), type: 'ghost-shape' };
    expect(nodeDisplayName(n)).toBe('ghost-shape');
  });
});
