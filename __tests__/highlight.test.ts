import { describe, expect, it } from '@jest/globals';
import { effectiveLang, guessLang, langOf, tokenize, type TokenKind } from '../lib/highlight';

const kinds = (code: string, lang?: string) =>
  tokenize(code, lang)
    .filter((t) => t.text.trim())
    .map((t) => [t.text.trim(), t.kind] as [string, TokenKind]);

describe('tokenize', () => {
  it('склеивается обратно в исходный текст', () => {
    const code = "const a = 'x'; // hi\nfn(1.5) /* c */ `t ${a}`";
    expect(tokenize(code).map((t) => t.text).join('')).toBe(code);
  });

  it('JS: ключевые слова, строки, числа, функции, комментарии', () => {
    const k = kinds("const x = draw(42, 'hi') // ok");
    expect(k).toContainEqual(['const', 'keyword']);
    expect(k).toContainEqual(['draw', 'fn']);
    expect(k).toContainEqual(['42', 'number']);
    expect(k).toContainEqual(["'hi'", 'string']);
    expect(k).toContainEqual(['// ok', 'comment']);
  });

  it('незакрытая строка не ломает разбор', () => {
    expect(tokenize('"abc').map((t) => t.text).join('')).toBe('"abc');
  });

  it('CSS: свойства, селекторы, числа', () => {
    const k = kinds('.box:hover { color: #fff; width: 10px; }', 'css');
    expect(k).toContainEqual(['color', 'prop']);
    expect(k).toContainEqual(['#fff', 'number']);
    expect(k).toContainEqual(['10px', 'number']);
    expect(k.find(([t]) => t === 'hover')?.[1]).not.toBe('prop');
  });

  it('HTML: теги и атрибуты', () => {
    const k = kinds('<div class="a">hi</div>', 'html');
    expect(k).toContainEqual(['<div', 'tag']);
    expect(k).toContainEqual(['class', 'attr']);
    expect(k).toContainEqual(['"a"', 'string']);
  });

  it('язык по названию', () => {
    expect(langOf('SCSS')).toBe('css');
    expect(langOf('html')).toBe('html');
    expect(langOf('ts')).toBe('js');
    expect(langOf(undefined)).toBe('js');
  });
});

describe('guessLang', () => {
  it('узнаёт HTML, CSS и JS', () => {
    expect(guessLang('<style>b{}</style><button>Hi</button>')).toBe('html');
    expect(guessLang('.box {\n  animation: jump 1s;\n}\n@keyframes jump { from { top: 0 } }')).toBe('css');
    expect(guessLang("const c = document.getElementById('canvas');")).toBe('js');
    expect(guessLang('for (const d of dots) { d.x += 1; }')).toBe('js');
  });
  it('язык, выбранный вручную, не трогаем', () => {
    expect(effectiveLang('ts', '.box { color: red; }')).toBe('ts');
    expect(effectiveLang('js', '.box { color: red; }')).toBe('css');
  });
});
