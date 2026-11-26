import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createFolder, deleteFolder, Folder, getSections, updateFolder } from '../db/folders';
import { useLiveQuery } from '../db/useLiveQuery';
import { PAPER, textOn } from '../constants/palette';
import { NameDialog } from './NameDialog';

type Props = { navigation: { closeDrawer: () => void } };

// Левая панель: разделы в виде цветных вкладок
export function SectionsDrawer({ navigation }: Props) {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const sections = useLiveQuery(getSections, [], [] as Folder[]);

  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; folder: Folder } | null>(
    null
  );

  const open = (id: number) => {
    navigation.closeDrawer();
    router.navigate({ pathname: '/section/[id]', params: { id: String(id) } });
  };

  const showMenu = (s: Folder) => {
    Alert.alert(s.name, undefined, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Удалить раздел?', 'Все папки и записи внутри тоже удалятся.', [
            { text: 'Отмена', style: 'cancel' },
            {
              text: 'Удалить',
              style: 'destructive',
              onPress: async () => {
                await deleteFolder(db, s.id);
                router.navigate('/');
              },
            },
          ]),
      },
      { text: 'Изменить', onPress: () => setDialog({ mode: 'edit', folder: s }) },
    ]);
  };

  return (
    <View className="flex-1" style={{ backgroundColor: PAPER.panel, paddingTop: insets.top + 16 }}>
      <Text className="mb-4 ml-5 text-xl tracking-widest" style={{ color: PAPER.ink }}>
        Разделы
      </Text>

      <ScrollView contentContainerStyle={{ paddingLeft: 12, paddingBottom: insets.bottom + 24 }}>
        {sections.map((s) => (
          <Pressable
            key={s.id}
            onPress={() => open(s.id)}
            onLongPress={() => showMenu(s)}
            className="mb-1.5 h-12 justify-center rounded-l-xl px-4 active:opacity-80"
            style={{ backgroundColor: s.color }}>
            <Text className="text-right text-base" style={{ color: textOn(s.color) }} numberOfLines={1}>
              {s.name}
            </Text>
          </Pressable>
        ))}

        <Pressable
          onPress={() => setDialog({ mode: 'create' })}
          className="mt-2 h-12 justify-center rounded-l-xl px-4"
          style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: PAPER.line, borderRightWidth: 0 }}>
          <Text style={{ color: PAPER.inkSoft }}>+ Новый раздел</Text>
        </Pressable>

        {sections.length > 0 ? (
          <Text className="ml-1 mt-3 text-xs" style={{ color: PAPER.inkSoft }}>
            Удерживай вкладку, чтобы изменить или удалить
          </Text>
        ) : null}
      </ScrollView>

      <NameDialog
        visible={dialog !== null}
        title={dialog?.mode === 'edit' ? 'Изменить раздел' : 'Новый раздел'}
        initialName={dialog?.mode === 'edit' ? dialog.folder.name : ''}
        initialColor={dialog?.mode === 'edit' ? dialog.folder.color : undefined}
        onCancel={() => setDialog(null)}
        onSave={async (name, color) => {
          if (dialog?.mode === 'edit') {
            await updateFolder(db, dialog.folder.id, name, color);
            setDialog(null);
          } else {
            const id = await createFolder(db, name, null, color);
            setDialog(null);
            open(id);
          }
        }}
      />
    </View>
  );
}
