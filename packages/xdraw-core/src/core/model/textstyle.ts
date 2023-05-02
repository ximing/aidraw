import type { TextRange } from './types';

/** applyTextStyle 接受的样式补丁（不含区间字段）；值为 undefined 表示清除该样式键 */
export type TextStylePatch = Partial<Omit<TextRange, 'start' | 'end'>>;

type StyleProps = Omit<TextRange, 'start' | 'end'>;

/** segmentText 输出的一段：覆盖全文，无样式段 style 为 {} */
export interface TextSegment {
  text: string;
  start: number;
  style: Partial<TextRange>;
}

function mergeStyle(base: StyleProps, patch: TextStylePatch): StyleProps {
  const out: StyleProps = { ...base };
  if ('bold' in patch) {
    if (patch.bold === undefined) delete out.bold; else out.bold = patch.bold;
  }
  if ('italic' in patch) {
    if (patch.italic === undefined) delete out.italic; else out.italic = patch.italic;
  }
  if ('fontSize' in patch) {
    if (patch.fontSize === undefined) delete out.fontSize; else out.fontSize = patch.fontSize;
  }
  if ('color' in patch) {
    if (patch.color === undefined) delete out.color; else out.color = patch.color;
  }
  return out;
}

function sameStyle(a: StyleProps, b: StyleProps): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.fontSize === b.fontSize &&
    a.color === b.color
  );
}

function hasAnyStyle(s: StyleProps): boolean {
  return (
    s.bold !== undefined ||
    s.italic !== undefined ||
    s.fontSize !== undefined ||
    s.color !== undefined
  );
}

/** 收集排序去重后的边界点 */
function boundariesOf(ranges: TextRange[], extra: number[]): number[] {
  const set = new Set<number>(extra);
  for (const r of ranges) {
    set.add(r.start);
    set.add(r.end);
  }
  return [...set].sort((a, b) => a - b);
}

/** 段 [s,e) 上所有覆盖 range 的样式合成（后出现的 range 覆盖先出现的同名键） */
function styleAt(ranges: TextRange[], s: number, e: number): StyleProps {
  let style: StyleProps = {};
  for (const r of ranges) {
    if (r.start <= s && r.end >= e) {
      style = mergeStyle(style, r);
    }
  }
  return style;
}

/**
 * 对 [start, end) 区间应用样式补丁。
 * 与现有 range 重叠时切分；样式完全相同的相邻 range 合并；
 * 应用后无任何样式键的区间不产生 range。返回按 start 升序。
 */
export function applyTextStyle(
  ranges: TextRange[],
  start: number,
  end: number,
  patch: TextStylePatch,
): TextRange[] {
  if (end <= start) return ranges.slice();
  const bounds = boundariesOf(ranges, [start, end]);
  const out: TextRange[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const s = bounds[i];
    const e = bounds[i + 1];
    let style = styleAt(ranges, s, e);
    if (s < end && e > start) {
      style = mergeStyle(style, patch);
    }
    if (!hasAnyStyle(style)) continue;
    const last = out[out.length - 1];
    if (last && last.end === s && sameStyle(last, style)) {
      last.end = e;
    } else {
      out.push({ start: s, end: e, ...style });
    }
  }
  return out;
}

/**
 * 查询 [start, end) 区间上的统一样式：整段样式一致（含全无样式 → {}）时返回该样式，
 * 段内样式不一致或空选区返回 null。供工具条决定 toggle 激活态与字号回显。
 */
export function styleOfRange(ranges: TextRange[], start: number, end: number): StyleProps | null {
  if (end <= start) return null;
  const bounds = boundariesOf(ranges, [start, end]);
  let result: StyleProps | null = null;
  for (let i = 0; i + 1 < bounds.length; i++) {
    const s = bounds[i];
    const e = bounds[i + 1];
    if (s < start || e > end) continue;
    const style = styleAt(ranges, s, e);
    if (result === null) {
      result = style;
    } else if (!sameStyle(result, style)) {
      return null;
    }
  }
  return result ?? {};
}

/**
 * 文本编辑提交时的 textStyles 偏移修正。
 * 按「公共前缀 + 公共后缀」diff 出中间变更区 [p, oldMid) → [p, newMid)：
 * - 变更区之前的 range 不动；之后的整体平移 delta；
 * - 端点落入被替换区间的收缩到变更点 p（零宽 range 过滤）；
 * - 因删除而相邻的同样式 range 合并。
 * 无任何位移/增删时返回原数组引用（避免 immer 产出无意义 patch）。
 */
export function shiftTextStyles(oldText: string, newText: string, ranges: TextRange[]): TextRange[] {
  if (oldText === newText) return ranges;
  const oldLen = oldText.length;
  const newLen = newText.length;
  let p = 0;
  const maxP = Math.min(oldLen, newLen);
  while (p < maxP && oldText[p] === newText[p]) p++;
  let s = 0;
  while (s < oldLen - p && s < newLen - p && oldText[oldLen - 1 - s] === newText[newLen - 1 - s]) s++;
  const oldMid = oldLen - s;
  const delta = newLen - oldLen;
  const mapPos = (pos: number): number => {
    if (pos <= p) return pos;
    if (pos >= oldMid) return pos + delta;
    return p;
  };
  let changed = false;
  const out: TextRange[] = [];
  const sorted = ranges.slice().sort((a, b) => a.start - b.start);
  for (const r of sorted) {
    const start = mapPos(r.start);
    const end = mapPos(r.end);
    if (start !== r.start || end !== r.end) changed = true;
    if (end <= start) {
      changed = true;
      continue;
    }
    const last = out[out.length - 1];
    if (last && last.end === start && sameStyle(last, r)) {
      last.end = end;
      changed = true;
    } else {
      out.push({ ...r, start, end });
    }
  }
  return changed ? out : ranges;
}

/**
 * 把 text + textStyles 切成覆盖全文的分段，供 tspan 渲染/导出消费。
 * range 越界部分按 [0, text.length) clamp；无样式段 style 为 {}。
 */
export function segmentText(text: string, ranges: TextRange[]): TextSegment[] {
  const len = text.length;
  if (len === 0) return [{ text: '', start: 0, style: {} }];
  const clamped = ranges
    .map((r) => ({ ...r, start: Math.max(0, r.start), end: Math.min(len, r.end) }))
    .filter((r) => r.end > r.start);
  const bounds = boundariesOf(clamped, [0, len]);
  const out: TextSegment[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const s = bounds[i];
    const e = bounds[i + 1];
    const style = styleAt(clamped, s, e);
    const last = out[out.length - 1];
    if (last && sameStyle(last.style, style)) {
      last.text += text.slice(s, e);
    } else {
      out.push({ text: text.slice(s, e), start: s, style });
    }
  }
  return out;
}

/**
 * segmentText 结果按 '\n' 拆成「行 → 段」结构，供 tspan 渲染/导出共用。
 * 段文本不含换行符（跨行 range 在行边界断开）；空行为空段数组，
 * 渲染侧需自行补占位 tspan 保持行高。start 为相对全文起点的偏移。
 */
export function segmentTextLines(text: string, ranges: TextRange[]): TextSegment[][] {
  const lines: TextSegment[][] = [[]];
  for (const seg of segmentText(text, ranges)) {
    const parts = seg.text.split('\n');
    let offset = seg.start;
    parts.forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part !== '') {
        lines[lines.length - 1].push({ text: part, start: offset, style: seg.style });
      }
      offset += part.length + 1; // +1 为换行符本身；末段多算的 1 不再被消费
    });
  }
  return lines;
}
