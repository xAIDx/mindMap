import { describe, expect, it } from '@jest/globals';
import {
  addCol,
  addRow,
  normalizeTable,
  removeCol,
  removeRow,
  setCell,
  tableToMarkdown,
} from '../lib/table';

const t = {
  rows: [
    ['Карта', 'Агент'],
    ['Ascent', 'Sova'],
  ],
};

describe('таблица', () => {
  it('добавляет строку и столбец в нужное место', () => {
    expect(addRow(t, 0).rows).toEqual([
      ['Карта', 'Агент'],
      ['', ''],
      ['Ascent', 'Sova'],
    ]);
    expect(addCol(t, 0).rows).toEqual([
      ['Карта', '', 'Агент'],
      ['Ascent', '', 'Sova'],
    ]);
  });

  it('удаляет, но не до пустой таблицы', () => {
    expect(removeRow(t, 1).rows).toEqual([['Карта', 'Агент']]);
    expect(removeRow({ rows: [['a']] }, 0).rows).toEqual([['a']]);
    expect(removeCol(t, 0).rows).toEqual([['Агент'], ['Sova']]);
  });

  it('меняет одну ячейку', () => {
    expect(setCell(t, 1, 1, 'Viper').rows[1]).toEqual(['Ascent', 'Viper']);
  });

  it('чинит кривые данные', () => {
    expect(normalizeTable({ rows: [['a', 'b'], ['c']] }).rows).toEqual([
      ['a', 'b'],
      ['c', ''],
    ]);
    expect(normalizeTable(undefined).rows).toEqual([['']]);
  });

  it('экспорт в Markdown', () => {
    expect(
      tableToMarkdown({
        rows: [
          ['A', 'B|C'],
          ['1', ''],
        ],
      })
    ).toBe('| A | B\\|C |\n| --- | --- |\n| 1 |   |');
  });
});
