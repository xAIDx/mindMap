import type { SQLiteDatabase } from 'expo-sqlite';
import type { GraphEdge, GraphNode } from '../lib/graphLayout';
import { linksIn } from '../lib/richText';
import { normalize } from './search';

// Всё для «карты связей»: разделы, папки, записи, метки и [[ссылки]] между записями.
// id узлов с приставкой: f12 — папка/раздел, p7 — запись, t#js — метка
export async function getGraph(db: SQLiteDatabase, maxPages = 400): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  const [folders, pages, tags, texts, images] = await Promise.all([
    db.getAllAsync<{ id: number; parent_id: number | null; name: string; color: string }>(
      'SELECT id, parent_id, name, color FROM folders'
    ),
    db.getAllAsync<{ id: number; folder_id: number; title: string }>(
      'SELECT id, folder_id, title FROM pages WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT ?',
      maxPages
    ),
    db.getAllAsync<{ page_id: number; name: string }>(
      'SELECT pt.page_id, t.name FROM page_tags pt JOIN tags t ON t.id = pt.tag_id'
    ),
    db.getAllAsync<{ page_id: number; content: string }>(
      "SELECT page_id, content FROM blocks WHERE type = 'text' AND content LIKE '%[[%'"
    ),
    db.getAllAsync<{ page_id: number; content: string }>(
      "SELECT page_id, content FROM blocks WHERE type = 'image' ORDER BY sort, id"
    ),
  ]);

  // первое фото каждой записи — на карте запись станет полароидом
  const firstImage = new Map<number, string>();
  for (const im of images) {
    if (firstImage.has(im.page_id)) continue;
    try {
      const d = JSON.parse(im.content);
      if (d.thumb || d.uri) firstImage.set(im.page_id, d.thumb ?? d.uri);
    } catch {
      // битый блок — пропускаем
    }
  }

  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const folderColor = new Map<number, string>();

  for (const f of folders) {
    folderColor.set(f.id, f.color);
    nodes.push({ id: `f${f.id}`, kind: f.parent_id == null ? 'section' : 'folder', label: f.name, color: f.color });
    if (f.parent_id != null) edges.push({ a: `f${f.parent_id}`, b: `f${f.id}`, kind: 'tree' });
  }

  const pageIds = new Set<number>();
  const byTitle = new Map<string, number>();
  for (const p of pages) {
    pageIds.add(p.id);
    if (p.title.trim()) byTitle.set(normalize(p.title).trim(), p.id);
    nodes.push({
      id: `p${p.id}`,
      kind: 'page',
      label: p.title || 'Без названия',
      color: folderColor.get(p.folder_id) ?? '#888',
      image: firstImage.get(p.id),
    });
    edges.push({ a: `f${p.folder_id}`, b: `p${p.id}`, kind: 'tree' });
  }

  const tagSeen = new Set<string>();
  for (const t of tags) {
    if (!pageIds.has(t.page_id)) continue;
    const id = `t#${t.name}`;
    if (!tagSeen.has(id)) {
      tagSeen.add(id);
      nodes.push({ id, kind: 'tag', label: `#${t.name}`, color: '#B4B2A9' });
    }
    edges.push({ a: `p${t.page_id}`, b: id, kind: 'tag' });
  }

  const linkSeen = new Set<string>();
  for (const b of texts) {
    if (!pageIds.has(b.page_id)) continue;
    let text = '';
    try {
      text = JSON.parse(b.content).text ?? '';
    } catch {
      continue;
    }
    for (const title of linksIn(text)) {
      const to = byTitle.get(normalize(title).trim());
      if (!to || to === b.page_id) continue;
      const key = `${Math.min(b.page_id, to)}-${Math.max(b.page_id, to)}`;
      if (linkSeen.has(key)) continue;
      linkSeen.add(key);
      edges.push({ a: `p${b.page_id}`, b: `p${to}`, kind: 'link' });
    }
  }

  return { nodes, edges };
}
