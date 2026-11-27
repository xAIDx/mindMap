import type { SQLiteDatabase } from 'expo-sqlite';
import { router } from 'expo-router';
import { duplicatePage, restorePage, setPinned, trashPage, type Page } from '../db/pages';
import { hapticTap, playSound } from './feedback';
import { showMenu, type MenuAction } from './menu';
import { showToast } from './toast';
import { shareAsMarkdown } from './exportMarkdown';

// Одно меню записи для всех экранов: закрепить, дублировать, переместить, в корзину
export function openPageMenu(db: SQLiteDatabase, page: Page, opts: { onMove?: () => void } = {}) {
  hapticTap();
  const actions: MenuAction[] = [
    {
      label: page.pinned ? 'Открепить' : 'Закрепить наверху',
      onPress: async () => {
        playSound('tap');
        await setPinned(db, page.id, !page.pinned);
      },
    },
    {
      label: 'Дублировать',
      onPress: async () => {
        playSound('pencil');
        const id = await duplicatePage(db, page.id);
        if (id) {
          showToast({
            message: 'Копия создана',
            actionLabel: 'Открыть',
            onAction: () => router.push({ pathname: '/page/[id]', params: { id: String(id) } }),
          });
        }
      },
    },
  ];
  if (opts.onMove) actions.push({ label: 'Переместить в другую папку', onPress: opts.onMove });
  actions.push({
    label: 'Поделиться',
    hint: '(.md)',
    onPress: () => shareAsMarkdown(db, page.id),
  });
  actions.push({
    label: 'В корзину',
    destructive: true,
    onPress: async () => {
      playSound('rustle');
      await trashPage(db, page.id);
      showToast({
        message: 'Запись в корзине',
        actionLabel: 'Вернуть',
        onAction: () => restorePage(db, page.id),
      });
    },
  });
  showMenu({ title: page.title || 'Без названия', actions });
}
