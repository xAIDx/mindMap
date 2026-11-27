import type { SQLiteDatabase } from 'expo-sqlite';
import { addBlock, type BlockData, type BlockType } from '../db/blocks';
import { createPage } from '../db/pages';
import { addTagToPage } from '../db/tags';

// Шаблоны записей: «+» в папке → выбрать, и запись сразу размечена.
// Блоки обычные — после создания их можно менять как угодно.

type TemplateBlock = { [K in BlockType]: { type: K; data: BlockData[K] } }[BlockType];

export type Template = {
  id: string;
  label: string;
  title: string;
  tags: string[];
  blocks: TemplateBlock[];
};

export const TEMPLATES: Template[] = [
  {
    id: 'lineup',
    label: '🎯 Лайнап',
    title: 'Лайнап — ',
    tags: ['лайнап'],
    blocks: [
      { type: 'text', data: { text: 'Карта: \nСторона: \nАгент: Sova\nСтрелка / заряды: ' } },
      { type: 'heading', data: { text: 'Где встать' } },
      { type: 'text', data: { text: '' } },
      { type: 'heading', data: { text: 'Куда целиться' } },
      { type: 'text', data: { text: '' } },
      { type: 'heading', data: { text: 'Результат' } },
      { type: 'text', data: { text: 'Совет: ' } },
      {
        type: 'checklist',
        data: {
          items: [
            { text: 'Проверил в кастомке', done: false },
            { text: 'Сработало в игре', done: false },
          ],
        },
      },
    ],
  },
  {
    id: 'study',
    label: '📚 План изучения',
    title: '',
    tags: ['учёба'],
    blocks: [
      { type: 'text', data: { text: 'Цель: \n\n1. \nПрактика: \n\n2. \nПрактика: ' } },
      { type: 'heading', data: { text: 'Ресурсы' } },
      { type: 'text', data: { text: '- ' } },
    ],
  },
  {
    id: 'video',
    label: '🎬 Из видео',
    title: '',
    tags: ['видео'],
    blocks: [
      { type: 'text', data: { text: 'Источник: \n\nГлавное:\n- \n- \n\nПопробовать: ' } },
    ],
  },
];

/** создать запись по шаблону и вернуть её id */
export async function createFromTemplate(db: SQLiteDatabase, folderId: number, tpl: Template) {
  const pageId = await createPage(db, folderId, tpl.title);
  for (const b of tpl.blocks) await addBlock(db, pageId, b.type, b.data as never);
  for (const t of tpl.tags) await addTagToPage(db, pageId, t);
  return pageId;
}
