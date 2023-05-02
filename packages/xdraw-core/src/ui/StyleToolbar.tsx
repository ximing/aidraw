import { useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import type { TextStylePatch } from '../core/model/textstyle';

export const FONT_SIZE_MIN = 12;
export const FONT_SIZE_MAX = 72;

type TextAlign = 'left' | 'center' | 'right';

export interface StyleToolbarProps {
  /** 浮层定位（屏幕坐标，相对画布容器） */
  left: number;
  top: number;
  /** 选区统一样式；null 表示选区内样式混合 */
  uniform: TextStylePatch | null;
  /** 选区无局部字号时回显的节点默认字号 */
  fallbackFontSize: number;
  textAlign: TextAlign;
  onPatch: (patch: TextStylePatch) => void;
  onAlign: (align: TextAlign) => void;
  /** 字号 input 聚焦回调：父组件快照 text 与 textStyles，供 Escape 完整回滚 */
  onFontSizeFocus?: () => void;
  /** 字号 Escape 回调：回滚本次聚焦期间的乐观提交（无变化时父组件不产历史） */
  onFontSizeCancel?: () => void;
}

const btnBase =
  'flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--radius-s)] text-xs select-none transition-colors duration-100 hover:bg-[var(--hover-bg)]';

function ToolButton({
  label,
  active,
  title,
  onClick,
  style,
}: {
  label: string;
  active: boolean;
  title: string;
  onClick: () => void;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className={btnBase}
      style={{
        ...style,
        color: 'var(--text)',
        background: active ? 'var(--hover-bg)' : 'transparent',
        boxShadow: active ? 'inset 0 0 0 1px var(--accent)' : 'none',
      }}
    >
      {label}
    </button>
  );
}

/**
 * 文本编辑浮层内的迷你样式工具条：B / I / 字号（12-72）/ 对齐。
 * 仅作展示与回调，样式计算与 dispatch 由父组件（TextEditOverlay）负责。
 * 根节点 mousedown 阻止默认以防 textarea 失焦；字号输入框例外（需可聚焦）。
 */
export function StyleToolbar({
  left,
  top,
  uniform,
  fallbackFontSize,
  textAlign,
  onPatch,
  onAlign,
  onFontSizeFocus,
  onFontSizeCancel,
}: StyleToolbarProps) {
  // 字号本地草稿：输入非法/未完成时不 dispatch，失焦或 Enter 时回滚
  const [fsDraft, setFsDraft] = useState<string | null>(null);
  const shownFontSize =
    fsDraft ?? (uniform === null ? '' : String(uniform.fontSize ?? fallbackFontSize));
  // 恒等跳过基准：uniform 为 null（混合选区）时无基准，任何合法值都是真实变更
  const currentFontSize = uniform === null ? null : (uniform.fontSize ?? fallbackFontSize);
  // 本次挂载内已提交值：Enter 的 blur() 在 React 重渲染前同步触发 onBlur，
  // 闭包内 currentFontSize 仍是旧值，须以 ref 挡住同一窗口内的重复提交。
  // （选区变化时父组件以 key 重挂载本组件，ref 随之重置）
  const committedFs = useRef<number | null>(null);
  // Escape 回滚标记：Escape 丢弃草稿后 blur，onBlur 据此跳过提交
  const discardFs = useRef(false);

  // 恒等提交必须跳过：applyTextStyle 恒返新数组，等值 patch 也会留下垃圾历史条目
  const tryApplyFontSize = (raw: string) => {
    const n = Number(raw);
    if (raw.trim() === '' || !Number.isInteger(n) || n < FONT_SIZE_MIN || n > FONT_SIZE_MAX) return;
    if (n === currentFontSize || n === committedFs.current) return;
    committedFs.current = n;
    onPatch({ fontSize: n });
  };

  const commitFontSize = (raw: string) => {
    tryApplyFontSize(raw);
    setFsDraft(null);
  };

  const onRootMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    // 字号输入框需要聚焦，其余区域一律阻止默认（保持 textarea 选区与焦点）
    if (e.target instanceof HTMLInputElement) return;
    e.preventDefault();
  };

  return (
    <div
      data-style-toolbar
      data-testid="style-toolbar"
      onMouseDown={onRootMouseDown}
      className="absolute z-20 flex items-center gap-0.5 rounded-[var(--radius-l)] border px-1 py-0.5 shadow-[var(--shadow-2)]"
      style={{
        left,
        top,
        transform: 'translateY(-100%) translateY(-6px)',
        background: 'var(--panel-bg)',
        borderColor: 'var(--panel-border)',
        color: 'var(--text)',
      }}
    >
      <ToolButton
        label="B"
        title="加粗"
        active={uniform?.bold === true}
        onClick={() => onPatch({ bold: uniform?.bold === true ? undefined : true })}
        style={{ fontWeight: 700 }}
      />
      <ToolButton
        label="I"
        title="斜体"
        active={uniform?.italic === true}
        onClick={() => onPatch({ italic: uniform?.italic === true ? undefined : true })}
        style={{ fontStyle: 'italic' }}
      />
      <input
        data-testid="style-fontsize"
        type="number"
        min={FONT_SIZE_MIN}
        max={FONT_SIZE_MAX}
        title="字号（12-72）"
        placeholder={String(fallbackFontSize)}
        value={shownFontSize}
        onChange={(e) => {
          const v = e.target.value;
          setFsDraft(v);
          tryApplyFontSize(v); // 合法且非恒等值即时生效（乐观 dispatch），回显始终用草稿
        }}
        onFocus={() => onFontSizeFocus?.()}
        onBlur={(e) => {
          if (discardFs.current) {
            discardFs.current = false;
            return;
          }
          commitFontSize(e.target.value);
        }}
        onKeyDown={(e) => {
          e.stopPropagation(); // 避免触发全局快捷键（M6）
          if (e.key === 'Enter') {
            commitFontSize(e.currentTarget.value);
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            // 完整取消：回滚聚焦期间的乐观提交 + 丢弃草稿（不提交）+ 退出输入框
            onFontSizeCancel?.();
            discardFs.current = true;
            setFsDraft(null);
            e.currentTarget.blur();
          }
        }}
        className="h-6 w-12 rounded-[var(--radius-s)] px-1 text-xs outline-none"
        style={{ background: 'transparent', color: 'var(--text)' }}
      />
      <span className="mx-0.5 h-4 w-px" style={{ background: 'var(--panel-border)' }} />
      {(
        [
          ['left', '左', '左对齐'],
          ['center', '中', '居中对齐'],
          ['right', '右', '右对齐'],
        ] as const
      ).map(([mode, label, title]) => (
        <ToolButton
          key={mode}
          label={label}
          title={title}
          active={textAlign === mode}
          onClick={() => onAlign(mode)}
        />
      ))}
    </div>
  );
}
