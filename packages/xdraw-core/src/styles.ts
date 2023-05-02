// 仅作 lib 构建的样式入口：barrel 不做样式副作用注入（宿主显式 import '@gmi/xdraw-core/styles.css'），
// 本入口把 index.css 拉回 vite 构建图，经 @tailwindcss/vite 编译产出 dist/style.css（cssCodeSplit:false）。
// 不作为包导出面（exports 无对应子路径）。
import './index.css';
