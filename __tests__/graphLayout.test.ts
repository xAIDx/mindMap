import { describe, expect, it } from '@jest/globals';
import { bounds, layoutGraph, type GraphEdge, type GraphNode } from '../lib/graphLayout';

const node = (id: string, kind: GraphNode['kind'] = 'page'): GraphNode => ({ id, kind, label: id, color: '#000' });
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('layoutGraph', () => {
  it('связанные узлы оказываются ближе несвязанных', () => {
    const nodes = ['s', 'a', 'b', 'x', 'y'].map((id) => node(id));
    const edges: GraphEdge[] = [
      { a: 's', b: 'a', kind: 'tree' },
      { a: 's', b: 'b', kind: 'tree' },
      { a: 'x', b: 'y', kind: 'tree' },
    ];
    const p = layoutGraph(nodes, edges);
    expect(dist(p.get('s')!, p.get('a')!)).toBeLessThan(dist(p.get('a')!, p.get('x')!));
    expect(dist(p.get('x')!, p.get('y')!)).toBeLessThan(dist(p.get('s')!, p.get('y')!));
  });

  it('одинаковая картинка при каждом открытии', () => {
    const nodes = ['a', 'b', 'c'].map((id) => node(id));
    const edges: GraphEdge[] = [{ a: 'a', b: 'b', kind: 'link' }];
    expect([...layoutGraph(nodes, edges).values()]).toEqual([...layoutGraph(nodes, edges).values()]);
  });

  it('все координаты — настоящие числа, рамка охватывает всё', () => {
    const nodes = Array.from({ length: 60 }, (_, i) => node(String(i)));
    const edges: GraphEdge[] = nodes.slice(1).map((nd) => ({ a: '0', b: nd.id, kind: 'tree' }));
    const p = layoutGraph(nodes, edges);
    for (const v of p.values()) expect(Number.isFinite(v.x) && Number.isFinite(v.y)).toBe(true);
    const b = bounds(p);
    for (const v of p.values()) {
      expect(v.x).toBeGreaterThanOrEqual(b.minX);
      expect(v.y).toBeLessThanOrEqual(b.minY + b.height);
    }
  });

  it('пустая карта не падает', () => {
    expect(layoutGraph([], []).size).toBe(0);
    expect(bounds(new Map()).width).toBe(1);
  });
});
