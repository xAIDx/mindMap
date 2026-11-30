import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { GrowingTextInput } from '../GrowingTextInput';
import { BlockData, parseBlock } from '../../db/blocks';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { PAPER } from '../../constants/palette';
import { extractUrl } from '../../lib/linkPreview';
import { clearUndoTarget, setUndoTarget } from '../../lib/undo';
import { continueList, hasRich } from '../../lib/richText';
import { cutAt, splitters } from '../../lib/blockSplit';
import { RichText } from './RichText';
import { openLinkedPage } from '../../lib/links';
import { useSQLiteContext } from 'expo-sqlite';

import type { InnerProps } from './types';

// Открыть абзац для письма по id (например, из «Enter» в названии)
export const focusers = new Map<number, () => void>();
export function focusBlock(id: number) {
  focusers.get(id)?.();
}

// функция, а не константа: цвет берётся из текущей темы
const textStyle = () => ({ color: PAPER.ink, fontSize: 17, lineHeight: 25, paddingVertical: 4, paddingRight: 4 }) as const;

// (ПК-версия этого блока — в TextBlock.web.tsx: там редактирование «как в Obsidian»)
// Текст: по умолчанию просто текст (страница свободно листается),
// нажал на абзац — он становится полем ввода с курсором там, куда нажал
type Line = { x: number; y: number; width: number; height: number; text: string };

// Примерно находим, на какую букву нажали, по раскладке строк
function offsetAt(lines: Line[], x: number, y: number, fallback: number) {
  if (!lines.length) return fallback;
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i];
    if (y < L.y + L.height || i === lines.length - 1) {
      const len = L.text.replace(/\n$/, '').length;
      const frac = L.width > 0 ? Math.min(1, Math.max(0, (x - L.x) / L.width)) : 1;
      return Math.min(fallback, idx + Math.round(frac * len));
    }
    idx += L.text.length;
  }
  return fallback;
}

export function TextBlock({
  block,
  autoFocus,
  onChange,
  onFocus,
  onPasteLink,
  onEmptyBlur,
  isLast,
  onCaret,
}: InnerProps & {
  onPasteLink?: (url: string) => void;
  onEmptyBlur?: () => void;
  isLast?: boolean;
  onCaret?: (screenY: number) => void;
}) {
  const [text, setText] = useState(parseBlock<'text'>(block).text ?? '');
  const [editing, setEditing] = useState(!!autoFocus);
  const [sel, setSel] = useState<{ start: number; end: number } | undefined>(() =>
    autoFocus ? { start: text.length, end: text.length } : undefined
  );
  const db = useSQLiteContext();
  const lines = useRef<Line[]>([]);
  const save = useDebouncedCallback((t: string) => onChange({ text: t } satisfies BlockData['text']));

  // история для «↶»: снимок текста, если между правками была пауза
  const history = useRef<string[]>([]);
  const lastSnap = useRef(0);
  const remember = (prev: string) => {
    const now = Date.now();
    if (now - lastSnap.current > 700 || !history.current.length) {
      history.current.push(prev);
      if (history.current.length > 100) history.current.shift();
    }
    lastSnap.current = now;
  };
  const undo = useCallback(() => {
    const prev = history.current.pop();
    if (prev === undefined) return;
    setText(prev);
    save(prev);
  }, [save]);

  const update = (t: string) => {
    setText(t);
    save(t);
  };

  // где стоит курсор — там режем абзац, если через «+» добавляют блок посреди текста
  const caret = useRef<number | null>(null);
  useEffect(() => {
    splitters.set(block.id, () => {
      const cut = cutAt(text, caret.current);
      if (!cut) return null;
      caret.current = null;
      update(cut.before);
      onChange({ text: cut.before }); // сразу, не дожидаясь паузы
      return cut.after;
    });
    return () => {
      splitters.delete(block.id);
    };
  });

  // чтобы абзац можно было открыть для письма снаружи
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  // где внутри абзаца нажали и стоит ли курсор в самом конце — для прокрутки к курсору
  const tapY = useRef<number | null>(null);
  const atEnd = useRef(true);
  const contentH = useRef(0);
  const reportCaret = (mode: 'tap' | 'end') => {
    inputRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      if (mode === 'tap' && tapY.current !== null) onCaret?.(y + Math.min(h, tapY.current + 26));
      // курсор в конце: низ самого текста (у последнего абзаца поле выше текста)
      else onCaret?.(y + Math.min(h, contentH.current || h));
    });
  };
  useEffect(() => {
    focusers.set(block.id, () => {
      if (inputRef.current) inputRef.current.focus();
      else {
        setSel({ start: text.length, end: text.length });
        setEditing(true);
      }
    });
    return () => {
      focusers.delete(block.id);
    };
  }, [block.id, text.length]);

  if (!editing) {
    // есть пункты, списки, «Подпись:» или `код` — показываем красиво
    if (hasRich(text)) {
      return (
        <View>
          <RichText
            text={text}
            baseStyle={textStyle()}
            onLink={(title) => openLinkedPage(db, block.page_id, title)}
            onTap={(pos, y) => {
              tapY.current = y;
              setSel({ start: pos, end: pos });
              setEditing(true);
            }}
          />
          {isLast ? (
            <Pressable
              onPress={() => {
                tapY.current = null;
                setSel({ start: text.length, end: text.length });
                setEditing(true);
              }}
              style={{ minHeight: 260 }}
            />
          ) : null}
        </View>
      );
    }
    return (
      <Pressable
        onPress={(e) => {
          tapY.current = e.nativeEvent.locationY;
          const pos = offsetAt(lines.current, e.nativeEvent.locationX, e.nativeEvent.locationY, text.length);
          setSel({ start: pos, end: pos });
          setEditing(true);
        }}>
        <Text
          onTextLayout={(e) => {
            lines.current = e.nativeEvent.lines;
          }}
          style={textStyle()}>
          {text}
        </Text>
        {/* последний абзац тянется вниз: нажал на пустое место — пишешь */}
        {isLast ? <View style={{ minHeight: 260 }} /> : null}
      </Pressable>
    );
  }

  return (
    <GrowingTextInput
      ref={inputRef}
      onFocus={() => {
        setTimeout(() => reportCaret(tapY.current !== null ? 'tap' : 'end'), 60);
        setUndoTarget(undo);
        onFocus?.();
      }}
      onBlur={() => {
        clearUndoTarget(undo);
        setEditing(false);
        if (!text.trim()) onEmptyBlur?.();
      }}
      multiline
      scrollEnabled={false}
      autoFocus
      value={text}
      onChangeText={(t) => {
        remember(text);
        // Enter в списке — следующий номер или маркер сам
        const list = continueList(text, t);
        if (list) {
          update(list.text);
          setSel({ start: list.caret, end: list.caret });
          return;
        }
        // вставили ссылку (добавилось сразу много символов) — убираем её из текста и делаем карточку
        if (onPasteLink && t.length - text.length > 6) {
          const url = extractUrl(t);
          if (url && !text.includes(url)) {
            update(t.replace(url, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd());
            onPasteLink(url);
            return;
          }
        }
        update(t);
      }}
      selection={sel}
      onSelectionChange={(e) => {
        if (sel) setSel(undefined);
        caret.current = e.nativeEvent.selection.start;
        atEnd.current = e.nativeEvent.selection.end >= text.length;
      }}
      onContentSizeChange={(e) => {
        contentH.current = e.nativeEvent.contentSize.height;
        // пишешь в конце и текст растёт вниз — следим, чтобы строка не ушла под клавиатуру
        if (atEnd.current) {
          tapY.current = null;
          reportCaret('end');
        }
      }}
      style={[textStyle(), isLast && { minHeight: 260, textAlignVertical: 'top' }]}
    />
  );
}
