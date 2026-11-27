import { describe, expect, it } from '@jest/globals';
import { pageToMarkdown } from '../lib/exportMarkdown';
import type { Block } from '../db/blocks';

const block = (id: number, type: Block['type'], data: unknown): Block =>
  ({ id, page_id: 1, type, content: JSON.stringify(data), sort: id }) as Block;

describe('pageToMarkdown', () => {
  it('собирает заголовок, метки и все типы блоков', () => {
    const md = pageToMarkdown('Смоки на B', ['лайнап', 'ascent'], [
      block(1, 'text', { text: 'Карта: Ascent' }),
      block(2, 'heading', { text: 'Где встать' }),
      block(3, 'checklist', { items: [{ text: 'Проверил', done: true }, { text: 'В игре', done: false }] }),
      block(4, 'code', { code: 'x()', lang: 'js' }),
      block(5, 'link', { url: 'https://tiktok.com/x', site: 'TikTok', title: 'Видео' }),
      block(6, 'image', { uri: 'file:///a.jpg', width: 1, height: 1, caption: 'встать у ящика' }),
      block(7, 'text', { text: '   ' }),
    ]);
    expect(md).toBe(
      [
        '# Смоки на B',
        '#лайнап #ascent',
        'Карта: Ascent',
        '## Где встать',
        '- [x] Проверил\n- [ ] В игре',
        '```js\nx()\n```',
        '[Видео](https://tiktok.com/x)',
        '🖼 Фото: встать у ящика',
      ].join('\n\n') + '\n'
    );
  });
});
