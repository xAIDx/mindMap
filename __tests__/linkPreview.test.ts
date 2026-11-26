import { describe, expect, it } from '@jest/globals';
import { extractUrl } from '../lib/linkPreview';

describe('extractUrl — ссылка из текста', () => {
  it('находит ссылку из «Поделиться» TikTok', () => {
    expect(extractUrl('Смотри это видео https://vt.tiktok.com/ZSsrG7SUf/ классное')).toBe(
      'https://vt.tiktok.com/ZSsrG7SUf/'
    );
  });

  it('берёт первую ссылку', () => {
    expect(extractUrl('a http://one.com b https://two.com')).toBe('http://one.com');
  });

  it('нет ссылки — null', () => {
    expect(extractUrl('просто текст без ссылок')).toBeNull();
  });
});
