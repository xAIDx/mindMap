// Раскладка «карты связей»: узлы отталкиваются друг от друга, а связи тянут их вместе,
// как пружинки. Через пару сотен шагов картинка успокаивается — связанное оказывается рядом.
// (Алгоритм Фрюхтермана — Рейнгольда, упрощённый.)

export type NodeKind = 'section' | 'folder' | 'page' | 'tag';
export type GraphNode = { id: string; kind: NodeKind; label: string; color: string; /** первое фото записи */ image?: string };
export type EdgeKind = 'tree' | 'tag' | 'link';
export type GraphEdge = { a: string; b: string; kind: EdgeKind };
export type Point = { x: number; y: number };

export const NODE_RADIUS: Record<NodeKind, number> = { section: 30, folder: 20, page: 9, tag: 7 };

// одинаковые «случайные» числа при каждом открытии — карта не прыгает
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// длина «пружинки» по типу связи: раздел—папка дальше, запись—метка ближе
const EDGE_LEN: Record<EdgeKind, number> = { tree: 90, tag: 70, link: 110 };
const EDGE_PULL: Record<EdgeKind, number> = { tree: 1, tag: 0.5, link: 0.6 };

export function layoutGraph(nodes: GraphNode[], edges: GraphEdge[], seed = 7): Map<string, Point> {
  const n = nodes.length;
  const pos = new Map<string, Point>();
  if (!n) return pos;
  const rand = rng(seed);
  const spread = Math.sqrt(n) * 70;
  const index = new Map(nodes.map((nd, i) => [nd.id, i]));
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = (rand() - 0.5) * spread;
    ys[i] = (rand() - 0.5) * spread;
  }
  const es = edges
    .map((e) => ({ a: index.get(e.a), b: index.get(e.b), kind: e.kind }))
    .filter((e): e is { a: number; b: number; kind: EdgeKind } => e.a !== undefined && e.b !== undefined);

  // чем больше узлов, тем меньше шагов — чтобы телефон не думал долго
  const iterations = n < 120 ? 300 : n < 300 ? 160 : 90;
  const repulse = 2600;
  let temp = spread / 4;
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);

  for (let it = 0; it < iterations; it++) {
    dx.fill(0);
    dy.fill(0);
    // все отталкиваются от всех
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let vx = xs[i] - xs[j];
        let vy = ys[i] - ys[j];
        let d2 = vx * vx + vy * vy;
        if (d2 < 0.01) {
          vx = rand() - 0.5;
          vy = rand() - 0.5;
          d2 = 0.01;
        }
        const f = repulse / d2;
        dx[i] += vx * f;
        dy[i] += vy * f;
        dx[j] -= vx * f;
        dy[j] -= vy * f;
      }
    }
    // связи тянут к нужной длине
    for (const e of es) {
      const vx = xs[e.a] - xs[e.b];
      const vy = ys[e.a] - ys[e.b];
      const d = Math.sqrt(vx * vx + vy * vy) || 0.01;
      const f = ((d - EDGE_LEN[e.kind]) / d) * 0.1 * EDGE_PULL[e.kind];
      dx[e.a] -= vx * f * 10;
      dy[e.a] -= vy * f * 10;
      dx[e.b] += vx * f * 10;
      dy[e.b] += vy * f * 10;
    }
    // лёгкое притяжение к центру — чтобы отдельные кусочки не улетали
    for (let i = 0; i < n; i++) {
      dx[i] -= xs[i] * 0.02;
      dy[i] -= ys[i] * 0.02;
      const len = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1;
      const step = Math.min(len, temp);
      xs[i] += (dx[i] / len) * step;
      ys[i] += (dy[i] / len) * step;
    }
    temp = Math.max(1, temp * 0.97);
  }

  nodes.forEach((nd, i) => pos.set(nd.id, { x: xs[i], y: ys[i] }));
  return pos;
}

/** рамка вокруг всех узлов (с запасом под подписи) */
export function bounds(pos: Map<string, Point>, pad = 60) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pos.values()) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (minX === Infinity) return { minX: 0, minY: 0, width: 1, height: 1 };
  return { minX: minX - pad, minY: minY - pad, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 };
}
