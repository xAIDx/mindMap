import { describe, expect, it } from '@jest/globals';
import { expandRows, groupPhotoRows } from '../lib/photoRows';
import type { Block } from '../db/blocks';

const b = (id: number, type: string) => ({ id, type, page_id: 1, sort: id, content: '{}' }) as unknown as Block;

describe('photoRows', () => {
  it('фото подряд — по два в ряд, остальное по одному', () => {
    const rows = groupPhotoRows([b(1, 'link'), b(2, 'image'), b(3, 'image'), b(4, 'image'), b(5, 'text')], 2);
    expect(rows.map((r) => r.blocks.map((x) => x.id))).toEqual([[1], [2, 3], [4], [5]]);
  });

  it('на телефоне (perRow = 1) ничего не склеивается', () => {
    const rows = groupPhotoRows([b(1, 'image'), b(2, 'image')], 1);
    expect(rows.map((r) => r.blocks.length)).toEqual([1, 1]);
  });

  it('после перетаскивания рядов порядок блоков восстанавливается', () => {
    const rows = groupPhotoRows([b(1, 'text'), b(2, 'image'), b(3, 'image')], 2);
    expect(expandRows([2, 1], rows)).toEqual([2, 3, 1]);
  });
});
