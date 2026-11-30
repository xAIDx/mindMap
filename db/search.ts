import type { SQLiteDatabase } from 'expo-sqlite';
import { PAGE_EXTRAS, type PageWithFolder } from './pages';
import { getAllFolders, getSections, type Folder, type FolderWithSection } from './folders';

// Поиск делаем в JS, а не через SQL LIKE: SQLite не умеет без учёта регистра для кириллицы
export type SearchIndex = {
  pages: (PageWithFolder & { haystack: string })[];
  sections: Folder[];
  folders: FolderWithSection[];
};

export function normalize(s: string) {
  return s.toLowerCase().replace(/ё/g, 'е');
}

// Достаём из JSON блока только то, что видит человек (без адресов файлов и цветов)
function blockText(json: string) {
  try {
    const d = JSON.parse(json);
    const parts: string[] = [];
    for (const k of ['text', 'title', 'author', 'site', 'code', 'caption'])
      if (typeof d[k] === 'string') parts.push(d[k]);
    if (Array.isArray(d.items)) for (const it of d.items) if (it?.text) parts.push(it.text);
    // ячейки таблицы тоже ищутся
    if (Array.isArray(d.rows))
      for (const row of d.rows)
        if (Array.isArray(row)) parts.push(...row.filter((c: unknown) => typeof c === 'string'));
    return parts.join(' ');
  } catch {
    return '';
  }
}

export async function getSearchIndex(db: SQLiteDatabase): Promise<SearchIndex> {
  const rows = await db.getAllAsync<PageWithFolder & { body: string | null }>(
    `SELECT p.*, f.name AS folder_name, f.color AS folder_color, ${PAGE_EXTRAS},
       (SELECT GROUP_CONCAT(b.content, char(30)) FROM blocks b WHERE b.page_id = p.id) AS body
     FROM pages p JOIN folders f ON f.id = p.folder_id
     WHERE p.deleted_at IS NULL
     ORDER BY p.updated_at DESC`
  );
  const pages = rows.map(({ body, ...p }) => ({
    ...p,
    haystack: normalize(
      [
        p.title,
        p.folder_name,
        p.tags ?? '',
        ...(body ? body.split('\x1e').map(blockText) : []),
      ].join(' ')
    ),
  }));
  const [sections, folders] = await Promise.all([getSections(db), getAllFolders(db)]);
  return { pages, sections, folders };
}

// Все слова запроса должны встретиться: «ascent смоки» найдёт лайнап со смоками на Ascent
export function runSearch(index: SearchIndex, query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return { pages: [], sections: [], folders: [] };
  const match = (text: string) => {
    const t = normalize(text);
    return words.every((w) => t.includes(w));
  };
  return {
    pages: index.pages.filter((p) => words.every((w) => p.haystack.includes(w))).slice(0, 60),
    sections: index.sections.filter((s) => match(s.name)),
    folders: index.folders.filter((f) => match(`${f.name} ${f.section_name}`)),
  };
}

// ───────────── Полнотекстовый поиск (SQLite FTS5) ─────────────
// Текст каждой записи лежит в таблице search_fts уже «нормализованным» (строчные буквы, ё → е).
// Триггеры в базе помечают изменённые записи в search_dirty, а перед поиском мы
// переиндексируем только их — поэтому писать в базу из любого места можно как раньше.

export async function setupFts(db: SQLiteDatabase) {
  await db.execAsync(`
    CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(body, tokenize = 'unicode61 remove_diacritics 0');
    CREATE TABLE IF NOT EXISTS search_dirty (page_id INTEGER PRIMARY KEY);

    CREATE TRIGGER IF NOT EXISTS sd_blocks_ins AFTER INSERT ON blocks BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (NEW.page_id); END;
    CREATE TRIGGER IF NOT EXISTS sd_blocks_upd AFTER UPDATE ON blocks BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (NEW.page_id);
      INSERT OR IGNORE INTO search_dirty VALUES (OLD.page_id); END;
    CREATE TRIGGER IF NOT EXISTS sd_blocks_del AFTER DELETE ON blocks BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (OLD.page_id); END;

    CREATE TRIGGER IF NOT EXISTS sd_pages_ins AFTER INSERT ON pages BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (NEW.id); END;
    CREATE TRIGGER IF NOT EXISTS sd_pages_upd AFTER UPDATE OF title, folder_id ON pages BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (NEW.id); END;
    CREATE TRIGGER IF NOT EXISTS sd_pages_del AFTER DELETE ON pages BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (OLD.id); END;

    CREATE TRIGGER IF NOT EXISTS sd_tags_ins AFTER INSERT ON page_tags BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (NEW.page_id); END;
    CREATE TRIGGER IF NOT EXISTS sd_tags_del AFTER DELETE ON page_tags BEGIN
      INSERT OR IGNORE INTO search_dirty VALUES (OLD.page_id); END;

    CREATE TRIGGER IF NOT EXISTS sd_folders_upd AFTER UPDATE OF name ON folders BEGIN
      INSERT OR IGNORE INTO search_dirty SELECT id FROM pages WHERE folder_id = NEW.id; END;

    INSERT OR IGNORE INTO search_dirty SELECT id FROM pages;
  `);
}

// Переиндексировать записи, которые менялись с прошлого поиска
async function reindexDirty(db: SQLiteDatabase) {
  const dirty = await db.getAllAsync<{ page_id: number }>(
    'SELECT page_id FROM search_dirty LIMIT 500'
  );
  if (!dirty.length) return;
  const ids = dirty.map((d) => d.page_id);
  const list = ids.join(',');
  // сначала снимаем пометку: если запись поменяют прямо сейчас, триггер пометит её снова
  await db.execAsync(`DELETE FROM search_dirty WHERE page_id IN (${list})`);
  const rows = await db.getAllAsync<{
    id: number;
    title: string;
    folder: string;
    tags: string | null;
    body: string | null;
  }>(
    `SELECT p.id, p.title, f.name AS folder,
       (SELECT GROUP_CONCAT(t.name, ' ') FROM page_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.page_id = p.id) AS tags,
       (SELECT GROUP_CONCAT(b.content, char(30)) FROM blocks b WHERE b.page_id = p.id) AS body
     FROM pages p JOIN folders f ON f.id = p.folder_id
     WHERE p.id IN (${list})`
  );
  await db.withTransactionAsync(async () => {
    await db.execAsync(`DELETE FROM search_fts WHERE rowid IN (${list})`);
    for (const r of rows) {
      const text = [
        r.title,
        r.folder,
        r.tags ?? '',
        ...(r.body ? r.body.split('\x1e').map(blockText) : []),
      ].join(' ');
      await db.runAsync(
        'INSERT INTO search_fts (rowid, body) VALUES (?, ?)',
        r.id,
        normalize(text)
      );
    }
  });
  if (dirty.length === 500) await reindexDirty(db);
}

/** запрос FTS: каждое слово — по началу слова («смок» найдёт «смоки») */
export function ftsQuery(query: string) {
  return normalize(query)
    .split(/[\s"']+/)
    .filter(Boolean)
    .map((w) => `"${w}"*`)
    .join(' ');
}

// Поиск для главного экрана: записи — через FTS (если вдруг недоступен — старым способом), разделы и папки — в JS
export type SearchResults = {
  pages: PageWithFolder[];
  sections: Folder[];
  folders: FolderWithSection[];
};

export async function searchAll(db: SQLiteDatabase, query: string): Promise<SearchResults> {
  const match = ftsQuery(query);
  if (!match) return { pages: [], sections: [], folders: [] };
  try {
    await reindexDirty(db);
    const pages = await db.getAllAsync<PageWithFolder>(
      `SELECT p.*, f.name AS folder_name, f.color AS folder_color, ${PAGE_EXTRAS}
       FROM search_fts s
       JOIN pages p ON p.id = s.rowid
       JOIN folders f ON f.id = p.folder_id
       WHERE search_fts MATCH ? AND p.deleted_at IS NULL
       ORDER BY s.rank, p.updated_at DESC
       LIMIT 60`,
      match
    );
    const [sections, folders] = await Promise.all([getSections(db), getAllFolders(db)]);
    const r = runSearch({ pages: [], sections, folders }, query);
    return { ...r, pages };
  } catch (e) {
    console.warn('FTS недоступен, ищу по-старому', e);
    return runSearch(await getSearchIndex(db), query);
  }
}
