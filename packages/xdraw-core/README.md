# @gmi/xdraw-core

React 19 画图（白板/示意图）组件库：受控 `<AidrawEditor>` 组件 + 命令式 `AidrawHandle` + 零依赖的 `/core` 纯逻辑子路径。

- 技术栈：React 19 + TypeScript(strict)；zustand 管状态，Immer patches 管撤销历史
- 数据契约：`DiagramDoc` / `EditorState` 始终可 JSON 序列化，导入导出即 JSON
- 无宿主环境副作用：不碰 IndexedDB / localStorage / window.location，持久化由宿主自行实现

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
  --canvas-bg: #fdfcff;
  /* 其余变量见库 dist/style.css：--panel-bg --panel-border --grid-line --text
     --sidebar-bg --control-bg --shadow-1/2/3 --radius-s/m/l --space-1..4 等 */
}
```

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
7. **剪贴板为跨实例共享**：剪贴板内容是模块级单例，同页挂载多个 `AidrawEditor` 实例时，A 实例复制的内容可在 B 实例粘贴（跨实例复制粘贴属有意保留的桌面应用惯例），但连续粘贴的偏移计数也会互相累加。实例隔离后续版本评估。
8. **键盘/粘贴等输入事件为 window 作用域**：快捷键、撤销/重做、图片粘贴等监听挂在 window 上，同页多实例会同时响应（如一次 Ctrl+Z 在两个编辑器里各撤销一步）。如需隔离请自行控制挂载（同一时间只挂载一个实例，或对非活动实例不做键盘可达）。实例隔离后续版本评估。

## 高级用法

- `createEditorStore(initialDoc?)`：直接创建 store 实例（绕过受控组件，自组 UI）
- `createHandle(storeApi)`：从 store 实例构造 `AidrawHandle`
- `exportJSON` / `importJSON`：文档 JSON 序列化与导入校验（不信任输入引用，返回全新对象）
- `ErrorBoundary`：宿主在编辑器外渲染配套 UI 时的崩溃横幅兜底
- `errors` / `pushError`：单一错误槽（dev bridge / 崩溃横幅写入处）
