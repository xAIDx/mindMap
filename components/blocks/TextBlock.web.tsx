// ПК-версия текстового блока: редактирование «как в Obsidian».
// Текст с оформлением (пункты, заголовки, **жирный**…) всегда показан красиво,
// и только строка, где стоит курсор, видна «как есть» — со значками 1. ** # и т.д.
// Обычный текст без оформления — просто поле ввода во всю страницу, как в Word.
// (Телефонная версия — TextBlock.tsx, её это не касается.)
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { BlockData, parseBlock } from '../../db/blocks';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { PAPER } from '../../constants/palette';
import { extractUrl } from '../../lib/linkPreview';
import { clearUndoTarget, setUndoTarget } from '../../lib/undo';
import { continueList, hasRich } from '../../lib/richText';
import { openLinkedPage } from '../../lib/links';
import { GrowingTextInput } from '../GrowingTextInput';
import { RichText } from './RichText';
import type { InnerProps } from './types';

// Открыть абзац для письма по id (например, из «Enter» в названии)
export const focusers = new Map<number, () => void>();
export function focusBlock(id: number) {
  focusers.get(id)?.();
}

const textStyle = () => ({ color: PAPER.ink, fontSize: 17, lineHeight: 25, paddingVertical: 4, paddingRight: 4 }) as const;

type Area = HTMLTextAreaElement;
type Active = { line: number; caret: number; n: number };

/** позиция в тексте → номер строки и место в ней */
function locate(text: string, pos: number) {
  const before = text.slice(0, pos);
  const line = before.split('\n').length - 1;
  return { line, caret: pos - (before.lastIndexOf('\n') + 1) };
}
/** где начинается строка номер i */
const lineStart = (lines: string[], i: number) => lines.slice(0, i).reduce((a, l) => a + l.length + 1, 0);

/** пора ли сохранить снимок для «↶»: между правками была пауза */
function snapshotDue(last: { current: number }) {
  const now = Date.now();
  const due = now - last.current > 700;
  last.current = now;
  return due;
}

export function TextBlock({
  block,
  autoFocus,
  onChange,
  onFocus,
  onPasteLink,
  onEmptyBlur,
  isLast,
}: InnerProps & {
  onPasteLink?: (url: string) => void;
  onEmptyBlur?: () => void;
  isLast?: boolean;
  onCaret?: (screenY: number) => void;
}) {
  const [text, setText] = useState(parseBlock<'text'>(block).text ?? '');
  const textRef = useRef(text);
  const db = useSQLiteContext();
  const save = useDebouncedCallback((t: string) => onChange({ text: t } satisfies BlockData['text']));

  // история для «↶»
  const history = useRef<string[]>([]);
  const lastSnap = useRef(0);
  const update = (t: string) => {
    if (snapshotDue(lastSnap) || !history.current.length) {
      history.current.push(textRef.current);
      if (history.current.length > 100) history.current.shift();
    }
    textRef.current = t;
    setText(t);
    save(t);
  };
  const undo = useCallback(() => {
    const prev = history.current.pop();
    if (prev === undefined) return;
    textRef.current = prev;
    setText(prev);
    save(prev);
  }, [save]);

  // plain — обычное поле на весь абзац; live — оформленный текст + одна строка для правки
  const [plainFocused, setPlainFocused] = useState(false);
  const [active, setActive] = useState<Active | null>(null);
  const mode = plainFocused || !hasRich(text) ? 'plain' : 'live';
  const plainRef = useRef<ComponentRef<typeof GrowingTextInput>>(null);
  const boxRef = useRef<HTMLElement | null>(null);
  const counter = useRef(0);
  // куда поставить курсор в обычном поле после правки (сразу после перерисовки, пока не напечатали дальше)
  const pendingCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = plainRef.current as unknown as Area | null;
    if (pendingCaret.current != null && el?.setSelectionRange) {
      el.setSelectionRange(pendingCaret.current, pendingCaret.current);
      pendingCaret.current = null;
    }
  });
  const open = (line: number, caret: number) => setActive({ line, caret, n: ++counter.current });

  useEffect(() => {
    focusers.set(block.id, () => {
      if (mode === 'plain') plainRef.current?.focus();
      else {
        const lines = textRef.current.split('\n');
        open(lines.length - 1, lines[lines.length - 1].length);
      }
    });
    return () => {
      focusers.delete(block.id);
    };
  }, [block.id, mode]);

  // фокус ушёл из блока совсем (а не на соседнюю строку) — сворачиваем в красивый вид
  const leftBlock = () =>
    setTimeout(() => {
      const box = boxRef.current;
      if (box && box.contains(document.activeElement)) return;
      setActive(null);
      clearUndoTarget(undo);
      if (!textRef.current.trim()) onEmptyBlur?.();
    }, 0);

  // вставили ссылку прямо в текст — убираем её и делаем карточку
  const pastedLink = (prev: string, next: string) => {
    if (!onPasteLink || next.length - prev.length <= 6) return null;
    const url = extractUrl(next);
    if (!url || prev.includes(url)) return null;
    onPasteLink(url);
    return next.replace(url, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd();
  };

  // ---------- обычный текст: одно поле ----------
  if (mode === 'plain') {
    return (
      <View ref={boxRef as never}>
        <GrowingTextInput
          ref={plainRef}
          multiline
          autoFocus={!!autoFocus}
          value={text}
          onFocus={() => {
            setPlainFocused(true);
            setUndoTarget(undo);
            onFocus?.();
          }}
          onBlur={() => {
            setPlainFocused(false);
            clearUndoTarget(undo);
            if (!textRef.current.trim()) onEmptyBlur?.();
          }}
          onChangeText={(t) => {
            // Enter в списке — следующий номер сам
            const list = continueList(textRef.current, t);
            if (list) {
              pendingCaret.current = list.caret;
              update(list.text);
              return;
            }
            const cleaned = pastedLink(textRef.current, t);
            update(cleaned ?? t);
          }}
          style={[textStyle(), isLast && { minHeight: 260 }]}
        />
      </View>
    );
  }

  // ---------- оформленный текст: правим по одной строке ----------
  const lines = text.split('\n');

  const setLine = (i: number, value: string) => {
    const next = [...lines];
    next[i] = value;
    return next.join('\n');
  };

  const onKey = (i: number, e: KeyboardEvent, el: Area) => {
    const { key } = e;
    if (e.shiftKey && key !== 'Enter') return; // Shift+стрелки — выделение, как обычно
    const a = el.selectionStart;
    const b = el.selectionEnd;
    const len = el.value.length;
    const single = el.scrollHeight < 25 * 1.7; // строка не переносится — стрелки вверх/вниз сразу на соседнюю
    const go = (line: number, caret: number) => {
      e.preventDefault();
      open(line, caret);
    };
    if (key === 'Enter') {
      // делим строку; в нумерованном списке следующий номер появится сам
      e.preventDefault();
      const pos = lineStart(lines, i) + a;
      const raw = text.slice(0, pos) + '\n' + text.slice(lineStart(lines, i) + b);
      // новый номер пункта — только если Enter в конце строки (посреди — просто перенос)
      const list = b === a && a === len ? continueList(text, raw) : null;
      const out = list ?? { text: raw, caret: pos + 1 };
      update(out.text);
      const at = locate(out.text, out.caret);
      open(at.line, at.caret);
    } else if (key === 'Backspace' && a === 0 && b === 0 && i > 0) {
      // в начале строки — склеиваем с предыдущей
      e.preventDefault();
      const prevLen = lines[i - 1].length;
      const start = lineStart(lines, i);
      update(text.slice(0, start - 1) + text.slice(start));
      open(i - 1, prevLen);
    } else if (key === 'Delete' && a === len && b === len && i < lines.length - 1) {
      e.preventDefault();
      const end = lineStart(lines, i) + len;
      update(text.slice(0, end) + text.slice(end + 1));
      open(i, len);
    } else if (key === 'ArrowUp' && i > 0 && (single || a === 0)) go(i - 1, Math.min(a, lines[i - 1].length));
    else if (key === 'ArrowDown' && i < lines.length - 1 && (single || a === len)) go(i + 1, Math.min(a, lines[i + 1].length));
    else if (key === 'ArrowLeft' && a === 0 && b === 0 && i > 0) go(i - 1, lines[i - 1].length);
    else if (key === 'ArrowRight' && a === len && b === len && i < lines.length - 1) go(i + 1, 0);
    else if (key === 'Escape') (el as HTMLElement).blur();
  };

  return (
    <View ref={boxRef as never}>
      <RichText
        text={text}
        baseStyle={textStyle()}
        onLink={(title) => openLinkedPage(db, block.page_id, title)}
        onTap={(pos) => {
          const at = locate(text, pos);
          open(at.line, at.caret);
        }}
        active={active?.line ?? null}
        renderActive={(i) => (
          <LineInput
            key={`${i}-${active!.n}`}
            value={lines[i] ?? ''}
            caret={active!.caret}
            style={textStyle()}
            onFocus={() => {
              setUndoTarget(undo);
              onFocus?.();
            }}
            onBlur={leftBlock}
            onKey={(e, el) => onKey(i, e, el)}
            onChangeText={(t) => {
              const cleaned = pastedLink(lines[i], t);
              const value = cleaned ?? t;
              update(setLine(i, value));
              // вставили несколько строк — курсор в конец вставленного
              if (value.includes('\n')) {
                const parts = value.split('\n');
                open(i + parts.length - 1, parts[parts.length - 1].length);
              }
            }}
          />
        )}
      />
      {/* последний абзац тянется вниз: клик по пустому месту — пишешь в конце */}
      {isLast ? (
        <Pressable
          onPress={() => open(lines.length - 1, lines[lines.length - 1].length)}
          style={{ minHeight: 220, cursor: 'text' } as object}
        />
      ) : null}
    </View>
  );
}

// поле для одной строки: при появлении само получает фокус и ставит курсор
function LineInput({
  value,
  caret,
  style,
  onChangeText,
  onKey,
  onFocus,
  onBlur,
}: {
  value: string;
  caret: number;
  style: object;
  onChangeText: (t: string) => void;
  onKey: (e: KeyboardEvent, el: Area) => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  const ref = useRef<ComponentRef<typeof GrowingTextInput>>(null);
  const caretRef = useRef(caret);
  const keyRef = useRef(onKey);
  useEffect(() => {
    keyRef.current = onKey;
  });
  useEffect(() => {
    const el = ref.current as unknown as Area | null;
    if (!el) return;
    el.focus();
    const c = Math.min(caretRef.current, el.value.length);
    el.setSelectionRange(c, c);
    // клавиши слушаем напрямую: onKeyPress в браузере не сообщает о стрелках
    const down = (e: KeyboardEvent) => keyRef.current(e, el);
    el.addEventListener('keydown', down);
    return () => el.removeEventListener('keydown', down);
  }, []);
  return (
    <GrowingTextInput
      ref={ref}
      multiline
      value={value}
      onChangeText={onChangeText}
      onFocus={onFocus}
      onBlur={onBlur}
      style={style}
    />
  );
}
