import { Component, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { pushError } from '../dev/errors';

// M1 过渡：autosave 已迁出库至 apps/demo，键名暂内联保持崩溃横幅行为不变；
// Task 5 按计划删除该 localStorage 读取分支（spec §7 推论）
const LAST_SAVE_KEY = 'aidraw-last-save';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/** 读取最近自动保存时间并格式化为 HH:MM:SS；无记录或损坏返回 null */
function lastSaveText(): string | null {
  try {
    const raw = localStorage.getItem(LAST_SAVE_KEY);
    if (!raw) return null;
    const t = Number(raw);
    if (!Number.isFinite(t)) return null;
    const d = new Date(t);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch {
    return null;
  }
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    pushError(`${error.name}: ${error.message}`);
  }

  render() {
    if (this.state.hasError) {
      const savedAt = lastSaveText();
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 'var(--space-4)',
            width: '100%',
            height: '100%',
            background: 'var(--canvas-bg)',
            color: 'var(--text)',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24 }}>画布崩溃</h1>
          <p style={{ margin: 0 }}>画布渲染时发生错误，请点击下方按钮重载页面。</p>
          {/* 崩溃横幅：danger 系底色 + --shadow-2（spec §7） */}
          <p
            data-testid="crash-save-banner"
            style={{
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              padding: 'var(--space-2) var(--space-3)',
              fontSize: 'var(--font-13)',
              color: 'var(--danger)',
              background: 'var(--danger-bg)',
              border: '1px solid var(--danger)',
              borderRadius: 'var(--radius-l)',
              boxShadow: 'var(--shadow-2)',
            }}
          >
            <TriangleAlert size={14} aria-hidden />
            {savedAt ? `已自动保存至 ${savedAt}，重载后将恢复该版本。` : '本次会话尚无自动保存记录。'}
          </p>
          <button
            type="button"
            onClick={() => location.reload()}
            style={{
              padding: 'var(--space-2) 20px',
              borderRadius: 'var(--radius-l)',
              border: '1px solid var(--panel-border)',
              background: 'var(--accent)',
              color: 'var(--accent-text)',
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            重载
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
