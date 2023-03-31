import { Component, type ReactNode } from 'react';
import { pushError } from '../dev/bridge';
import { LAST_SAVE_KEY } from '../persistence/autosave';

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
            gap: 16,
            width: '100%',
            height: '100%',
            background: 'var(--canvas-bg)',
            color: 'var(--text)',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24 }}>画布崩溃</h1>
          <p style={{ margin: 0 }}>画布渲染时发生错误，请点击下方按钮重载页面。</p>
          <p data-testid="crash-save-banner" style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>
            {savedAt ? `已自动保存至 ${savedAt}，重载后将恢复该版本。` : '本次会话尚无自动保存记录。'}
          </p>
          <button
            type="button"
            onClick={() => location.reload()}
            style={{
              padding: '8px 20px',
              borderRadius: 8,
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
