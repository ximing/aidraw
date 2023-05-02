import { describe, it, expect, beforeEach } from 'vitest';
import { buildMenu, normalizeMenuTarget } from './contextMenuModel';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';

let api: EditorStoreApi;
beforeEach(() => {
  api = createEditorStore(); // 每用例新 store 实例（替代原单例复位）
});

describe('normalizeMenuTarget', () => {
  it('右键锚点 → 所属节点的节点菜单', () => {
    expect(normalizeMenuTarget({ kind: 'anchor', nodeId: 'n1', anchor: 'right' }, null))
      .toEqual({ kind: 'node', id: 'n1' });
  });
  it('右键 resize/rotate handle → 当前选中节点的节点菜单；无选中归画布', () => {
    expect(normalizeMenuTarget({ kind: 'handle', handle: 'se' }, 'n1'))
      .toEqual({ kind: 'node', id: 'n1' });
    expect(normalizeMenuTarget({ kind: 'rotateHandle' }, 'n2'))
      .toEqual({ kind: 'node', id: 'n2' });
    expect(normalizeMenuTarget({ kind: 'handle', handle: 'se' }, null))
      .toEqual({ kind: 'canvas' });
  });
  it('waypoint/段中点/端点 → 所属边；节点/边/画布原样通过', () => {
    expect(normalizeMenuTarget({ kind: 'waypoint', edgeId: 'e1', index: 0 }, null))
      .toEqual({ kind: 'edge', id: 'e1' });
    expect(normalizeMenuTarget({ kind: 'edgeMid', edgeId: 'e1', index: 1 }, null))
      .toEqual({ kind: 'edge', id: 'e1' });
    expect(normalizeMenuTarget({ kind: 'edgeEndpoint', edgeId: 'e1', end: 'source' }, null))
      .toEqual({ kind: 'edge', id: 'e1' });
    expect(normalizeMenuTarget({ kind: 'node', id: 'n9' }, null)).toEqual({ kind: 'node', id: 'n9' });
    expect(normalizeMenuTarget({ kind: 'canvas' }, null)).toEqual({ kind: 'canvas' });
  });
});

describe('buildMenu', () => {
  it('节点菜单含层级与组合项', () => {
    const items = buildMenu(api, { kind: 'node', canPaste: true, isGrouped: true, multiCount: 2 });
    const ids = items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['copy', 'paste', 'delete', 'ungroup', 'zorder', 'align']));
  });
  it('未组合不显示取消组合', () => {
    expect(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }).map((i) => i.id)).not.toContain('ungroup');
  });
  it('边菜单含线型子菜单', () => {
    const z = buildMenu(api, { kind: 'edge', canPaste: false, isGrouped: false, multiCount: 0 });
    expect(z.find((i) => i.id === 'lineStyle')?.children?.length).toBe(3);
  });
  it('无剪贴板时粘贴禁用', () => {
    const items = buildMenu(api, { kind: 'canvas', canPaste: false, isGrouped: false, multiCount: 0 });
    expect(items.find((i) => i.id === 'paste')?.disabled).toBe(true);
    expect(buildMenu(api, { kind: 'canvas', canPaste: true, isGrouped: false, multiCount: 0 })
      .find((i) => i.id === 'paste')?.disabled).toBeFalsy();
  });
  it('层级子菜单含四项', () => {
    const items = buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 });
    const z = items.find((i) => i.id === 'zorder');
    expect(z?.children?.map((c) => c.id)).toEqual(['front', 'forward', 'backward', 'back']);
    expect(z?.children?.map((c) => c.label)).toEqual(['置顶', '上移一层', '下移一层', '置底']);
  });
  it('单选不显示组合与对齐', () => {
    const ids = buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }).map((i) => i.id);
    expect(ids).not.toContain('group');
    expect(ids).not.toContain('align');
  });
  it('画布菜单含粘贴与全选', () => {
    const ids = buildMenu(api, { kind: 'canvas', canPaste: true, isGrouped: false, multiCount: 0 }).map((i) => i.id);
    expect(ids).toEqual(['paste', 'selectAll']);
  });
  it('分布项在选中 <3 节点时禁用，>=3 可用', () => {
    const dist2 = buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 2 })
      .find((i) => i.id === 'align')?.children?.filter((c) => c.id.startsWith('distribute-'));
    expect(dist2?.map((c) => c.disabled)).toEqual([true, true]);
    const dist3 = buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 3 })
      .find((i) => i.id === 'align')?.children?.filter((c) => c.id.startsWith('distribute-'));
    expect(dist3?.map((c) => c.disabled ?? false)).toEqual([false, false]);
  });
});
