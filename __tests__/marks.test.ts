import { describe, expect, it } from '@jest/globals';
import { isTinyMark, markPaths, type Mark } from '../lib/marks';

describe('отметки на фото', () => {
  it('стрелка: древко и наконечник в пикселях', () => {
    const m: Mark = { kind: 'arrow', color: '#fff', pts: [0, 0.5, 1, 0.5] };
    const { stroke, fill } = markPaths(m, 200, 100);
    expect(stroke.startsWith('M0.0 50.0L')).toBe(true);
    // кончик стрелки — в правой точке
    expect(fill.startsWith('M200.0 50.0')).toBe(true);
  });

  it('линия от руки собирается из всех точек', () => {
    const m: Mark = { kind: 'line', color: '#fff', pts: [0, 0, 0.5, 0.5, 1, 1] };
    expect(markPaths(m, 100, 100).stroke).toBe('M0.0 0.0L50.0 50.0L100.0 100.0');
  });

  it('случайное касание не сохраняется', () => {
    expect(isTinyMark({ kind: 'arrow', color: '#fff', pts: [0.5, 0.5, 0.51, 0.5] }, 300, 300)).toBe(true);
    expect(isTinyMark({ kind: 'circle', color: '#fff', pts: [0.1, 0.1, 0.5, 0.5] }, 300, 300)).toBe(false);
  });
});
