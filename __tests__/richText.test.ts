import { describe, expect, it } from '@jest/globals';
import { continueList, displayText, hasRich, linksIn, parseRich, sourceOffset } from '../lib/richText';

const SAMPLE = `1. Закрепить JavaScript (1-2 месяца)
Это основа. Что подтянуть:
- методы массивов (\`map\`, \`filter\`);
Практика: разбей \`main.js\` на модули.

2. TypeScript (1 месяц)`;

describe('parseRich', () => {
  const lines = parseRich(SAMPLE);

  it('узнаёт пункты, срок и списки', () => {
    expect(lines.map((l) => l.kind)).toEqual(['numbered', 'para', 'bullet', 'para', 'blank', 'numbered']);
    const first = lines[0];
    expect(first.kind === 'numbered' && first.num).toBe('1');
    expect(displayText(first)).toBe('Закрепить JavaScript 1-2 месяца');
    expect(first.kind !== 'blank' && first.inl.find((s) => s.kind === 'meta')?.text).toBe('1-2 месяца');
  });

  it('строки внутри пункта сдвинуты, «Практика:» — заметка', () => {
    expect(lines[1].kind === 'para' && lines[1].indent).toBe(true);
    expect(lines[3].kind === 'para' && lines[3].callout).toBe(true);
    expect(lines[1].kind === 'para' && lines[1].callout).toBe(false);
  });

  it('код в обратных кавычках', () => {
    const b = lines[2];
    expect(b.kind !== 'blank' && b.inl.filter((s) => s.kind === 'code').map((s) => s.text)).toEqual(['map', 'filter']);
  });

  it('нажатие на показанный текст попадает в нужное место исходника', () => {
    for (const l of lines) {
      if (l.kind === 'blank') continue;
      for (const seg of l.inl) {
        // каждый кусочек лежит в исходнике ровно там, куда указывает src
        expect(SAMPLE.slice(seg.src, seg.src + seg.text.length)).toBe(seg.text);
      }
    }
    const first = lines[0];
    // «З» в «Закрепить» — сразу после «1. »
    expect(sourceOffset(first, 0)).toBe(3);
  });

  it('обычный текст не трогаем', () => {
    expect(hasRich('Просто заметка.\nВторая строка')).toBe(false);
    expect(hasRich(SAMPLE)).toBe(true);
  });
});

describe('continueList', () => {
  it('Enter после пункта продолжает нумерацию', () => {
    const prev = '1. Первое';
    expect(continueList(prev, prev + '\n')).toEqual({ text: '1. Первое\n2. ', caret: 13 });
  });
  it('и маркер', () => {
    expect(continueList('- a', '- a\n')).toEqual({ text: '- a\n- ', caret: 6 });
  });
  it('пустой пункт + Enter — конец списка', () => {
    expect(continueList('1. a\n2. ', '1. a\n2. \n')).toEqual({ text: '1. a\n', caret: 5 });
  });
  it('не список — ничего не делаем', () => {
    expect(continueList('текст', 'текст\n')).toBeNull();
    expect(continueList('ab', 'abc')).toBeNull();
  });
});

describe('ссылки [[...]]', () => {
  it('показываются без скобок и указывают в исходник', () => {
    const text = 'Смотри [[Смоки на B]] и `код`';
    const [line] = parseRich(text);
    expect(hasRich(text)).toBe(true);
    const link = line.kind !== 'blank' ? line.inl.find((s) => s.kind === 'link') : undefined;
    expect(link?.text).toBe('Смоки на B');
    expect(text.slice(link!.src, link!.src + link!.text.length)).toBe('Смоки на B');
  });
  it('linksIn находит все ссылки', () => {
    expect(linksIn('a [[Один]] b [[ Два ]] [[]]')).toEqual(['Один', 'Два']);
  });
});

describe('Markdown', () => {
  const kindsOf = (t: string) => {
    const [l] = parseRich(t);
    return l.kind === 'blank' ? [] : l.inl.filter((s) => s.kind !== 'plain').map((s) => [s.kind, s.text]);
  };

  it('жирный, курсив, зачёркнутый', () => {
    expect(kindsOf('это **важно**, *очень* и ~~неактуально~~')).toEqual([
      ['bold', 'важно'],
      ['italic', 'очень'],
      ['strike', 'неактуально'],
    ]);
  });

  it('звёздочки в формулах не курсив', () => {
    expect(kindsOf('2*3*4 = 24')).toEqual([]);
    expect(hasRich('2*3*4 = 24')).toBe(false);
  });

  it('заголовки и цитаты', () => {
    const lines = parseRich('# Большой\n## Средний\n> Мысль из видео');
    expect(lines.map((l) => l.kind)).toEqual(['heading', 'heading', 'quote']);
    expect(lines[1].kind === 'heading' && lines[1].level).toBe(2);
    expect(displayText(lines[2])).toBe('Мысль из видео');
  });

  it('позиции кусочков совпадают с исходником', () => {
    const text = '# Заголовок с **жирным**\n> *курсив* и ~~нет~~';
    for (const l of parseRich(text)) {
      if (l.kind === 'blank') continue;
      for (const seg of l.inl) expect(text.slice(seg.src, seg.src + seg.text.length)).toBe(seg.text);
    }
  });
});
