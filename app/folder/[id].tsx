import { useLayoutEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Folder, getFolder } from '../../db/folders';
import { createPage, deletePage, getPages, PageRow } from '../../db/pages';
import { getFolderTags } from '../../db/tags';
import { useLiveQuery } from '../../db/useLiveQuery';
import { PAPER } from '../../constants/palette';

function formatDate(sec: number) {
  return new Date(sec * 1000).toLocaleDateString('ru-RU');
}

// Экран папки: список записей (например, лайнапов на карте) + фильтр по меткам
export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const folderId = Number(id);
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const [tag, setTag] = useState<string | null>(null);

  const folder = useLiveQuery((d) => getFolder(d, folderId), [folderId], null as Folder | null);
  const pages = useLiveQuery((d) => getPages(d, folderId, tag), [folderId, tag], [] as PageRow[]);
  const tags = useLiveQuery((d) => getFolderTags(d, folderId), [folderId], [] as string[]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: folder?.name ?? '',
      headerLeft: () => (
        <Pressable onPress={() => router.back()} className="px-4 py-2">
          <Text className="text-2xl" style={{ color: PAPER.ink }}>
            ←
          </Text>
        </Pressable>
      ),
    });
  }, [navigation, folder?.name]);

  const openPage = (pageId: number, isNew = false) =>
    router.navigate({
      pathname: '/page/[id]',
      params: { id: String(pageId), ...(isNew ? { isNew: '1' } : {}) },
    });

  const showMenu = (p: PageRow) => {
    Alert.alert(p.title || 'Без названия', undefined, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Удалить запись?', 'Это нельзя отменить.', [
            { text: 'Отмена', style: 'cancel' },
            { text: 'Удалить', style: 'destructive', onPress: () => deletePage(db, p.id) },
          ]),
      },
    ]);
  };

  return (
    <View className="flex-1">
      {tags.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="max-h-12 grow-0"
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
          {[null, ...tags].map((t) => {
            const active = tag === t;
            return (
              <Pressable
                key={t ?? '__all'}
                onPress={() => setTag(t)}
                className="rounded-full px-3 py-1"
                style={{
                  backgroundColor: active ? PAPER.ink : 'transparent',
                  borderWidth: 1,
                  borderColor: active ? PAPER.ink : PAPER.line,
                }}>
                <Text className="text-sm" style={{ color: active ? PAPER.bg : PAPER.inkSoft }}>
                  {t ? `#${t}` : 'все'}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <FlatList
        data={pages}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openPage(item.id)}
            onLongPress={() => showMenu(item)}
            className="rounded-xl p-3 active:opacity-80"
            style={{
              backgroundColor: PAPER.card,
              borderWidth: 1,
              borderColor: PAPER.line,
              borderLeftWidth: 6,
              borderLeftColor: folder?.color ?? PAPER.line,
            }}>
            <Text className="text-base font-medium" style={{ color: PAPER.ink }} numberOfLines={1}>
              {item.title || 'Без названия'}
            </Text>
            <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
              {item.tags?.split(',').map((t) => (
                <Text key={t} className="text-xs" style={{ color: PAPER.inkSoft }}>
                  #{t}
                </Text>
              ))}
              <Text className="ml-auto text-xs" style={{ color: PAPER.line }}>
                {formatDate(item.updated_at)}
              </Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <Text className="mt-10 text-center text-base" style={{ color: PAPER.inkSoft }}>
            {tag ? `Нет записей с меткой #${tag}` : 'Пока пусто. Нажми +, чтобы создать запись.'}
          </Text>
        }
      />

      <Pressable
        onPress={async () => openPage(await createPage(db, folderId), true)}
        className="absolute bottom-8 right-6 h-14 w-14 items-center justify-center rounded-full active:opacity-80"
        style={{ backgroundColor: PAPER.ink }}>
        <Text className="text-3xl" style={{ color: PAPER.bg, marginTop: -2 }}>
          +
        </Text>
      </Pressable>
    </View>
  );
}
