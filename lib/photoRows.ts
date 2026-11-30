// ПК: фото, идущие подряд, ставим в ряд по 2 — на широком экране так меньше пустого места.
// Каждый ряд — один элемент списка (его можно перетаскивать целиком).
import type { Block } from '../db/blocks';

export type BlockRow = { id: number; blocks: Block[] };

export function groupPhotoRows(blocks: Block[], perRow: number): BlockRow[] {
  const rows: BlockRow[] = [];
  for (const b of blocks) {
    const last = rows[rows.length - 1];
    const photo = b.type === 'image';
    if (photo && perRow > 1 && last && last.blocks[0].type === 'image' && last.blocks.length < perRow) {
      last.blocks.push(b);
    } else {
      rows.push({ id: b.id, blocks: [b] });
    }
  }
  return rows;
}

/** порядок рядов → порядок блоков (для сохранения после перетаскивания) */
export function expandRows(rowIds: number[], rows: BlockRow[]): number[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return rowIds.flatMap((id) => byId.get(id)?.blocks.map((b) => b.id) ?? []);
}
