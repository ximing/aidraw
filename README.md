# AIDraw

✏️ React 19 画图（白板/示意图）组件库：受控 `<AidrawEditor>` 组件 + 命令式 handle + 零依赖的 `/core` 纯逻辑子路径。

单一数据流内核（指针事件 → 工具状态机 → Transaction → store → 渲染），文档始终可 JSON 序列化，导入导出即 JSON。

![截图](./assets/main.png)

**在线演示**：[https://ximing.github.io/aidraw/](https://ximing.github.io/aidraw/)

## 📁 Monorepo 结构

| 目录 | 包名 | 说明 |
| --- | --- | --- |
| `packages/xdraw-core` | `@gmi/xdraw-core` | 画图组件库：受控 `<AidrawEditor>` + 命令式 `AidrawHandle` + `/core` 纯逻辑子路径（零 React/zustand 依赖，可用于服务端校验/文档迁移/自定义渲染） |
| `apps/demo` | `demo` | 演示宿主：消费库构建产物，自带 IndexedDB 自动保存、文档列表与模板，GitHub Pages 部署源 |

## ✨ 功能特性

- 🔲 **图形与连线**：内置基础/流程图形状注册表、锚点连线与正交路由；连线工具为持久 connector 模式，可连续画线
- ✏️ **编辑**：多选/对齐/分组、节点与分组锁定、撤销/重做（Immer patches）
- 📝 **文本**：行内编辑，行距与对齐控件、行级列表前缀
- 🖼️ **图片**：粘贴/拖入导入、双击进入裁剪模式
- 🔍 **画布**：点阵网格（缩放自适应）/标尺/对齐参考线与等间距指示、对齐吸附开关、空格抓手、minimap 悬浮导航
- 🗂️ **多页与图层**：页签拖拽排序、图层面板（显隐/锁定/重命名/拖拽调层）
- 🌗 **主题与设计系统**：亮/暗主题、语义化 token 与组件规范，覆写 CSS 变量即可换肤
- 📤 **导出**：JSON / SVG / PNG
- 🧩 **多实例**：同页多编辑器输入隔离（快捷键/粘贴按最后交互的实例分发）

## 🚀 快速开始

```bash
# 克隆项目
git clone https://github.com/ximing/aidraw.git
cd aidraw

# 安装依赖
pnpm install

# 构建库并启动 demo 开发服务器
pnpm dev
```

打开 http://localhost:5173 体验完整功能。

## 🛠️ 开发命令

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 构建库并启动 demo（开发主流程，端口 5173） |
| `pnpm build` | 构建库 + demo |
| `pnpm test` | 全 workspace 测试（vitest，先构建库） |
| `pnpm typecheck` | 全 workspace TypeScript 类型检查 |
| `pnpm lint` | 全 workspace Lint（oxlint） |
| `pnpm --filter @gmi/xdraw-core build` | 只构建库（ESM + d.ts + style.css → `packages/xdraw-core/dist/`） |

## 📦 包使用

```bash
pnpm add @gmi/xdraw-core
# peer：react >= 19、react-dom >= 19
```

样式不做自动注入，宿主必须显式引入一次：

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
      onChange={(state: EditorState) => {
        // doc 引用变化即触发；持久化（IndexedDB/服务端）由宿主自行实现
        saveDebounced(state.doc);
      }}
    />
  );
}
```

完整 API（props / `AidrawHandle` 方法表 / `/core` 纯逻辑子路径 / 换肤 / 多实例注意事项）见 [packages/xdraw-core/README.md](packages/xdraw-core/README.md)。

## 📚 文档

- [packages/xdraw-core/README.md](packages/xdraw-core/README.md) — 库使用文档（安装、示例、API、宿主集成注意事项）
- [docs/design/v0.8-design-spec.md](docs/design/v0.8-design-spec.md) — 设计规范（语义化 token 与组件规范）

## 🚢 部署

demo 通过 GitHub Actions 自动构建并部署到 GitHub Pages（见 [.github/workflows/github-pages.yml](.github/workflows/github-pages.yml)）：推送 `main` 分支即触发，构建产物经官方 `actions/deploy-pages` 发布。仓库需在 **Settings → Pages → Source** 选择 **GitHub Actions**（而非 Deploy from a branch）。

## 📄 License

[非商业使用许可](./LICENSE)：个人学习、研究等非商业用途免费使用；**任何商业用途需事先获得作者书面授权**。
