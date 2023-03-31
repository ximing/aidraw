import { describe, it, expect } from 'vitest';
import { buildMenu } from './contextMenuModel';

describe('buildMenu', () => {
  it('节点菜单含层级与组合项', () => {
    const items = buildMenu({ kind: 'node', canPaste: true, isGrouped: true, multiCount: 2 });
    const ids = items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['copy', 'paste', 'delete', 'ungroup', 'zorder', 'align']));
  });
  it('未组合不显示取消组合', () => {
    expect(buildMenu({ kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }).map((i) => i.id)).not.toContain('ungroup');
  });
  it('边菜单含线型子菜单', () => {
    const z = buildMenu({ kind: 'edge', canPaste: false, isGrouped: false, multiCount: 0 });
    expect(z.find((i) => i.id === 'lineStyle')?.children?.length).toBe(3);
  });
  it('无剪贴板时粘贴禁用', () => {
    const items = buildMenu({ kind: 'canvas', canPaste: false, isGrouped: false, multiCount: 0 });
    expect(items.find((i) => i.id === 'paste')?.disabled).toBe(true);
    expect(buildMenu({ kind: 'canvas', canPaste: true, isGrouped: false, multiCount: 0 })
      .find((i) => i.id === 'paste')?.disabled).toBeFalsy();
  });
  it('层级子菜单含四项', () => {
    const items = buildMenu({ kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 });
    const z = items.find((i) => i.id === 'zorder');
    expect(z?.children?.map((c) => c.id)).toEqual(['front', 'forward', 'backward', 'back']);
    expect(z?.children?.map((c) => c.label)).toEqual(['置顶', '上移一层', '下移一层', '置底']);
  });
  it('单选不显示组合与对齐', () => {
    const ids = buildMenu({ kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }).map((i) => i.id);
    expect(ids).not.toContain('group');
    expect(ids).not.toContain('align');
  });
  it('画布菜单含粘贴与全选', () => {
    const ids = buildMenu({ kind: 'canvas', canPaste: true, isGrouped: false, multiCount: 0 }).map((i) => i.id);
    expect(ids).toEqual(['paste', 'selectAll']);
  });
  it('分布项在选中 <3 节点时禁用，>=3 可用', () => {
    const dist2 = buildMenu({ kind: 'node', canPaste: false, isGrouped: false, multiCount: 2 })
      .find((i) => i.id === 'align')?.children?.filter((c) => c.id.startsWith('distribute-'));
    expect(dist2?.map((c) => c.disabled)).toEqual([true, true]);
    const dist3 = buildMenu({ kind: 'node', canPaste: false, isGrouped: false, multiCount: 3 })
      .find((i) => i.id === 'align')?.children?.filter((c) => c.id.startsWith('distribute-'));
    expect(dist3?.map((c) => c.disabled ?? false)).toEqual([false, false]);
  });
});
