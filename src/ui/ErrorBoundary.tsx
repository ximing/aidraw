import { Component, type ReactNode } from 'react';
import { pushError } from '../dev/bridge';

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
            gap: 16,
            width: '100%',
            height: '100%',
            background: 'var(--canvas-bg)',
            color: 'var(--text)',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24 }}>画布崩溃</h1>
          <p style={{ margin: 0 }}>画布渲染时发生错误，请点击下方按钮重载页面。</p>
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
