import type { SQLiteDatabase } from 'expo-sqlite';
import { normalize } from './search';

// Ссылки между записями: [[Название записи]] в тексте

/** найти запись по названию (без учёта регистра и ё/е) */
export async function findPageByTitle(db: SQLiteDatabase, title: string) {
  const want = normalize(title).trim();
  if (!want) return null;
  const rows = await db.getAllAsync<{ id: number; title: string }>(
    'SELECT id, title FROM pages WHERE deleted_at IS NULL'
  );
  return rows.find((r) => normalize(r.title).trim() === want)?.id ?? null;
}

export type Backlink = { id: number; title: string; folder_name: string; folder_color: string };

/** записи, в тексте которых есть [[название этой записи]] */
export async function getBacklinks(db: SQLiteDatabase, pageId: number, title: string): Promise<Backlink[]> {
  const t = title.trim();
  if (!t) return [];
  const rows = await db.getAllAsync<Backlink & { content: string }>(
    `SELECT p.id, p.title, f.name AS folder_name, f.color AS folder_color, b.content
     FROM blocks b
     JOIN pages p ON p.id = b.page_id
     JOIN folders f ON f.id = p.folder_id
     WHERE b.type = 'text' AND p.deleted_at IS NULL AND p.id != ? AND b.content LIKE '%[[%'`,
    pageId
  );
  const want = normalize(t);
  const seen = new Map<number, Backlink>();
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    let text = '';
    try {
      text = JSON.parse(r.content).text ?? '';
    } catch {
      continue;
    }
    const re = /\[\[([^\[\]\n]{1,80})\]\]/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (normalize(m[1]).trim() === want) {
        seen.set(r.id, { id: r.id, title: r.title, folder_name: r.folder_name, folder_color: r.folder_color });
        break;
      }
    }
  }
  return [...seen.values()];
}
