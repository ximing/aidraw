# AIDraw

React 19 + TypeScript 的画图组件库与演示应用（pnpm workspace）。

## Workspace 结构

- `packages/xdraw-core` — `@gmi/xdraw-core`：可发布的画图组件库（受控 `<AidrawEditor>` + 命令式 handle + `/core` 纯逻辑子路径）。**安装、示例、API 与宿主集成注意事项见 [packages/xdraw-core/README.md](packages/xdraw-core/README.md)**
- `apps/demo` — 演示宿主：消费库构建产物，自带 IndexedDB 自动保存、文档列表与模板

## 快速开始

```bash
pnpm install
pnpm dev        # 先构建库，再启动 demo → http://localhost:5173
```

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 构建库并启动 demo（开发主流程） |
| `pnpm -r test` | 全 workspace 测试（vitest） |
| `pnpm -r typecheck` | 全 workspace 类型检查 |
| `pnpm -r lint` | 全 workspace Lint（oxlint） |
| `pnpm -r build` | 构建库 + demo |
| `pnpm --filter @gmi/xdraw-core build` | 只构建库（ESM + d.ts + style.css → `packages/xdraw-core/dist/`） |


