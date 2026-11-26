// Отметки на фото: стрелки, линии от руки и круги.
// Координаты хранятся в долях от размера фото (0..1) — так они ложатся ровно
// и на маленькую карточку в записи, и на фото во весь экран.

export type MarkKind = 'arrow' | 'line' | 'circle';
export type Mark = { kind: MarkKind; color: string; pts: number[] };

export const MARK_COLORS = ['#E24B4A', '#FAC775', '#FFFFFF', '#5DCAA5', '#378ADD'];

/** толщина линии для картинки такого размера */
export function strokeFor(w: number, h: number) {
  return Math.max(2.5, Math.min(w, h) * 0.012);
}

/** SVG-путь отметки в пикселях. Для стрелки — линия + наконечник отдельно */
export function markPaths(m: Mark, w: number, h: number) {
  const p = (i: number) => [m.pts[i] * w, m.pts[i + 1] * h] as const;
  const sw = strokeFor(w, h);

  if (m.kind === 'line') {
    let d = '';
    for (let i = 0; i + 1 < m.pts.length; i += 2) {
      const [x, y] = p(i);
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return { stroke: d, fill: '' };
  }

  const [x1, y1] = p(0);
  const [x2, y2] = p(2);

  if (m.kind === 'circle') {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.max(Math.abs(x2 - x1) / 2, 1);
    const ry = Math.max(Math.abs(y2 - y1) / 2, 1);
    // эллипс двумя дугами
    return {
      stroke: `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`,
      fill: '',
    };
  }

  // стрелка: древко до основания наконечника + треугольник
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const head = Math.min(sw * 4.5, len * 0.6);
  const half = head * 0.55;
  const bx = x2 - ux * head;
  const by = y2 - uy * head;
  const lx = bx - uy * half;
  const ly = by + ux * half;
  const rx = bx + uy * half;
  const ry = by - ux * half;
  return {
    stroke: `M${x1.toFixed(1)} ${y1.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`,
    fill: `M${x2.toFixed(1)} ${y2.toFixed(1)}L${lx.toFixed(1)} ${ly.toFixed(1)}L${rx.toFixed(1)} ${ry.toFixed(1)}Z`,
  };
}

/** слишком маленькая отметка (случайное касание) — не сохраняем */
export function isTinyMark(m: Mark, w: number, h: number) {
  if (m.pts.length < 4) return true;
  if (m.kind === 'line') return m.pts.length < 6;
  return Math.hypot((m.pts[2] - m.pts[0]) * w, (m.pts[3] - m.pts[1]) * h) < 10;
}
