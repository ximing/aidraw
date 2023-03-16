import { useState, type CSSProperties, type MouseEvent } from 'react';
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
}

const btnBase =
  'flex h-6 w-6 cursor-pointer items-center justify-center rounded text-xs select-none hover:bg-[var(--hover-bg)]';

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
}: StyleToolbarProps) {
  // 字号本地草稿：输入非法/未完成时不 dispatch，失焦或 Enter 时回滚
  const [fsDraft, setFsDraft] = useState<string | null>(null);
  const shownFontSize =
    fsDraft ?? (uniform === null ? '' : String(uniform.fontSize ?? fallbackFontSize));

  const commitFontSize = (raw: string) => {
    const n = Number(raw);
    if (raw.trim() !== '' && Number.isInteger(n) && n >= FONT_SIZE_MIN && n <= FONT_SIZE_MAX) {
      onPatch({ fontSize: n });
    }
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
      className="absolute z-20 flex items-center gap-0.5 rounded-lg border px-1 py-0.5 shadow-md"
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
          // 合法值即时生效（乐观 dispatch），回显始终用草稿
          const n = Number(v);
          if (v.trim() !== '' && Number.isInteger(n) && n >= FONT_SIZE_MIN && n <= FONT_SIZE_MAX) {
            onPatch({ fontSize: n });
          }
        }}
        onBlur={(e) => commitFontSize(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation(); // 避免触发全局快捷键（M6）
          if (e.key === 'Enter') {
            commitFontSize(e.currentTarget.value);
            e.currentTarget.blur();
          }
        }}
        className="h-6 w-12 rounded px-1 text-xs outline-none"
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
