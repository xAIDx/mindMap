// Где лежат заметки на «Доске детектива», если ты их передвинул.
// Хранится в settings одной строкой JSON: {"p12":[140,-30], "f3":[0,80], ...}
import type { Point } from './graphLayout';

export const BOARD_KEY = 'board_positions';

export type Box = { minX: number; minY: number; width: number; height: number };

/** строка из базы → Map; битая или пустая строка → пустая карта */
export function parsePositions(raw: string | null | undefined): Map<string, Point> {
  const out = new Map<string, Point>();
  if (!raw) return out;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    for (const [id, v] of Object.entries(obj)) {
      if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number') out.set(id, { x: v[0], y: v[1] });
    }
  } catch {
    // старое/сломанное значение — просто раскладываем заново
  }
  return out;
}

/** Map → строка для базы (координаты округляем, чтобы строка была короче) */
export function serializePositions(pos: Map<string, Point>): string {
  const obj: Record<string, [number, number]> = {};
  for (const [id, p] of pos) obj[id] = [Math.round(p.x), Math.round(p.y)];
  return JSON.stringify(obj);
}

/** не даём утащить заметку за край доски */
export function clampToBox(p: Point, box: Box, margin = 40): Point {
  return {
    x: Math.min(box.minX + box.width - margin, Math.max(box.minX + margin, p.x)),
    y: Math.min(box.minY + box.height - margin, Math.max(box.minY + margin, p.y)),
  };
}

/** расширить рамку во все стороны — запас места, куда можно тащить заметки */
export function growBox(b: Box, extra: number): Box {
  return { minX: b.minX - extra, minY: b.minY - extra, width: b.width + extra * 2, height: b.height + extra * 2 };
}
