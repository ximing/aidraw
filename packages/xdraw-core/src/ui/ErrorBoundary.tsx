import { Component, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { pushError } from '../dev/errors';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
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
            重载后未保存的更改将丢失。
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
