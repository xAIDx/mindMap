import { useLayoutEffect, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  createFolder,
  deleteFolder,
  Folder,
  FolderWithCount,
  getChildren,
  getFolder,
  updateFolder,
} from '../../db/folders';
import { useLiveQuery } from '../../db/useLiveQuery';
import { FolderCard } from '../../components/FolderCard';
import { NameDialog } from '../../components/NameDialog';
import { PAPER } from '../../constants/palette';

// Экран раздела: сетка папок (например, карты для лайнапов)
export default function SectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sectionId = Number(id);
  const db = useSQLiteContext();
  const navigation = useNavigation();

  const section = useLiveQuery((d) => getFolder(d, sectionId), [sectionId], null as Folder | null);
  const folders = useLiveQuery((d) => getChildren(d, sectionId), [sectionId], [] as FolderWithCount[]);

  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; folder: Folder } | null>(
    null
  );

  useLayoutEffect(() => {
    navigation.setOptions({ title: section?.name ?? '' });
  }, [navigation, section?.name]);

  const totalPages = folders.reduce((sum, f) => sum + f.pages_count, 0);

  const showMenu = (f: Folder) => {
    Alert.alert(f.name, undefined, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Удалить папку?', 'Все записи внутри тоже удалятся.', [
            { text: 'Отмена', style: 'cancel' },
            { text: 'Удалить', style: 'destructive', onPress: () => deleteFolder(db, f.id) },
          ]),
      },
      { text: 'Изменить', onPress: () => setDialog({ mode: 'edit', folder: f }) },
    ]);
  };

  return (
    <View className="flex-1">
      <Text className="px-4 pb-2 text-sm" style={{ color: PAPER.inkSoft }}>
        {folders.length} папок · {totalPages} записей
      </Text>

      <FlatList
        data={folders}
        keyExtractor={(f) => String(f.id)}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 14, paddingBottom: 100 }}
        renderItem={({ item }) => (
          <FolderCard
            name={item.name}
            color={item.color}
            subtitle={`${item.pages_count} шт`}
            onPress={() =>
              router.navigate({ pathname: '/folder/[id]', params: { id: String(item.id) } })
            }
            onLongPress={() => showMenu(item)}
          />
        )}
        ListEmptyComponent={
          <Text className="mt-10 text-center text-base" style={{ color: PAPER.inkSoft }}>
            Пока пусто. Нажми +, чтобы создать первую папку.
          </Text>
        }
      />

      <Pressable
        onPress={() => setDialog({ mode: 'create' })}
        className="absolute bottom-8 right-6 h-14 w-14 items-center justify-center rounded-full active:opacity-80"
        style={{ backgroundColor: PAPER.ink }}>
        <Text className="text-3xl" style={{ color: PAPER.bg, marginTop: -2 }}>
          +
        </Text>
      </Pressable>

      <NameDialog
        visible={dialog !== null}
        title={dialog?.mode === 'edit' ? 'Изменить папку' : 'Новая папка'}
        initialName={dialog?.mode === 'edit' ? dialog.folder.name : ''}
        initialColor={dialog?.mode === 'edit' ? dialog.folder.color : undefined}
        onCancel={() => setDialog(null)}
        onSave={async (name, color) => {
          if (dialog?.mode === 'edit') {
            await updateFolder(db, dialog.folder.id, name, color);
          } else {
            await createFolder(db, name, sectionId, color);
          }
          setDialog(null);
        }}
      />
    </View>
  );
}
