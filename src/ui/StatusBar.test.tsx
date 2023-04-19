// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { StatusBar } from './StatusBar';
import { useEditorStore } from '../store/editorStore';
import { createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

function emptyState(): EditorState {
  const page = createPage('P1', pid);
  return {
    doc: { version: DOC_VERSION, name: 'test-doc', pages: [page] },
    selection: { nodeIds: [], edgeIds: [] },
    meta: { currentPageId: pid },
  };
}

function resetStore(): void {
  useEditorStore.setState({
    state: emptyState(),
    viewport: { x: 0, y: 0, zoom: 1 },
    tool: { name: 'idle' },
    past: [],
    future: [],
    transient: null,
    snapToGrid: true,
    helpOpen: false,
    paletteOpen: false,
  });
}

afterEach(cleanup);

describe('StatusBar', () => {
  beforeEach(() => resetStore());

  it('32px 底栏（h-8，--panel-bg），渲染三控件：ZoomControls / 网格吸附 / 速查', () => {
    render(<StatusBar />);
    const bar = screen.getByTestId('status-bar');
    expect(bar.className).toContain('h-8');
    expect(bar.style.background).toBe('var(--panel-bg)');
    // 左：ZoomControls（testid 全保留）
    expect(screen.getByTestId('zoom-controls')).not.toBeNull();
    expect(screen.getByTestId('zoom-out')).not.toBeNull();
    expect(screen.getByTestId('zoom-in')).not.toBeNull();
    expect(screen.getByTestId('zoom-menu')).not.toBeNull();
    // 右：网格吸附开关 + ? 速查按钮
    expect(screen.getByTestId('snap-to-grid-toggle')).not.toBeNull();
    expect(screen.getByTestId('shortcut-help-button')).not.toBeNull();
  });

  it('ZoomControls 不再是画布浮层（无 absolute 定位）', () => {
    render(<StatusBar />);
    expect(screen.getByTestId('zoom-controls').className).not.toContain('absolute');
  });

  it('缩放菜单展开后 preset 与 zoom-fit 可用', () => {
    render(<StatusBar />);
    fireEvent.click(screen.getByTestId('zoom-menu'));
    expect(screen.getByTestId('zoom-preset-50')).not.toBeNull();
    expect(screen.getByTestId('zoom-preset-100')).not.toBeNull();
    expect(screen.getByTestId('zoom-preset-200')).not.toBeNull();
    expect(screen.getByTestId('zoom-preset-400')).not.toBeNull();
    expect(screen.getByTestId('zoom-fit')).not.toBeNull();
  });

  it('真实指针序列（pointerdown→click）点 preset：缩放生效且菜单关闭', () => {
    // zoomBy 需要画布元素提供视口尺寸；happy-dom 下补一个桩（rect 全 0 即可，zoom 因子不受影响）
    render(
      <>
        <div data-testid="canvas" />
        <StatusBar />
      </>,
    );
    fireEvent.click(screen.getByTestId('zoom-menu'));
    const preset = screen.getByTestId('zoom-preset-200');
    // 真实浏览器中 click 之前必发 pointerdown；window 级关闭监听不得抢先卸载菜单
    fireEvent.pointerDown(preset);
    fireEvent.click(preset);
    expect(useEditorStore.getState().viewport.zoom).toBe(2);
    expect(screen.queryByTestId('zoom-preset-200')).toBeNull();
  });

  it('真实指针序列再点 % 按钮：菜单关闭（而非关了又开）', () => {
    render(<StatusBar />);
    const menuBtn = screen.getByTestId('zoom-menu');
    fireEvent.click(menuBtn);
    expect(screen.getByTestId('zoom-fit')).not.toBeNull();
    fireEvent.pointerDown(menuBtn);
    fireEvent.click(menuBtn);
    expect(screen.queryByTestId('zoom-fit')).toBeNull();
  });

  it('点击菜单外部（window pointerdown）关闭菜单', () => {
    render(<StatusBar />);
    fireEvent.click(screen.getByTestId('zoom-menu'));
    expect(screen.getByTestId('zoom-fit')).not.toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId('zoom-fit')).toBeNull();
  });

  it('网格吸附开关：aria-pressed 跟随 snapToGrid，点击翻转 store', () => {
    render(<StatusBar />);
    const btn = screen.getByTestId('snap-to-grid-toggle');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(btn);
    expect(useEditorStore.getState().snapToGrid).toBe(false);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(btn);
    expect(useEditorStore.getState().snapToGrid).toBe(true);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('? 速查按钮：点击 setHelpOpen(true)，非 toggle（无 aria-pressed）', () => {
    render(<StatusBar />);
    const btn = screen.getByTestId('shortcut-help-button');
    expect(btn.getAttribute('aria-pressed')).toBeNull();
    fireEvent.click(btn);
    expect(useEditorStore.getState().helpOpen).toBe(true);
  });

  it('? 速查按钮与命令面板互斥：面板开时点 ? → paletteOpen false', () => {
    useEditorStore.setState({ paletteOpen: true });
    render(<StatusBar />);
    fireEvent.click(screen.getByTestId('shortcut-help-button'));
    expect(useEditorStore.getState().paletteOpen).toBe(false);
    expect(useEditorStore.getState().helpOpen).toBe(true);
  });
});
