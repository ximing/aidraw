import { describe, it, expect, beforeEach } from 'vitest';
import { buildMenu, doDelete, doLock, doSelectAll, isSeparator, normalizeMenuTarget, type MenuEntry, type MenuItem } from './contextMenuModel';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';
import { createEdge, createNode } from '../core/model/factories';
import { currentPage } from '../core/state/initial';

let api: EditorStoreApi;
beforeEach(() => {
  api = createEditorStore(); // 每用例新 store 实例（替代原单例复位）
});

describe('doSelectAll', () => {
  it('全选排除 hidden 节点（v4）；边照常全选', () => {
    const s = api.getState();
    const pageId = s.state.meta.currentPageId;
    s.dispatch({
      steps: [
        { kind: 'insertNode', pageId, node: createNode('rect', 0, 0, 'n1') },
        { kind: 'insertNode', pageId, node: { ...createNode('rect', 200, 0, 'n2'), hidden: true } },
        { kind: 'insertEdge', pageId, edge: createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n1', anchor: 'left' }, 'e1') },
      ],
      label: '插入',
    });
    doSelectAll(api);
    expect(api.getState().state.selection).toEqual({ nodeIds: ['n1'], edgeIds: ['e1'] });
  });
});

/** 顶层条目 id 序列（separator 记为 '|'，便于断言分组位置） */
function topIds(items: MenuEntry[]): string[] {
  return items.map((e) => (isSeparator(e) ? '|' : e.id));
}

/** 仅普通项（滤掉 separator） */
function menuItems(items: MenuEntry[]): MenuItem[] {
  return items.filter((e): e is MenuItem => !isSeparator(e));
}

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
  it('快捷键提示列：有键盘绑定的项带 shortcut（与 resolveShortcut 一致），无绑定的项不带', () => {
    const node = menuItems(buildMenu(api, { kind: 'node', canPaste: true, isGrouped: true, multiCount: 2 }));
    const byId = new Map(node.map((i) => [i.id, i]));
    expect(byId.get('copy')?.shortcut).toBe('⌘C');
    expect(byId.get('paste')?.shortcut).toBe('⌘V');
    expect(byId.get('delete')?.shortcut).toBe('⌫');
    expect(byId.get('group')?.shortcut).toBe('⌘G');
    expect(byId.get('ungroup')?.shortcut).toBe('⌘⇧G');
    // 无键盘绑定的项不显示提示
    expect(byId.get('lock')?.shortcut).toBeUndefined();
    expect(byId.get('zorder')?.shortcut).toBeUndefined();
    const canvas = menuItems(buildMenu(api, { kind: 'canvas', canPaste: false, isGrouped: false, multiCount: 0 }));
    expect(canvas.find((i) => i.id === 'selectAll')?.shortcut).toBe('⌘A');
  });

  it('节点菜单含层级与组合项', () => {
    const items = menuItems(buildMenu(api, { kind: 'node', canPaste: true, isGrouped: true, multiCount: 2 }));
    const ids = items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['copy', 'paste', 'delete', 'ungroup', 'zorder', 'align']));
  });
  it('未组合不显示取消组合', () => {
    expect(topIds(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }))).not.toContain('ungroup');
  });
  it('边菜单含线型子菜单', () => {
    const z = menuItems(buildMenu(api, { kind: 'edge', canPaste: false, isGrouped: false, multiCount: 0 }));
    expect(z.find((i) => i.id === 'lineStyle')?.children?.length).toBe(3);
  });
  it('无剪贴板时粘贴禁用', () => {
    const items = menuItems(buildMenu(api, { kind: 'canvas', canPaste: false, isGrouped: false, multiCount: 0 }));
    expect(items.find((i) => i.id === 'paste')?.disabled).toBe(true);
    expect(menuItems(buildMenu(api, { kind: 'canvas', canPaste: true, isGrouped: false, multiCount: 0 }))
      .find((i) => i.id === 'paste')?.disabled).toBeFalsy();
  });
  it('层级子菜单含四项', () => {
    const items = menuItems(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }));
    const z = items.find((i) => i.id === 'zorder');
    expect(z?.children?.map((c) => c.id)).toEqual(['front', 'forward', 'backward', 'back']);
    expect(z?.children?.map((c) => c.label)).toEqual(['置顶', '上移一层', '下移一层', '置底']);
  });
  it('单选不显示组合与对齐', () => {
    const ids = topIds(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }));
    expect(ids).not.toContain('group');
    expect(ids).not.toContain('align');
  });
  it('画布菜单含粘贴与全选（无分隔线）', () => {
    const ids = topIds(buildMenu(api, { kind: 'canvas', canPaste: true, isGrouped: false, multiCount: 0 }));
    expect(ids).toEqual(['paste', 'selectAll']);
  });
  it('分布项在选中 <3 节点时禁用，>=3 可用', () => {
    const dist2 = menuItems(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 2 }))
      .find((i) => i.id === 'align')?.children?.filter((c) => c.id.startsWith('distribute-'));
    expect(dist2?.map((c) => c.disabled)).toEqual([true, true]);
    const dist3 = menuItems(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 3 }))
      .find((i) => i.id === 'align')?.children?.filter((c) => c.id.startsWith('distribute-'));
    expect(dist3?.map((c) => c.disabled ?? false)).toEqual([false, false]);
  });
});

describe('buildMenu 分隔线（v0.6 M4）', () => {
  it('节点菜单：复制/粘贴 | 组织项 | 锁定 | 删除', () => {
    const s = api.getState();
    s.dispatch({
      steps: [
        { kind: 'insertNode', pageId: s.state.meta.currentPageId, node: createNode('rect', 0, 0, 'n1') },
        { kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } },
      ],
      addToHistory: false,
    });
    const ids = topIds(buildMenu(api, { kind: 'node', canPaste: true, isGrouped: false, multiCount: 1 }));
    expect(ids).toEqual(['copy', 'paste', '|', 'zorder', '|', 'lock', '|', 'delete']);
  });
  it('边菜单：线型组与删除之间一条分隔线', () => {
    const ids = topIds(buildMenu(api, { kind: 'edge', canPaste: false, isGrouped: false, multiCount: 0 }));
    expect(ids).toEqual(['addLabel', 'lineStyle', '|', 'delete']);
  });
  it('多选节点菜单：组织组（组合/层级/对齐）不内插分隔线', () => {
    const ids = topIds(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 2 }));
    expect(ids).toEqual(['copy', 'paste', '|', 'group', 'zorder', 'align', '|', 'delete']);
  });
});

describe('锁定/解锁菜单与动作', () => {
  const insertAndSelect = (nodes: { id: string; locked?: boolean; groupId?: string }[]) => {
    const s = api.getState();
    const pageId = s.state.meta.currentPageId;
    s.dispatch({
      steps: [
        ...nodes.map((n) => ({
          kind: 'insertNode' as const,
          pageId,
          node: { ...createNode('rect', 0, 0, n.id), locked: n.locked ?? false, groupId: n.groupId ?? null },
        })),
        { kind: 'setSelection', selection: { nodeIds: nodes.map((n) => n.id), edgeIds: [] } },
      ],
      label: '插入',
    });
  };
  const pageNodes = () => currentPage(api.getState().state).nodes;

  it('选区含未锁节点显示「锁定」，含已锁节点显示「解锁」', () => {
    insertAndSelect([{ id: 'n1' }]);
    let ids = topIds(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }));
    expect(ids).toContain('lock');
    expect(ids).not.toContain('unlock');

    insertAndSelect([{ id: 'n1', locked: true }]);
    ids = topIds(buildMenu(api, { kind: 'node', canPaste: false, isGrouped: false, multiCount: 1 }));
    expect(ids).not.toContain('lock');
    expect(ids).toContain('unlock');
  });

  it('doLock(true) 锁定选区，单条历史 label 锁定；doLock(false) 解锁', () => {
    insertAndSelect([{ id: 'n1' }, { id: 'n2' }]);
    const pastLen = api.getState().past.length;
    doLock(api, true);
    expect(pageNodes()['n1']!.locked).toBe(true);
    expect(pageNodes()['n2']!.locked).toBe(true);
    expect(api.getState().past[pastLen]!.label).toBe('锁定');
    doLock(api, false);
    expect(pageNodes()['n1']!.locked).toBe(false);
    expect(api.getState().past[pastLen + 1]!.label).toBe('解锁');
  });

  it('组锁定：选中任一成员 → 全组成员锁定', () => {
    insertAndSelect([{ id: 'n1', groupId: 'g' }]);
    // 手工补一个同组未选中成员
    const s = api.getState();
    s.dispatch({
      steps: [{ kind: 'insertNode', pageId: s.state.meta.currentPageId, node: { ...createNode('rect', 50, 0, 'n9'), groupId: 'g' } }],
      addToHistory: false,
    });
    doLock(api, true);
    expect(pageNodes()['n9']!.locked).toBe(true);
  });

  it('doDelete 只删未锁节点', () => {
    insertAndSelect([{ id: 'n1', locked: true }, { id: 'n2' }]);
    doDelete(api);
    expect(pageNodes()['n1']).toBeDefined();
    expect(pageNodes()['n2']).toBeUndefined();
  });
});
