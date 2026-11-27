import type { SQLiteDatabase } from 'expo-sqlite';
import { router } from 'expo-router';
import { findPageByTitle } from '../db/links';
import { createPage } from '../db/pages';
import { showMenu } from './menu';
import { hapticTap, playSound } from './feedback';

/** нажали на [[ссылку]]: открыть запись, а если её нет — предложить создать рядом */
export async function openLinkedPage(db: SQLiteDatabase, fromPageId: number, title: string) {
  hapticTap();
  const id = await findPageByTitle(db, title);
  if (id) {
    playSound('flip');
    router.push({ pathname: '/page/[id]', params: { id: String(id) } });
    return;
  }
  showMenu({
    title: `Записи «${title}» пока нет`,
    message: 'Создать её в той же папке?',
    actions: [
      {
        label: 'Создать запись',
        onPress: async () => {
          const from = await db.getFirstAsync<{ folder_id: number }>('SELECT folder_id FROM pages WHERE id = ?', fromPageId);
          if (!from) return;
          const newId = await createPage(db, from.folder_id, title);
          playSound('flip');
          router.push({ pathname: '/page/[id]', params: { id: String(newId) } });
        },
      },
    ],
  });
}
