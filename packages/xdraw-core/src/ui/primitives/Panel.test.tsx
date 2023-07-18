// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Panel, SectionDivider, SectionTitle } from './Panel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

describe('Panel', () => {
  it('纵向可滚动（overflow-y-auto），token 底色/边框', () => {
    const { container } = render(<Panel>内容</Panel>);
    const aside = container.querySelector('aside')!;
    expect(aside.className).toContain('overflow-y-auto');
    expect(aside.style.background).toBe('var(--bg-panel)');
    expect(aside.style.borderColor).toBe('var(--border-default)');
  });
});

describe('SectionTitle', () => {
  it('caption 档 + 500 + secondary，不大写（v0.8 §2）', () => {
    render(<SectionTitle>属性</SectionTitle>);
    const el = screen.getByText('属性');
    expect(el.className).toContain('text-caption');
    expect(el.className).toContain('font-medium');
    expect(el.className).toContain('text-secondary');
    expect(el.className).not.toContain('uppercase');
  });
});

describe('SectionDivider', () => {
  it('渲染 1px 分隔线（--border-default）', () => {
    render(
      <Panel>
        <SectionTitle>甲</SectionTitle>
        <SectionDivider />
        <SectionTitle>乙</SectionTitle>
      </Panel>,
    );
    const sep = screen.getByRole('separator');
    expect(sep.className).toContain('h-px');
    expect(sep.style.background).toBe('var(--border-default)');
  });
});
