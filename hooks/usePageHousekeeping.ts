import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addBlock, Block, deleteBlock, mergeAdjacentText, parseBlock } from '../db/blocks';
import { deletePage } from '../db/pages';

// пустой ли это абзац (без текста или одни пробелы)
export const isEmptyText = (b: Block) => b.type === 'text' && !(parseBlock<'text'>(b).text ?? '').trim();

type Options = {
  db: SQLiteDatabase;
  pageId: number;
  title: string;
  blocks: Block[] | null; // null — блоки ещё не загрузились
  tagCount: number;
  onTextMerged: () => void; // куски текста склеились — абзац нужно перерисовать
};

// «Уборка» записи, которую экран делает сам, без участия пользователя:
// 1) пустую новую запись удаляем, когда уходим с экрана;
// 2) в конце записи всегда есть пустой абзац, куда можно сразу писать;
// 3) при открытии убираем лишние пустые абзацы и склеиваем соседние тексты.
export function usePageHousekeeping({ db, pageId, title, blocks, tagCount, onTextMerged }: Options) {
  // 1. Пустая запись. Значения кладём в ref, чтобы при уходе с экрана видеть самые свежие.
  const titleRef = useRef(title);
  const contentCountRef = useRef(0);
  useEffect(() => {
    titleRef.current = title;
    contentCountRef.current = (blocks?.length ?? 0) + tagCount;
  });
  useFocusEffect(
    useCallback(() => {
      return () => {
        if (!titleRef.current.trim() && contentCountRef.current === 0) {
          deletePage(db, pageId);
        }
      };
    }, [db, pageId])
  );

  // 2. Пустой абзац в конце (в новой записи и после фото/видео/ссылки)
  const addingTail = useRef(false);
  useEffect(() => {
    if (!blocks || addingTail.current) return;
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'text') return;
    addingTail.current = true;
    addBlock(db, pageId, 'text', { text: '' }).finally(() => {
      addingTail.current = false;
    });
  }, [blocks, db, pageId]);

  // 3. Лишние пустые абзацы (кроме последнего) — один раз при открытии записи
  const cleaned = useRef<number | null>(null);
  const mergedRef = useRef(onTextMerged);
  useEffect(() => {
    mergedRef.current = onTextMerged;
  });
  useEffect(() => {
    if (!blocks || cleaned.current === pageId) return;
    cleaned.current = pageId;
    const extra = blocks.slice(0, -1).filter(isEmptyText);
    (async () => {
      for (const b of extra) await deleteBlock(db, b.id);
      if (await mergeAdjacentText(db, pageId)) mergedRef.current();
    })();
  }, [blocks, db, pageId]);
}
