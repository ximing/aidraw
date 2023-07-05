import { describe, it, expect } from 'vitest';
import { inputSurfaceClass, inputClass } from './shared';

// 规范 §6.3 Input 五态矩阵：样式就绪性断言（无调用点的态只落 shared 样式，不接调用）
describe('inputSurfaceClass（规范 §6.3 五态）', () => {
  it('default：bg-control + border-line-strong + 主文字 + 过渡 token', () => {
    expect(inputSurfaceClass).toContain('bg-control');
    expect(inputSurfaceClass).toContain('border-line-strong');
    expect(inputSurfaceClass).toContain('text-primary');
    expect(inputSurfaceClass).toContain('duration-[var(--dur-fast)]');
  });

  it('placeholder：次要文字色', () => {
    expect(inputSurfaceClass).toContain('placeholder:text-secondary');
  });

  it('hover：border-line-hover', () => {
    expect(inputSurfaceClass).toContain('hover:border-line-hover');
  });

  it('focus-visible：accent 边框 + shadow-focus 外环，无默认 outline', () => {
    expect(inputSurfaceClass).toContain('focus-visible:border-accent');
    expect(inputSurfaceClass).toContain('focus-visible:shadow-focus');
    expect(inputSurfaceClass).toContain('outline-none');
  });

  it('disabled：hover 灰底 + 次要文字 + 默认边框（规范 §6.3，非 opacity 方案）', () => {
    expect(inputSurfaceClass).toContain('disabled:bg-hover');
    expect(inputSurfaceClass).toContain('disabled:text-secondary');
    expect(inputSurfaceClass).toContain('disabled:border-line');
    expect(inputSurfaceClass).toContain('disabled:cursor-not-allowed');
  });

  it('readonly：透明底 + 默认边框 + 次要文字', () => {
    expect(inputSurfaceClass).toContain('read-only:bg-transparent');
    expect(inputSurfaceClass).toContain('read-only:border-line');
    expect(inputSurfaceClass).toContain('read-only:text-secondary');
  });

  it('invalid：danger 边框 + danger 系焦点环（aria-invalid 复合变体压过默认 focus）', () => {
    expect(inputSurfaceClass).toContain('aria-invalid:border-danger');
    expect(inputSurfaceClass).toContain('aria-invalid:focus-visible:border-danger');
    expect(inputSurfaceClass).toContain('aria-invalid:focus-visible:shadow-focus-danger');
  });

  it('inputClass = 表面 + 28px 控件高', () => {
    expect(inputClass).toContain(inputSurfaceClass);
    expect(inputClass).toContain('h-control-m');
  });
});
