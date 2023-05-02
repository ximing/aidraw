import { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { computeRulerTicks } from '../core/geometry/ruler';

/** 标尺厚度（px），App 布局与角块共用 */
export const RULER_SIZE = 20;

const TICK_MINOR = 5;
const TICK_MAJOR = 12;
const LABEL_FONT = '10px sans-serif';

interface RulerColors {
  bg: string;
  line: string;
  text: string;
  accent: string;
}

function readColors(el: HTMLElement): RulerColors {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--panel-bg', '#ffffff'),
    line: v('--panel-border', '#e5e5e5'),
    text: v('--text', '#1e1e1e'),
    accent: v('--accent', '#0d99ff'),
  };
}

/**
 * Figma 风格标尺。axis='x' 横置（贴画布上缘），axis='y' 纵置（贴画布左缘）。
 * 纯渲染组件：只读 store 的 viewport/pointerScreen，不改 model。
 */
export function Ruler({ axis }: { axis: 'x' | 'y' }) {
  const viewport = useEditorStore((s) => s.viewport);
  const pointer = useEditorStore((s) => s.pointerScreen);
  const ref = useRef<HTMLCanvasElement>(null);
  // 容器尺寸变化（窗口缩放等）不触发 React 渲染，用 ResizeObserver 强制重绘
  const [resizeTick, setResizeTick] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setResizeTick((v) => v + 1));
    ro.observe(el);
    // 主题切换改的是 CSS 变量，canvas 需强制重绘才能读到新颜色
    const mo = new MutationObserver(() => setResizeTick((v) => v + 1));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

  // viewport / pointerScreen / resizeTick 任一变化（即每次渲染）都重绘；
  // canvas 仅 RULER_SIZE px 厚，开销可忽略
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = readColors(canvas);
    const lengthPx = axis === 'x' ? rect.width : rect.height;

    // 背景 + 靠画布一侧的分隔线
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (axis === 'x') {
      ctx.moveTo(0, RULER_SIZE - 0.5);
      ctx.lineTo(rect.width, RULER_SIZE - 0.5);
    } else {
      ctx.moveTo(RULER_SIZE - 0.5, 0);
      ctx.lineTo(RULER_SIZE - 0.5, rect.height);
    }
    ctx.stroke();

    // 刻度：minor 短线，major 长线 + 标签
    const ticks = computeRulerTicks(viewport, lengthPx, axis);
    ctx.font = LABEL_FONT;
    ctx.fillStyle = colors.text;
    for (const t of ticks) {
      const len = t.major ? TICK_MAJOR : TICK_MINOR;
      ctx.strokeStyle = colors.line;
      ctx.beginPath();
      if (axis === 'x') {
        ctx.moveTo(t.screen + 0.5, RULER_SIZE);
        ctx.lineTo(t.screen + 0.5, RULER_SIZE - len);
      } else {
        ctx.moveTo(RULER_SIZE, t.screen + 0.5);
        ctx.lineTo(RULER_SIZE - len, t.screen + 0.5);
      }
      ctx.stroke();
      if (t.major) {
        if (axis === 'x') {
          ctx.textBaseline = 'top';
          ctx.textAlign = 'left';
          ctx.fillText(t.label, t.screen + 3, 1);
        } else {
          // 纵轴标签旋转 -90°，沿刻度向下排布
          ctx.save();
          ctx.translate(1, t.screen - 3);
          ctx.rotate(-Math.PI / 2);
          ctx.textBaseline = 'top';
          ctx.textAlign = 'right';
          ctx.fillText(t.label, 0, 0);
          ctx.restore();
        }
      }
    }

    // 指针位置指示线（贯穿标尺厚度）
    const p = axis === 'x' ? pointer?.x : pointer?.y;
    if (p != null && p >= 0 && p <= lengthPx) {
      ctx.strokeStyle = colors.accent;
      ctx.beginPath();
      if (axis === 'x') {
        ctx.moveTo(p + 0.5, 0);
        ctx.lineTo(p + 0.5, RULER_SIZE);
      } else {
        ctx.moveTo(0, p + 0.5);
        ctx.lineTo(RULER_SIZE, p + 0.5);
      }
      ctx.stroke();
    }
    // resizeTick 仅为触发重绘，绘制本身不消费它
  }, [viewport, pointer, axis, resizeTick]);

  return (
    <canvas
      ref={ref}
      data-testid={`ruler-${axis}`}
      className="block"
      style={
        axis === 'x'
          ? { width: '100%', height: RULER_SIZE }
          : { width: RULER_SIZE, height: '100%' }
      }
    />
  );
}
