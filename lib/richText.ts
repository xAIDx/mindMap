// «Умный» текст: обычный текст записи, который при чтении показывается красиво.
// Сам текст не меняется — мы только узнаём в нём привычное оформление:
//   1. пункт (срок)   → номер в кружке, жирное название, срок плашкой
//   - пункт / • пункт → маркированный список
//   Практика: ...     → подпись жирным (а «Практика/Важно/Итог» — заметкой на полях)
//   `код`             → моноширинный кусочек
//   [[Название]]      → ссылка на другую запись
//   **жирный**, *курсив*, ~~зачёркнутый~~, # заголовок, > цитата — как в Markdown
// У каждого показанного кусочка помним, откуда он в исходном тексте (src),
// чтобы по нажатию поставить курсор в нужное место.

export type InlineKind = 'plain' | 'code' | 'label' | 'meta' | 'link' | 'bold' | 'italic' | 'strike';
export type Inline = { text: string; src: number; kind: InlineKind };

export type RichLine =
  | { kind: 'numbered'; num: string; start: number; inl: Inline[]; end: number }
  | { kind: 'bullet'; start: number; inl: Inline[]; end: number; indent: boolean }
  | { kind: 'para'; start: number; inl: Inline[]; end: number; indent: boolean; callout: boolean }
  | { kind: 'blank'; start: number; end: number; indent: boolean }
  | { kind: 'heading'; level: 1 | 2 | 3; start: number; inl: Inline[]; end: number }
  | { kind: 'quote'; start: number; inl: Inline[]; end: number; indent: boolean };

const HEADING = /^(#{1,3})\s+(.+)$/;
const QUOTE = /^>\s?(.*)$/;
const INLINE_MD = /\*\*[^*\n]+\*\*|~~[^~\n]+~~|(^|[^*\w])\*[^*\s][^*\n]*\*(?!\*)/;
const LINK = /\[\[[^\[\]\n]{1,80}\]\]/;
const NUMBERED = /^(\s*)(\d{1,2})[.)]\s+(.*)$/;
const BULLET = /^(\s*)[-•*]\s+(.*)$/;
// «Практика: …» или «Что подтянуть:» — короткая подпись в начале строки
const LABEL = /^([A-Za-zА-Яа-яЁё][^:\n`]{0,24}):(\s|$)/;
const CALLOUTS = ['практика', 'важно', 'итог', 'задание', 'задача', 'совет', 'note', 'todo'];

/** разбить кусок текста: `код`, [[ссылки]], **жирный**, *курсив*, ~~зачёркнутый~~ */
function splitCode(s: string, src: number): Inline[] {
  const out: Inline[] = [];
  const re = /`([^`\n]+)`|\[\[([^\[\]\n]{1,80})\]\]|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\s][^*\n]*)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    // одиночная * посреди слова (2*3*4) — не курсив
    if (m[5] !== undefined && m.index > 0 && /\w/.test(s[m.index - 1])) continue;
    if (m.index > last) out.push({ text: s.slice(last, m.index), src: src + last, kind: 'plain' });
    if (m[1] !== undefined) out.push({ text: m[1], src: src + m.index + 1, kind: 'code' });
    else if (m[2] !== undefined) out.push({ text: m[2], src: src + m.index + 2, kind: 'link' });
    else if (m[3] !== undefined) out.push({ text: m[3], src: src + m.index + 2, kind: 'bold' });
    else if (m[4] !== undefined) out.push({ text: m[4], src: src + m.index + 2, kind: 'strike' });
    else out.push({ text: m[5], src: src + m.index + 1, kind: 'italic' });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last), src: src + last, kind: 'plain' });
  return out;
}

/** строка абзаца: подпись «Слово:» жирным + остальное */
function paraInline(s: string, src: number): { inl: Inline[]; label: string | null } {
  const m = LABEL.exec(s);
  if (!m) return { inl: splitCode(s, src), label: null };
  const head = m[1] + ':';
  return {
    inl: [{ text: head, src, kind: 'label' }, ...splitCode(s.slice(head.length), src + head.length)],
    label: m[1].trim().toLowerCase(),
  };
}

export function parseRich(text: string): RichLine[] {
  const out: RichLine[] = [];
  let pos = 0;
  // строки после «1. …» относятся к этому пункту — их сдвигаем вправо
  let inItem = false;
  for (const line of text.split('\n')) {
    const start = pos;
    const end = pos + line.length;
    pos = end + 1;

    const hm = HEADING.exec(line);
    if (hm) {
      // заголовок закрывает пункт списка
      inItem = false;
      const bodyStart = start + line.length - hm[2].length;
      out.push({ kind: 'heading', level: hm[1].length as 1 | 2 | 3, start, inl: splitCode(hm[2], bodyStart), end });
      continue;
    }

    const qm = QUOTE.exec(line);
    if (qm) {
      const bodyStart = start + line.length - qm[1].length;
      out.push({ kind: 'quote', start, inl: splitCode(qm[1], bodyStart), end, indent: inItem });
      continue;
    }

    let m = NUMBERED.exec(line);
    if (m) {
      inItem = true;
      const bodyStart = start + line.length - m[3].length;
      let body = m[3];
      let meta: Inline | null = null;
      // срок в скобках в конце: «(1-2 месяца)» → плашка
      const mm = /\s*\(([^()]{1,30})\)\s*$/.exec(body);
      if (mm && mm.index > 0) {
        meta = { text: mm[1], src: bodyStart + mm.index + mm[0].indexOf('(') + 1, kind: 'meta' };
        body = body.slice(0, mm.index);
      }
      const inl = splitCode(body, bodyStart);
      if (meta) {
        // пробел перед плашкой берём из исходника (он там есть перед скобкой)
        if (/^\s/.test(mm![0])) inl.push({ text: ' ', src: bodyStart + mm!.index, kind: 'plain' });
        inl.push(meta);
      }
      out.push({ kind: 'numbered', num: m[2], start, inl, end });
      continue;
    }

    m = BULLET.exec(line);
    if (m) {
      const bodyStart = start + line.length - m[2].length;
      out.push({ kind: 'bullet', start, inl: paraInline(m[2], bodyStart).inl, end, indent: inItem });
      continue;
    }

    if (!line.trim()) {
      out.push({ kind: 'blank', start, end, indent: inItem });
      continue;
    }

    const { inl, label } = paraInline(line, start);
    out.push({
      kind: 'para',
      start,
      inl,
      end,
      indent: inItem,
      callout: !!label && CALLOUTS.includes(label),
    });
  }
  return out;
}

/** есть ли в тексте что оформлять — если нет, показываем как раньше, обычным текстом */
export function hasRich(text: string): boolean {
  return text
    .split('\n')
    .some(
      (l) =>
        NUMBERED.test(l) ||
        BULLET.test(l) ||
        LABEL.test(l) ||
        /`[^`\n]+`/.test(l) ||
        LINK.test(l) ||
        HEADING.test(l) ||
        QUOTE.test(l) ||
        INLINE_MD.test(l)
    );
}

/** позиция в исходном тексте по позиции внутри показанной строки */
export function sourceOffset(line: RichLine, displayPos: number): number {
  if (line.kind === 'blank') return line.start;
  let acc = 0;
  for (const seg of line.inl) {
    if (displayPos <= acc + seg.text.length) return seg.src + (displayPos - acc);
    acc += seg.text.length;
  }
  return line.end;
}

/** показанный текст строки (как он будет нарисован) */
export function displayText(line: RichLine) {
  return line.kind === 'blank' ? '' : line.inl.map((s) => s.text).join('');
}

/**
 * Enter внутри списка: продолжить нумерацию / маркер.
 * Возвращает новый текст и куда поставить курсор, или null, если это не список.
 */
export function continueList(prev: string, next: string): { text: string; caret: number } | null {
  if (next.length !== prev.length + 1) return null;
  // где вставили символ
  let i = 0;
  while (i < prev.length && prev[i] === next[i]) i++;
  if (next[i] !== '\n') return null;
  const lineStart = next.lastIndexOf('\n', i - 1) + 1;
  const line = next.slice(lineStart, i);

  const num = /^(\s*)(\d{1,2})([.)])\s+(.*)$/.exec(line);
  const bul = /^(\s*)([-•*])\s+(.*)$/.exec(line);
  const m = num ?? bul;
  if (!m) return null;
  const rest = num ? num[4] : bul![3];
  // пустой пункт + Enter — выходим из списка: убираем «2. » и сам перенос
  if (!rest.trim()) {
    const text = next.slice(0, lineStart) + next.slice(i + 1);
    return { text, caret: lineStart };
  }
  const prefix = num ? `${num[1]}${Number(num[2]) + 1}${num[3]} ` : `${bul![1]}${bul![2]} `;
  const text = next.slice(0, i + 1) + prefix + next.slice(i + 1);
  return { text, caret: i + 1 + prefix.length };
}

/** все [[ссылки]] в тексте — названия записей */
export function linksIn(text: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\[\]\n]{1,80})\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[1].trim());
  return out;
}

/** Убрать значки жирного (**текст** и __текст__) — для вставки текста из чатов и сайтов */
export function stripBold(text: string): string {
  return text.replace(/\*\*([\s\S]+?)\*\*/g, '$1').replace(/__([^_\n]+?)__/g, '$1');
}
