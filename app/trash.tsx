import { useLayoutEffect } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { deletePage, getTrash, purgeTrash, restorePage, TRASH_DAYS, type TrashRow } from '../db/pages';
import { useScreenQuery } from '../db/useLiveQuery';
import { hand, PAPER, PAPER_SHADOW } from '../constants/palette';
import { plural } from '../lib/plural';
import { confirmAction, showMenu } from '../lib/menu';
import { hapticTap, playSound } from '../lib/feedback';
import { showToast } from '../lib/toast';
import { PaperBackground } from '../components/PaperBackground';
import { PressableScale } from '../components/PressableScale';

function daysLeft(deletedAt: number) {
  const passed = (Date.now() / 1000 - deletedAt) / 86400;
  return Math.max(0, Math.ceil(TRASH_DAYS - passed));
}

// Корзина: удалённые записи живут здесь 30 дней
export default function TrashScreen() {
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const rows = useScreenQuery(getTrash, [], [] as TrashRow[], ['pages', 'folders']);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        rows.length ? (
          <Pressable
            hitSlop={10}
            onPress={() =>
              confirmAction('Очистить корзину?', 'Все записи отсюда удалятся навсегда.', async () => {
                playSound('rustle');
                await purgeTrash(db, 0);
              }, 'Очистить')
            }>
            <Text style={{ color: '#993C1D', fontSize: 15 }}>Очистить</Text>
          </Pressable>
        ) : null,
    });
  }, [navigation, rows.length, db]);

  const menu = (r: TrashRow) => {
    hapticTap();
    showMenu({
      title: r.title || 'Без названия',
      message: `Из папки «${r.folder_name}»`,
      actions: [
        {
          label: 'Восстановить',
          onPress: async () => {
            playSound('flip');
            await restorePage(db, r.id);
            showToast({ message: `Вернул в «${r.folder_name}»` });
          },
        },
        {
          label: 'Удалить навсегда',
          destructive: true,
          onPress: () =>
            confirmAction('Удалить навсегда?', 'Запись и её фото/видео исчезнут без возможности вернуть.', () => {
              playSound('rustle');
              deletePage(db, r.id);
            }),
        },
      ],
    });
  };

  return (
    <PaperBackground>
      <FlatList
        data={rows}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40, width: '100%', maxWidth: 860, alignSelf: 'center' }}
        ListHeaderComponent={
          rows.length ? (
            <Text style={{ color: PAPER.inkSoft, fontSize: 13, marginBottom: 4 }}>
              Записи удаляются насовсем через {TRASH_DAYS} дней. Нажми на запись, чтобы вернуть её.
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <PressableScale
            onPress={() => menu(item)}
            scaleTo={0.98}
            style={{ backgroundColor: PAPER.card, borderRadius: 14, padding: 14, opacity: 0.9, ...PAPER_SHADOW }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: item.folder_color }} />
              <Text style={{ flex: 1, color: PAPER.ink, ...hand(24, true) }} numberOfLines={1}>
                {item.title || 'Без названия'}
              </Text>
            </View>
            <Text style={{ color: PAPER.inkSoft, fontSize: 12 }}>
              {item.folder_name} · удалится через {plural(daysLeft(item.deleted_at ?? 0), 'день', 'дня', 'дней')}
            </Text>
          </PressableScale>
        )}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', marginTop: 60 }}>
            <Text style={{ color: PAPER.ink, ...hand(30) }}>Корзина пуста</Text>
            <Text style={{ color: PAPER.inkSoft, marginTop: 4 }}>Сюда попадают удалённые записи.</Text>
          </View>
        }
      />
    </PaperBackground>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../components/ScreenError';
