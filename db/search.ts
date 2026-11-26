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
    for (const k of ['text', 'title', 'author', 'site', 'code']) if (typeof d[k] === 'string') parts.push(d[k]);
    if (Array.isArray(d.items)) for (const it of d.items) if (it?.text) parts.push(it.text);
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
      [p.title, p.folder_name, p.tags ?? '', ...(body ? body.split('\x1e').map(blockText) : [])].join(' ')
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
