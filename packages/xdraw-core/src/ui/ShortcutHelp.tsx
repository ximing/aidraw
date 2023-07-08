import { useEditorStore } from '../editor/context';

interface HelpRow {
  action: string;
  keys: string;
}

interface HelpGroup {
  title: string;
  rows: HelpRow[];
}

/**
 * 快捷键速查表：内容与 useKeyboard(resolveShortcut) / Canvas 滚轮 / 双击编辑 的实际行为保持一致。
 * ⌘ 代表 Cmd(macOS)/Ctrl(Windows·Linux) —— resolveShortcut 对二者同等处理。
 */
const GROUPS: HelpGroup[] = [
  {
    title: '通用',
    rows: [
      { action: '撤销', keys: '⌘Z' },
      { action: '重做', keys: '⌘⇧Z / Ctrl+Y' },
      { action: '删除', keys: 'Delete / Backspace' },
      { action: '复制', keys: '⌘C' },
      { action: '粘贴', keys: '⌘V' },
      { action: '创建副本', keys: '⌘D' },
      { action: '全选', keys: '⌘A' },
      { action: '组合', keys: '⌘G' },
      { action: '取消组合', keys: '⌘⇧G' },
      { action: '打开文档抽屉', keys: '⌘O' },
      { action: '微移（Shift ×10）', keys: '方向键' },
    ],
  },
  {
    title: '视图',
    rows: [
      { action: '缩放', keys: '⌘ + 滚轮' },
      { action: '平移', keys: '滚轮' },
      { action: '抓手平移', keys: '按住 Space 拖拽' },
      { action: '命令面板', keys: '⌘K' },
      { action: '快捷键帮助', keys: '?' },
    ],
  },
  {
    title: '编辑',
    rows: [
      { action: '编辑节点文本', keys: '双击节点' },
      { action: '编辑边标签', keys: '双击边' },
      { action: '退出格式刷 / 退出编辑 / 清空选区', keys: 'Esc' },
    ],
  },
];

/**
 * ? 快捷键速查浮层：居中静态两列表（左列「通用」，右列「视图」+「编辑」）；
 * Esc / 点击遮罩 / × 关闭。浮层无输入框，Esc 由全局 handleKeyDown 处理（helpOpen 优先关闭）。
 */
export function ShortcutHelp() {
  const open = useEditorStore((s) => s.helpOpen);
  const setHelpOpen = useEditorStore((s) => s.setHelpOpen);

  if (!open) return null;
  const close = () => setHelpOpen(false);

  const renderGroup = (g: HelpGroup) => (
    <div key={g.title}>
      <div
        className="px-1 pb-1 text-caption font-medium opacity-60"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        {g.title}
      </div>
      <div className="flex flex-col py-1">
        {g.rows.map((r) => (
          <div key={r.action} className="flex items-center justify-between gap-4 px-1 py-1 text-body">
            <span>{r.action}</span>
            <kbd
              className="rounded-s px-1.5 py-0.5 text-caption whitespace-nowrap"
              style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-default)' }}
            >
              {r.keys}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      data-testid="shortcut-help-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'var(--bg-scrim)' }}
      onPointerDown={close}
    >
      <div
        data-testid="shortcut-help"
        role="dialog"
        aria-label="快捷键速查"
        className="menu-pop w-[520px] overflow-hidden rounded-l border shadow-3"
        style={{
          background: 'var(--bg-overlay)',
          borderColor: 'var(--border-default)',
          color: 'var(--text-primary)',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-3 py-2"
          style={{ borderBottom: '1px solid var(--border-default)' }}
        >
          <span className="text-title font-semibold">快捷键</span>
          <button
            type="button"
            data-testid="shortcut-help-close"
            aria-label="关闭"
            onClick={close}
            className="cursor-pointer rounded-s px-2 py-0.5 text-body transition-colors duration-[var(--dur-fast)] hover:bg-hover"
            style={{ color: 'var(--text-primary)' }}
          >
            ×
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 p-3">
          <div className="flex flex-col">{renderGroup(GROUPS[0]!)}</div>
          <div className="flex flex-col gap-3">
            {renderGroup(GROUPS[1]!)}
            {renderGroup(GROUPS[2]!)}
          </div>
        </div>
      </div>
    </div>
  );
}
