// ПК-версия текстового блока: редактирование «как в Word».
// Пока абзац не трогаешь — оформление (пункты, заголовки, **жирный**…) показано красиво.
// Кликнул — весь абзац становится одним полем ввода: можно выделять сколько угодно строк,
// Ctrl+A, копировать, удалять. Значки ** и 1. видны, пока пишешь; клик мимо — снова красиво.
// (Телефонная версия — TextBlock.tsx, её это не касается.)
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import { Pressable, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { BlockData, parseBlock } from '../../db/blocks';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import { PAPER } from '../../constants/palette';
import { extractUrl } from '../../lib/linkPreview';
import { clearUndoTarget, setUndoTarget } from '../../lib/undo';
import { continueList, hasRich, stripBold } from '../../lib/richText';
import { openLinkedPage } from '../../lib/links';
import { cutAt, splitters } from '../../lib/blockSplit';
import { GrowingTextInput } from '../GrowingTextInput';
import { RichText } from './RichText';
import type { InnerProps } from './types';

// Открыть абзац для письма по id (например, из «Enter» в названии)
export const focusers = new Map<number, () => void>();
export function focusBlock(id: number) {
  focusers.get(id)?.();
}

const textStyle = () =>
  ({
    color: PAPER.ink,
    fontSize: 17,
    lineHeight: 25,
    paddingVertical: 4,
    paddingRight: 4,
  }) as const;

type Area = HTMLTextAreaElement;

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
  const save = useDebouncedCallback((t: string) =>
    onChange({ text: t } satisfies BlockData['text'])
  );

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

  // editing — абзац открыт для правки одним полем; иначе текст с оформлением показан красиво
  const [editing, setEditing] = useState(false);
  const mode = editing || !hasRich(text) ? 'edit' : 'view';
  const fieldRef = useRef<ComponentRef<typeof GrowingTextInput>>(null);
  // куда поставить курсор после перерисовки (клик по красивому тексту, Enter в списке)
  const pendingCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = fieldRef.current as unknown as Area | null;
    if (pendingCaret.current == null || !el?.setSelectionRange) return;
    if (document.activeElement !== el) el.focus();
    el.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });
  // открыть поле и поставить курсор на место pos в тексте
  const editAt = (pos: number) => {
    pendingCaret.current = pos;
    setEditing(true);
  };

  useEffect(() => {
    focusers.set(block.id, () => {
      pendingCaret.current = textRef.current.length;
      setEditing(true);
      (fieldRef.current as unknown as Area | null)?.focus();
    });
    return () => {
      focusers.delete(block.id);
    };
  }, [block.id]);

  // где был курсор, когда ушли из поля (нажали «+») — там режем абзац для нового блока
  const lastCaret = useRef<number | null>(null);
  useEffect(() => {
    splitters.set(block.id, () => {
      const el = fieldRef.current as unknown as Area | null;
      const pos = el && document.activeElement === el ? el.selectionStart : lastCaret.current;
      const cut = cutAt(textRef.current, pos);
      if (!cut) return null;
      lastCaret.current = null;
      update(cut.before);
      onChange({ text: cut.before }); // сразу, не дожидаясь паузы
      return cut.after;
    });
    return () => {
      splitters.delete(block.id);
    };
  });

  // вставили ссылку прямо в текст — убираем её и делаем карточку
  const pastedLink = (prev: string, next: string) => {
    if (!onPasteLink || next.length - prev.length <= 6) return null;
    const url = extractUrl(next);
    if (!url || prev.includes(url)) return null;
    onPasteLink(url);
    return next
      .replace(url, '')
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trimEnd();
  };

  // вставка текста: значки жирного (**…**) из чатов и сайтов убираем
  useEffect(() => {
    const el = fieldRef.current as unknown as Area | null;
    if (!el?.addEventListener) return;
    const onPaste = (e: ClipboardEvent) => {
      const raw = e.clipboardData?.getData('text/plain');
      if (!raw) return;
      const clean = stripBold(raw);
      if (clean === raw) return; // нечего чистить — пусть вставляется как обычно
      e.preventDefault();
      const prev = el.value;
      el.setRangeText(clean, el.selectionStart, el.selectionEnd, 'end');
      const caret = el.selectionEnd;
      const next = el.value;
      const cleaned = pastedLink(prev, next);
      pendingCaret.current = cleaned == null ? caret : null;
      update(cleaned ?? next);
    };
    el.addEventListener('paste', onPaste);
    return () => el.removeEventListener('paste', onPaste);
  });

  // ---------- правка: одно поле на весь абзац, как в Word ----------
  if (mode === 'edit') {
    return (
      <View>
        <GrowingTextInput
          ref={fieldRef}
          multiline
          autoFocus={!!autoFocus}
          value={text}
          onFocus={() => {
            setEditing(true);
            setUndoTarget(undo);
            onFocus?.();
          }}
          onBlur={() => {
            const el = fieldRef.current as unknown as Area | null;
            lastCaret.current = el ? el.selectionStart : null;
            setEditing(false);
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

  // ---------- просмотр: красивый текст, клик — открыть для правки в этом месте ----------
  return (
    <View>
      <RichText
        text={text}
        baseStyle={textStyle()}
        onLink={(title) => openLinkedPage(db, block.page_id, title)}
        onTap={(pos) => editAt(pos)}
      />
      {/* последний абзац тянется вниз: клик по пустому месту — пишешь в конце */}
      {isLast ? (
        <Pressable
          onPress={() => editAt(text.length)}
          style={{ minHeight: 220, cursor: 'text' } as object}
        />
      ) : null}
    </View>
  );
}
