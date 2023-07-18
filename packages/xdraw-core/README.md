# @gmi/xdraw-core

React 19 画图（白板/示意图）组件库：受控 `<AidrawEditor>` 组件 + 命令式 `AidrawHandle` + 零依赖的 `/core` 纯逻辑子路径。

- 技术栈：React 19 + TypeScript(strict)；zustand 管状态，Immer patches 管撤销历史
- 数据契约：`DiagramDoc` / `EditorState` 始终可 JSON 序列化，导入导出即 JSON
- 无宿主环境副作用：不碰 IndexedDB / localStorage / window.location，持久化由宿主自行实现

## 功能特性

- 图形与连线：内置基础/流程图形状注册表、锚点连线与正交路由；连线工具为持久 connector 模式，可连续画线
- 编辑：多选/对齐/分组、节点与分组锁定（可选中不可改）、撤销/重做（Immer patches）
- 文本：行内编辑，行距与对齐控件、行级列表前缀
- 图片：粘贴/拖入导入、双击进入裁剪模式
- 画布：网格/标尺/对齐参考线与等间距指示、空格抓手、minimap 悬浮导航图（缩略 + 视口定位）
- 多实例：同页多编辑器输入隔离（快捷键/粘贴按最后交互的实例分发，详见注意事项 7/8）
- UI 打磨（v0.6）：亮色侧栏 + token 化控件（Checkbox/SegmentedControl/ColorField）、属性面板分区图标化、工具栏分组/菜单键盘导航/遮罩与关闭钮精修
- 多页与拖拽（v0.6）：页签拖拽排序、菜单显示快捷键列、形状拖拽幽灵预览、顶栏显示当前页名
- 网格与吸附（v0.7）：网格点阵化与缩放自适应、对齐吸附开关（5px 屏幕阈值）、等间距辅助线
- 图层面板（v0.7）：显隐/锁定/重命名/拖拽调层（DOC_VERSION 4）
- 设计系统（v0.8）：语义化 token 与组件规范（字档/Button/海拔/动效）
- 导出：JSON / SVG / PNG

## 安装

```bash
pnpm add @gmi/xdraw-core
# peer：react >= 19、react-dom >= 19
```

样式不做自动注入，宿主必须显式引入一次：

```ts
import '@gmi/xdraw-core/styles.css';
```

## 最小受控示例

```tsx
import { useRef } from 'react';
import { AidrawEditor } from '@gmi/xdraw-core';
import type { AidrawHandle, EditorState } from '@gmi/xdraw-core';
import '@gmi/xdraw-core/styles.css';

export function Whiteboard() {
  const handleRef = useRef<AidrawHandle | null>(null);

  return (
    <AidrawEditor
      initialDoc={undefined}            // 或上一份 DiagramDoc JSON
      theme="light"                     // 'light' | 'dark'
      onReady={(h) => { handleRef.current = h; }}
      onChange={(state: EditorState, info: { label?: string }) => {
        // doc 引用变化即触发；拖动手势期间逐帧触发（见下文注意事项）
        saveDebounced(state.doc);
      }}
    />
  );
}
```

### AidrawEditor props

| prop | 类型 | 说明 |
| --- | --- | --- |
| `initialDoc` | `DiagramDoc?` | 仅首帧消费；后续换文档走 key 重挂载或 `handle.loadDoc` |
| `onChange` | `(state, info: { label?: string }) => void` | doc 引用变化后触发（视口/工具态等轻量字段不触发） |
| `theme` | `'light' \| 'dark'?` | 受控主题，缺省 `'light'` |
| `onThemeChange` | `(t) => void?` | 编辑器内切换主题时回调 |
| `onReady` | `(handle: AidrawHandle) => void?` | mount 后触发一次，交付命令式句柄 |
| `onOpenDocuments` | `() => void?` | 文档列表入口（TopBar 文档名按钮 / Cmd+O）；缺省时按钮不渲染、Cmd+O no-op |

## AidrawHandle 方法表

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `getState` | `() => EditorState` | 当前完整编辑器状态（可 JSON 序列化） |
| `dispatch` | `(tr: Transaction) => void` | 提交一条事务（进撤销历史） |
| `undo` / `redo` | `() => void` | 撤销 / 重做 |
| `loadDoc` | `(doc: DiagramDoc) => void` | 整文档替换（重置历史/选区/工具态，非历史条目）；含 `migrateDoc` 迁移，可直接传入旧 schema 文档 |
| `exportJSON` | `() => string` | 导出文档 JSON 字符串 |
| `exportSVG` | `() => string` | 导出当前页 SVG |
| `exportPNG` | `(scale?: number) => Promise<Blob>` | 导出当前页 PNG（scale 为像素倍率） |
| `subscribe` | `(fn: (state: EditorState) => void) => () => void` | 订阅状态变化，返回退订函数 |
| `getViewport` | `() => Viewport` | 当前视口（轻量字段，不入历史） |
| `getTool` | `() => ToolState` | 当前工具状态机状态 |
| `getSpaceDown` | `() => boolean` | Space 按住中（空格抓手） |
| `getHistory` | `() => HistorySnapshot` | `{ past: string[], future: string[], transient: boolean }`，条目标签为 dispatch 的 label |

## `/core` 纯逻辑子路径

```ts
import { createNode, migrateDoc, applyTransaction, registerShape } from '@gmi/xdraw-core/core';
```

零 React/zustand 依赖，可在无编辑器场景（服务端校验、文档迁移脚本、自定义渲染）消费：

- model：`types`（DiagramDoc/EditorState/Page/ShapeNode/Edge/...）、`factories`（createNode 等）、`DOC_VERSION` / `migrateDoc`
- state：`createInitialState` / `currentPage`、`applyTransaction` + `Transaction` / `Step` 类型
- geometry：align / bbox / guides / orthogonal / resize / ruler / waypoints
- shapes 注册表：`registerShape` / `getShape` / `hasShape` / `listShapes` + `ShapeDef` 类型

## 换肤

- 全部库样式作用域在 `.xdraw-root` 容器内（编辑器根 div），不污染宿主页面；暗色主题为 `.xdraw-root.dark`，由 `theme` prop 驱动
- 覆写 CSS 变量即可换肤（在宿主样式表中对 `.xdraw-root` 提高优先级覆写）：

```css
.xdraw-root {
  --accent: #7c3aed;
  --bg-canvas: #fdfcff;
}
```

- **0.8.0 → 0.9 破坏性变更：旧 token 名已全部删除**。v0.8 过渡期保留的 `旧名 = var(--新名)` 别名已移除；宿主样式表若覆写过旧名，需按下表迁移到新名，否则覆写静默失效：

  | 旧名（已删除） | 新名 |
  | --- | --- |
  | `--canvas-bg` | `--bg-canvas` |
  | `--panel-bg` | `--bg-panel` |
  | `--sidebar-bg` | `--bg-sidebar` |
  | `--control-bg` | `--bg-control` |
  | `--hover-bg` | `--bg-hover` |
  | `--pressed-bg` | `--bg-pressed` |
  | `--sidebar-hover` | `--bg-hover` |
  | `--sidebar-active` | `--bg-selected` |
  | `--panel-border` | `--border-default` |
  | `--sidebar-border` | `--border-default` |
  | `--input-border` | `--border-strong` |
  | `--input-border-hover` | `--border-hover` |
  | `--text` | `--text-primary` |
  | `--sidebar-text` | `--text-primary` |
  | `--accent-muted` | `--accent-bg` |
  | `--accent-text` | `--accent-contrast` |
  | `--focus-ring` | `--ring-focus` |
  | `--backdrop` | `--bg-scrim` |
  | `--control-h` | `--control-h-m` |
  | `--anim-fast` | `--dur-fast` |
  | `--anim-med` | `--dur-med` |
- v0.8 全量 token 清单（亮/暗两态各自取值，完整值见库 `dist/style.css` 的 `.xdraw-root` / `.xdraw-root.dark`）：

| 分区 | token |
| --- | --- |
| 表面 | `--bg-canvas` `--bg-panel` `--bg-sidebar` `--bg-control` `--bg-raised` `--bg-overlay` `--bg-track`（segmented 等下沉轨道） |
| 交互填充 | `--bg-hover` `--bg-pressed` `--bg-selected`（alpha 值，可叠加任意表面） |
| 边框 | `--border-default` `--border-strong` `--border-hover` |
| 文本/图标 | `--text-primary` `--text-secondary` `--icon-default` |
| accent | `--accent` `--accent-hover` `--accent-pressed` `--accent-bg` `--accent-contrast` `--ring-focus` |
| 语义色 | `--danger` `--danger-hover` `--danger-pressed` `--danger-bg` `--danger-bg-strong` `--ring-focus-danger` `--warning` `--warning-bg` `--success` `--success-bg` `--bg-scrim`（遮罩） |
| 阴影 | `--shadow-1` `--shadow-2` `--shadow-3` `--shadow-focus` `--shadow-focus-danger` |
| 圆角 | `--radius-s` `--radius-m` `--radius-l` `--radius-full` |
| 间距 | `--space-0_5` `--space-1` `--space-1_5` `--space-2` `--space-3` `--space-4` `--space-5` `--space-6` `--space-8`（4px 基数） |
| 字体/字档 | `--font-family` `--font-11` `--font-12` `--font-13` `--lh-caption` `--lh-body` `--lh-title` `--weight-regular` `--weight-medium` `--weight-semibold` `--ls-caption` `--ls-body` |
| 控件高 | `--control-h-s`（24px）`--control-h-m`（28px）`--control-h-l`（32px） |
| 动效 | `--dur-fast` `--dur-med` `--dur-slow` `--ease-out` `--ease-in` `--ease-in-out` |
| 画布层 | `--grid-line` `--grid-line-strong` `--guide`（画布网格/对齐参考线，不属 UI chrome） |

## 宿主集成注意事项

1. **Tailwind 项目必须有自己的 CSS 入口**，并在库样式之后引入 Tailwind，保证宿主自身 utilities 被扫描生成：

   ```css
   @import '@gmi/xdraw-core/styles.css';
   @import 'tailwindcss';
   ```

2. **库 CSS 内含 Tailwind preflight 全局 reset**（已知限制）：会影响宿主页面的默认样式，接入时先目检全局排版。
3. **keyframes 名未加前缀**：`menu-pop`、`drawer-slide` 为全局动画名，宿主若有同名 keyframes 会互相覆盖（冲突时宿主需改名或提高特异性）。
4. **`onChange` 在拖动手势（transient）期间逐帧触发**，且 `info.label` 取**上一条已提交事务**的标签（手势未提交时不更新；无历史条目时为 `undefined`）。宿主持久化应自行防抖，勿按 label 判重。
5. **`theme` 为乐观混合受控**：编辑器内部先跟随 `onThemeChange` 切换再透传回调；接入 `onThemeChange` 的宿主应把新值回传 `theme` prop 保持一致。
6. **`sideEffects` 声明勿删**：package.json 中 `sideEffects` 白名单（`*.css`、`core/shapes/basic.ts`、`core/shapes/flow.ts`）标记了形状注册的副作用模块，删除会导致宿主 tree-shaking 丢掉内置形状。
7. **剪贴板 payload 为跨实例共享（有意）**：同页挂载多个 `AidrawEditor` 实例时，A 实例复制的内容可在 B 实例粘贴（桌面应用惯例）；连续粘贴的偏移阶梯按实例各自累计。
8. **多实例输入按「活动实例」分发**：快捷键/撤销/图片粘贴等 window 级监听只作用于最后交互（pointerdown/focus）过的实例；从未交互过任何实例时快捷键不响应（安全默认），仅挂载一个实例时行为与旧版一致。minimap 开关等 UI 状态按实例各自隔离。

## 高级用法

- `createEditorStore(initialDoc?)`：直接创建 store 实例（绕过受控组件，自组 UI）
- `createHandle(storeApi)`：从 store 实例构造 `AidrawHandle`
- `exportJSON` / `importJSON`：文档 JSON 序列化与导入校验（不信任输入引用，返回全新对象）
- `ErrorBoundary`：宿主在编辑器外渲染配套 UI 时的崩溃横幅兜底
- `errors` / `pushError`：单一错误槽（dev bridge / 崩溃横幅写入处）
