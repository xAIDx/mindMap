// Таблица в записи: rows — строки, в каждой строке — ячейки. Первая строка — заголовок.
// Здесь только работа с данными (без экрана) — поэтому легко проверить тестами.
export type TableData = { rows: string[][] };

export const NEW_TABLE: TableData = {
  rows: [
    ['', ''],
    ['', ''],
    ['', ''],
  ],
};

/** привести к ровной сетке: во всех строках одинаковое число ячеек, хотя бы 1×1 */
export function normalizeTable(d: Partial<TableData> | undefined): TableData {
  const rows =
    Array.isArray(d?.rows) && d.rows.length
      ? d.rows.map((r) => (Array.isArray(r) ? r.map(String) : []))
      : [['']];
  const cols = Math.max(1, ...rows.map((r) => r.length));
  return { rows: rows.map((r) => [...r, ...Array(cols - r.length).fill('')]) };
}

export const setCell = (t: TableData, r: number, c: number, v: string): TableData => ({
  rows: t.rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? v : cell)) : row)),
});

/** новая пустая строка после строки `after` */
export const addRow = (t: TableData, after = t.rows.length - 1): TableData => {
  const empty = Array(t.rows[0]?.length ?? 1).fill('');
  const rows = [...t.rows];
  rows.splice(after + 1, 0, empty);
  return { rows };
};

/** новый пустой столбец после столбца `after` */
export const addCol = (t: TableData, after = (t.rows[0]?.length ?? 1) - 1): TableData => ({
  rows: t.rows.map((row) => {
    const r = [...row];
    r.splice(after + 1, 0, '');
    return r;
  }),
});

/** последнюю строку и последний столбец не удаляем — таблица не может стать пустой */
export const removeRow = (t: TableData, r: number): TableData =>
  t.rows.length <= 1 ? t : { rows: t.rows.filter((_, i) => i !== r) };

export const removeCol = (t: TableData, c: number): TableData =>
  (t.rows[0]?.length ?? 0) <= 1 ? t : { rows: t.rows.map((row) => row.filter((_, j) => j !== c)) };

/** таблица → Markdown (для экспорта .md; Obsidian и GitHub покажут её таблицей) */
export function tableToMarkdown(t: TableData): string {
  const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim() || ' ';
  const [head, ...body] = t.rows;
  if (!head) return '';
  const line = (r: string[]) => `| ${r.map(cell).join(' | ')} |`;
  return [line(head), `| ${head.map(() => '---').join(' | ')} |`, ...body.map(line)].join('\n');
}
