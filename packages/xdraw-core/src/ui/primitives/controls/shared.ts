// 控件共享视觉（v0.6 M2 控件重建）：全部走设计 token，亮/暗主题自适配。
// - 表面（surface）与高度分离：单行控件用 inputClass（含 --control-h 固定高），
//   多行 textarea 只用 inputSurfaceClass，高度由 rows/内容决定。
// - 焦点环用自定义 focus-visible（border --accent + --focus-ring 外发光），
//   配合 outline-none 避免与浏览器默认焦点框叠成双框。

/** 输入表面：底/描边/圆角/hover/focus-visible/disabled/过渡，不含高度 */
export const inputSurfaceClass = [
  'w-full min-w-0 rounded-s border border-line-strong',
  'bg-control px-1.5 text-body text-primary outline-none',
  'transition-[border-color,box-shadow] duration-[var(--dur-fast)]',
  'hover:border-line-hover',
  'focus-visible:border-accent focus-visible:shadow-focus',
  'disabled:cursor-not-allowed disabled:opacity-50',
].join(' ');

/** 单行输入控件：inputSurfaceClass + 统一 28px 高（--control-h） */
export const inputClass = `${inputSurfaceClass} h-control-m`;
