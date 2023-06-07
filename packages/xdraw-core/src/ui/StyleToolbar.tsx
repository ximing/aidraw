import { useRef, useState, type MouseEvent } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  type LucideIcon,
} from 'lucide-react';
import type { TextStylePatch } from '../core/model/textstyle';
import { IconButton } from './primitives/IconButton';
import { Tooltip } from './primitives/Tooltip';
import { inputSurfaceClass } from './primitives/controls';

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

/** 24px 小档图标按钮（IconButton sm）：toggle 语义，active = --accent-muted + --accent */
function ToolButton({
  icon: Icon,
  label,
  active,
  testid,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  testid: string;
  onClick: () => void;
}) {
  return (
    <IconButton
      icon={<Icon size={14} />}
      label={label}
      testid={testid}
      size="sm"
      active={active}
      onClick={onClick}
    />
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
        icon={Bold}
        label="加粗"
        testid="style-bold"
        active={uniform?.bold === true}
        onClick={() => onPatch({ bold: uniform?.bold === true ? undefined : true })}
      />
      <ToolButton
        icon={Italic}
        label="斜体"
        testid="style-italic"
        active={uniform?.italic === true}
        onClick={() => onPatch({ italic: uniform?.italic === true ? undefined : true })}
      />
      <Tooltip label="字号（12-72）">
        <input
          data-testid="style-fontsize"
          type="number"
          min={FONT_SIZE_MIN}
          max={FONT_SIZE_MAX}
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
          // M2 共享输入表面；24px 高/48px 宽与 sm 档按钮对齐（w-full 由行内 width 覆盖）
          className={`${inputSurfaceClass} h-6 px-1`}
          style={{ width: 48 }}
        />
      </Tooltip>
      <span className="mx-0.5 h-4 w-px" style={{ background: 'var(--panel-border)' }} />
      {(
        [
          ['left', AlignLeft, '左对齐'],
          ['center', AlignCenter, '居中对齐'],
          ['right', AlignRight, '右对齐'],
        ] as const
      ).map(([mode, icon, label]) => (
        <ToolButton
          key={mode}
          icon={icon}
          label={label}
          testid={`style-align-${mode}`}
          active={textAlign === mode}
          onClick={() => onAlign(mode)}
        />
      ))}
    </div>
  );
}
