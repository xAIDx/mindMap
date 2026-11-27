import { describe, expect, it } from '@jest/globals';
import { clampToBox, growBox, parsePositions, serializePositions } from '../lib/boardPositions';

describe('boardPositions', () => {
  it('сохраняет и читает обратно', () => {
    const m = new Map([
      ['p1', { x: 10.4, y: -20.6 }],
      ['f2', { x: 0, y: 5 }],
    ]);
    const back = parsePositions(serializePositions(m));
    expect(back.get('p1')).toEqual({ x: 10, y: -21 });
    expect(back.get('f2')).toEqual({ x: 0, y: 5 });
  });

  it('битая строка — пустая карта', () => {
    expect(parsePositions('{oops').size).toBe(0);
    expect(parsePositions(null).size).toBe(0);
    expect(parsePositions('{"a":"x"}').size).toBe(0);
  });

  it('не выпускает за край доски', () => {
    const box = { minX: 0, minY: 0, width: 100, height: 100 };
    expect(clampToBox({ x: -50, y: 500 }, box, 10)).toEqual({ x: 10, y: 90 });
    expect(clampToBox({ x: 50, y: 50 }, box, 10)).toEqual({ x: 50, y: 50 });
  });

  it('расширяет рамку', () => {
    expect(growBox({ minX: 0, minY: 0, width: 10, height: 10 }, 5)).toEqual({ minX: -5, minY: -5, width: 20, height: 20 });
  });
});
