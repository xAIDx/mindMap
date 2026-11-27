import type { SQLiteDatabase } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getBlocks, parseBlock, type Block } from '../db/blocks';
import { getPage } from '../db/pages';
import { getPageTags } from '../db/tags';

// Запись → Markdown-файл (.md), который откроется в Obsidian, на GitHub или в любом редакторе

export function blockToMarkdown(b: Block): string {
  switch (b.type) {
    case 'text':
      return parseBlock<'text'>(b).text ?? '';
    case 'heading':
      return `## ${parseBlock<'heading'>(b).text ?? ''}`;
    case 'sticker':
      return `> 📝 ${(parseBlock<'sticker'>(b).text ?? '').replace(/\n/g, '\n> ')}`;
    case 'checklist':
      return (parseBlock<'checklist'>(b).items ?? []).map((i) => `- [${i.done ? 'x' : ' '}] ${i.text}`).join('\n');
    case 'link': {
      const d = parseBlock<'link'>(b);
      return `[${d.title || d.url}](${d.url})`;
    }
    case 'image': {
      const d = parseBlock<'image'>(b);
      return `🖼 Фото${d.caption ? `: ${d.caption}` : ''}`;
    }
    case 'video':
      return '🎬 Видео';
    case 'code': {
      const d = parseBlock<'code'>(b);
      return '```' + (d.lang ?? '') + '\n' + (d.code ?? '') + '\n```';
    }
    default:
      return '';
  }
}

export function pageToMarkdown(title: string, tags: string[], blocks: Block[]) {
  const head = [`# ${title || 'Без названия'}`];
  if (tags.length) head.push(tags.map((t) => `#${t.replace(/\s+/g, '_')}`).join(' '));
  const body = blocks.map(blockToMarkdown).filter((s) => s.trim());
  return [...head, ...body].join('\n\n') + '\n';
}

/** собрать .md и открыть «Поделиться» */
export async function shareAsMarkdown(db: SQLiteDatabase, pageId: number) {
  const [page, blocks, tags] = await Promise.all([getPage(db, pageId), getBlocks(db, pageId), getPageTags(db, pageId)]);
  if (!page) return;
  const md = pageToMarkdown(page.title, tags.map((t) => t.name), blocks);
  // в имени файла убираем символы, которые нельзя в названиях файлов
  const name = (page.title || 'запись').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'запись';
  const file = new File(Paths.cache, `${name}.md`);
  if (file.exists) file.delete();
  file.create();
  file.write(md);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/markdown', dialogTitle: 'Поделиться записью', UTI: 'net.daringfireball.markdown' });
}
