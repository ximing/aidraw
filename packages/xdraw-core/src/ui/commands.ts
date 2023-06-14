import type { EditorStoreApi } from '../store/editorStore';
import type { EditorConfig } from '../editor/context';
import { getInstanceRoot } from '../editor/activeInstance';
import { currentPage } from '../core/state/initial';
import { createNode, createPage } from '../core/model/factories';
import { getShape, listShapes } from '../core/shapes/registry';
import '../core/shapes/basic'; // 副作用导入：保证内置形状已注册
import '../core/shapes/flow';
import type { ShapeDef } from '../core/shapes/types';
import { GRID_SIZE, screenToWorld, type Point } from '../store/viewport';
import { exportJSON, renderPageSVG } from '../persistence/export';
import { renderPagePNG } from '../persistence/png';
import { insertImageFile } from '../canvas/insertImage';
import {
  ALIGN_ITEMS,
  doAlign,
  doCopy,
  doDelete,
  doDistribute,
  doGroup,
  doLock,
  doPaste,
  doReorder,
  doSelectAll,
} from './contextMenuModel';

/** 命令面板条目：纯注册结构，副作用在 run 闭包内（全部复用既有 dispatch 路径） */
export interface Command {
  id: string;
  title: string;
  keywords: string;
  /** 打开面板时按选区快照计算（如分布 <3 节点禁用）；disabled 命令不可执行 */
  disabled?: boolean;
  run(): void;
}

/** 子串不区分大小写匹配 title+keywords；title 命中的命令排在仅 keywords 命中之前，组内保持原序 */
export function filterCommands(cmds: Command[], query: string): Command[] {
  const q = query.trim().toLowerCase();
  if (q === '') return cmds;
  const titleHit: Command[] = [];
  const keywordHit: Command[] = [];
  for (const c of cmds) {
    if (c.title.toLowerCase().includes(q)) titleHit.push(c);
    else if (c.keywords.toLowerCase().includes(q)) keywordHit.push(c);
  }
  return [...titleHit, ...keywordHit];
}

// ---- 共享动作：TopBar 文件菜单 / PageTabs「+」/ 命令面板的唯一实现 ----

function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJSONFile(api: EditorStoreApi): void {
  const { state } = api.getState();
  download('diagram.json', new Blob([exportJSON(state.doc)], { type: 'application/json' }));
}

export function exportSVGFile(api: EditorStoreApi): void {
  const { state } = api.getState();
  download('diagram.svg', new Blob([renderPageSVG(currentPage(state))], { type: 'image/svg+xml' }));
}

export function exportPNGFile(api: EditorStoreApi): void {
  const { state } = api.getState();
  void renderPagePNG(currentPage(state))
    .then((blob) => download('diagram.png', blob))
    .catch((err: unknown) => window.alert(`导出 PNG 失败：${err instanceof Error ? err.message : String(err)}`));
}

/** 新建页面：与 PageTabs 原 addPage 相同的 addPage+setCurrentPage 组合 */
export function dispatchNewPage(api: EditorStoreApi): void {
  const store = api.getState();
  const page = createPage(`Page ${store.state.doc.pages.length + 1}`);
  store.dispatch({
    steps: [
      { kind: 'addPage', page },
      { kind: 'setCurrentPage', pageId: page.id },
    ],
    label: '新建页面',
  });
}

/** 视口中心的画布世界坐标：取 canvas 元素矩形中心；找不到（测试环境）退化为窗口中心。
 *  画布查询限定本编辑器根内（多实例正确）：portal 容器优先，实例注册表根兜底 */
function canvasCenterWorld(api: EditorStoreApi, portalContainer?: HTMLElement | null): Point {
  const { viewport } = api.getState();
  const rect = (
    portalContainer?.querySelector('[data-testid="canvas"]') ??
    getInstanceRoot(api)?.querySelector('[data-testid="canvas"]')
  )?.getBoundingClientRect();
  const sx = rect && rect.width > 0 ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const sy = rect && rect.height > 0 ? rect.top + rect.height / 2 : window.innerHeight / 2;
  return screenToWorld(viewport, sx, sy);
}

/** 与 Canvas.onDrop 同一形状插入路径：默认尺寸、中心落点、网格吸附（GRID_SIZE=10）、插入后选中 */
function insertShapeAtCenter(api: EditorStoreApi, def: ShapeDef, portalContainer?: HTMLElement | null): void {
  const store = api.getState();
  const snap = (v: number) => (store.snapToGrid ? Math.round(v / GRID_SIZE) * GRID_SIZE : v);
  const w = canvasCenterWorld(api, portalContainer);
  const d = def.defaults;
  const node = createNode(def.type, snap(w.x - d.width / 2), snap(w.y - d.height / 2));
  store.dispatch({
    steps: [
      { kind: 'insertNode', pageId: store.state.meta.currentPageId, node },
      { kind: 'setSelection', selection: { nodeIds: [node.id], edgeIds: [] } },
    ],
    label: `插入${def.label}`,
  });
}

/** 与命令面板 insert:text 同效：画布中心插入文本节点（ToolRail 文本按钮入口） */
export function insertTextAtCenter(api: EditorStoreApi, portalContainer?: HTMLElement | null): void {
  insertShapeAtCenter(api, getShape('text'), portalContainer);
}

/** image 节点必须带 dataUrl（同 ShapeLibrary 不出现在库中的原因）：走 insertImageFile 既有文件选择路径 */
function pickImageFile(api: EditorStoreApi): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void insertImageFile(api, file, undefined, true);
  };
  input.click();
}

const ZORDER_COMMANDS: { id: string; title: string; to: 'front' | 'back'; keywords: string }[] = [
  { id: 'zorder-front', title: '置顶', to: 'front', keywords: 'bring to front zorder 层级 置顶' },
  { id: 'zorder-back', title: '置底', to: 'back', keywords: 'send to back zorder 层级 置底' },
];

/** 全量命令注册：插入形状（注册表驱动，每形状一个）+ 编辑动作 + 导出 + 页面/画布开关；
 *  主题切换经 config.onThemeChange（theme 为打开面板时的当前主题快照） */
export function buildCommands(
  api: EditorStoreApi,
  config: EditorConfig = {},
  theme: 'light' | 'dark' = 'light',
  portalContainer?: HTMLElement | null,
): Command[] {
  // 面板打开时构建一次：禁用条件取此刻选区快照
  const selectedCount = api.getState().state.selection.nodeIds.length;
  const distributeDisabled = selectedCount < 3;
  const inserts: Command[] = listShapes().map((def) => ({
    id: `insert:${def.type}`,
    title: `插入${def.label}`,
    keywords: `${def.type} ${def.group} insert shape 插入`,
    run: def.type === 'image' ? () => pickImageFile(api) : () => insertShapeAtCenter(api, def, portalContainer),
  }));

  const actions: Command[] = [
    { id: 'undo', title: '撤销', keywords: 'undo ctrl+z 撤销', run: () => api.getState().undo() },
    { id: 'redo', title: '重做', keywords: 'redo ctrl+shift+z 重做', run: () => api.getState().redo() },
    { id: 'copy', title: '复制', keywords: 'copy ctrl+c 复制', run: () => doCopy(api) },
    { id: 'paste', title: '粘贴', keywords: 'paste ctrl+v 粘贴', run: () => doPaste(api) },
    { id: 'delete', title: '删除', keywords: 'delete remove backspace 删除', run: () => doDelete(api) },
    { id: 'select-all', title: '全选', keywords: 'select all ctrl+a 全选', run: () => doSelectAll(api) },
    { id: 'group', title: '组合', keywords: 'group ctrl+g 组合', run: () => doGroup(api) },
    { id: 'lock', title: '锁定', keywords: 'lock 锁定 固定', disabled: selectedCount === 0, run: () => doLock(api, true) },
    { id: 'unlock', title: '解锁', keywords: 'unlock 解锁 解除锁定', disabled: selectedCount === 0, run: () => doLock(api, false) },
    ...ALIGN_ITEMS.map((a) => ({
      id: `align-${a.mode}`,
      title: a.label,
      keywords: `align ${a.mode} 对齐 分布`,
      run: () => doAlign(api, a.mode),
    })),
    { id: 'distribute-h', title: '水平分布', keywords: 'distribute horizontal 对齐 分布', disabled: distributeDisabled, run: () => doDistribute(api, 'h') },
    { id: 'distribute-v', title: '垂直分布', keywords: 'distribute vertical 对齐 分布', disabled: distributeDisabled, run: () => doDistribute(api, 'v') },
    ...ZORDER_COMMANDS.map((z) => ({
      id: z.id,
      title: z.title,
      keywords: z.keywords,
      run: () => doReorder(api, z.to, z.title),
    })),
    { id: 'export-json', title: '导出 JSON', keywords: 'export json 导出 保存', run: () => exportJSONFile(api) },
    { id: 'export-svg', title: '导出 SVG', keywords: 'export svg 导出 矢量', run: () => exportSVGFile(api) },
    { id: 'export-png', title: '导出 PNG', keywords: 'export png 导出 图片', run: () => exportPNGFile(api) },
    { id: 'toggle-theme', title: '切换主题', keywords: 'theme dark light 主题 暗色 浅色 切换', run: () => config.onThemeChange?.(theme === 'dark' ? 'light' : 'dark') },
    {
      id: 'toggle-snap',
      title: '切换网格吸附',
      keywords: 'snap grid 网格 吸附 切换',
      run: () => {
        const s = api.getState();
        s.setSnapToGrid(!s.snapToGrid);
      },
    },
    {
      id: 'toggle-grid',
      title: '切换网格显示',
      keywords: 'grid visible 网格 显示 切换',
      run: () => {
        const s = api.getState();
        s.setGridVisible(!s.gridVisible);
      },
    },
    {
      id: 'toggle-guides',
      title: '切换对齐吸附',
      keywords: 'guides align snap magnet 对齐 吸附 参考线 切换',
      run: () => {
        const s = api.getState();
        s.setGuidesEnabled(!s.guidesEnabled);
      },
    },
    { id: 'new-page', title: '新建页面', keywords: 'new page 新建 页面', run: () => dispatchNewPage(api) },
  ];

  return [...inserts, ...actions];
}
