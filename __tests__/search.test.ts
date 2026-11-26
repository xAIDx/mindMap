import { describe, expect, it } from '@jest/globals';
import { ftsQuery, normalize, runSearch, type SearchIndex } from '../db/search';

// маленький «индекс» без базы — проверяем только логику поиска
function page(id: number, title: string, text: string, folder = 'Ascent') {
  return {
    id,
    folder_id: 1,
    title,
    created_at: 0,
    updated_at: 0,
    deleted_at: null,
    pinned: 0,
    tags: null,
    preview_json: null,
    thumb_type: null,
    thumb_json: null,
    media_count: 0,
    link_count: 0,
    folder_name: folder,
    folder_color: '#FAC775',
    haystack: normalize(`${title} ${folder} ${text}`),
  };
}

const index: SearchIndex = {
  pages: [
    page(1, 'B-сайт разведка', 'Встать у ящика, два отскока'),
    page(2, 'Смоки на А', 'Ёлка у стены'),
    page(3, 'Частицы за курсором', 'requestAnimationFrame', 'JS-анимации'),
  ],
  sections: [{ id: 10, parent_id: null, name: 'Лайнапы Совы', color: '#BA7517', icon: null, cover: null, sort: 0 }],
  folders: [
    { id: 1, parent_id: 10, name: 'Ascent', color: '#FAC775', icon: null, cover: null, sort: 0, section_name: 'Лайнапы Совы', section_color: '#BA7517' },
  ],
};

describe('поиск', () => {
  it('без учёта регистра кириллицы', () => {
    expect(runSearch(index, 'РАЗВЕДКА').pages.map((p) => p.id)).toEqual([1]);
  });

  it('ё и е — одно и то же', () => {
    expect(runSearch(index, 'елка').pages.map((p) => p.id)).toEqual([2]);
  });

  it('все слова должны совпасть, в любом порядке', () => {
    expect(runSearch(index, 'отскока ascent').pages.map((p) => p.id)).toEqual([1]);
    expect(runSearch(index, 'отскока частицы').pages).toHaveLength(0);
  });

  it('находит папки и разделы по названию', () => {
    const r = runSearch(index, 'совы');
    expect(r.sections.map((s) => s.id)).toEqual([10]);
    expect(r.folders.map((f) => f.id)).toEqual([1]); // папка из раздела «Лайнапы Совы»
  });

  it('пустой запрос — пустой результат', () => {
    expect(runSearch(index, '   ').pages).toHaveLength(0);
  });
});

describe('ftsQuery', () => {
  it('каждое слово ищется по началу, ё = е, кавычки не ломают запрос', () => {
    expect(ftsQuery('Ёлка  "Смоки"')).toBe('"елка"* "смоки"*');
    expect(ftsQuery('   ')).toBe('');
  });
});
