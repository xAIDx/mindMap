import { useLayoutEffect, useState } from 'react';
import { FlatList, Text } from 'react-native';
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
import { useScreenQuery } from '../../db/useLiveQuery';
import { FolderCard } from '../../components/FolderCard';
import { NameDialog } from '../../components/NameDialog';
import { PAPER, PAPER_SHADOW } from '../../constants/palette';
import { PaperBackground } from '../../components/PaperBackground';
import { PressableScale } from '../../components/PressableScale';
import { hapticTap, playSound } from '../../lib/feedback';
import { confirmAction, showMenu } from '../../lib/menu';
import { foldersLabel, recordsLabel } from '../../lib/plural';
import Animated, { FadeInDown } from 'react-native-reanimated';

// Экран раздела: сетка папок (например, карты для лайнапов)
export default function SectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sectionId = Number(id);
  const db = useSQLiteContext();
  const navigation = useNavigation();

  const section = useScreenQuery((d) => getFolder(d, sectionId), [sectionId], null as Folder | null, ['folders']);
  const folders = useScreenQuery((d) => getChildren(d, sectionId), [sectionId], [] as FolderWithCount[], [
    'folders',
    'pages',
  ]);

  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; folder: Folder } | null>(
    null
  );

  useLayoutEffect(() => {
    navigation.setOptions({ title: section?.name ?? '' });
  }, [navigation, section?.name]);

  const totalPages = folders.reduce((sum, f) => sum + f.pages_count, 0);

  const folderMenu = (f: Folder) => {
    showMenu({
      title: f.name,
      actions: [
        { label: 'Изменить', onPress: () => setDialog({ mode: 'edit', folder: f }) },
        {
          label: 'Удалить',
          destructive: true,
          onPress: () =>
            confirmAction('Удалить папку?', 'Все записи внутри тоже удалятся.', () => {
              playSound('rustle');
              deleteFolder(db, f.id);
            }),
        },
      ],
    });
  };

  return (
    <PaperBackground>
      <Text className="px-4 pb-2 text-sm" style={{ color: PAPER.inkSoft, width: '100%', maxWidth: 860, alignSelf: 'center' }}>
        {foldersLabel(folders.length)} · {recordsLabel(totalPages)}
      </Text>

      <FlatList
        data={folders}
        keyExtractor={(f) => String(f.id)}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 14, paddingBottom: 100, width: '100%', maxWidth: 860, alignSelf: 'center' }}
        renderItem={({ item, index }) => (
          <Animated.View style={{ flex: 1 }} entering={FadeInDown.delay(index * 40).duration(250)}>
            <FolderCard
              name={item.name}
              color={item.color}
              cover={item.cover}
              subtitle={recordsLabel(item.pages_count)}
              onPress={() => {
                playSound('flip');
                hapticTap();
                router.push({ pathname: '/folder/[id]', params: { id: String(item.id) } });
              }}
              onLongPress={() => {
                hapticTap();
                folderMenu(item);
              }}
            />
          </Animated.View>
        )}
        ListEmptyComponent={
          <Text className="mt-10 text-center text-base" style={{ color: PAPER.inkSoft }}>
            Здесь пока пусто.
Нажми «+», чтобы создать первую папку.
          </Text>
        }
      />

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Новая папка"
        onPress={() => setDialog({ mode: 'create' })}
        scaleTo={0.9}
        style={{
          position: 'absolute',
          bottom: 32,
          right: 24,
          width: 58,
          height: 58,
          borderRadius: 29,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: PAPER.ink,
          ...PAPER_SHADOW,
          elevation: 5,
        }}>
        <Text style={{ color: PAPER.bg, fontSize: 30, lineHeight: 34 }}>+</Text>
      </PressableScale>

      <NameDialog
        visible={dialog !== null}
        title={dialog?.mode === 'edit' ? 'Изменить папку' : 'Новая папка'}
        placeholder="Название папки"
        initialName={dialog?.mode === 'edit' ? dialog.folder.name : ''}
        initialColor={dialog?.mode === 'edit' ? dialog.folder.color : undefined}
        initialCover={dialog?.mode === 'edit' ? dialog.folder.cover : null}
        onCancel={() => setDialog(null)}
        onSave={async (name, color, cover) => {
          if (dialog?.mode === 'edit') {
            await updateFolder(db, dialog.folder.id, name, color, cover);
          } else {
            await createFolder(db, name, sectionId, color, null, cover);
            playSound('pencil');
          }
          setDialog(null);
        }}
      />
    </PaperBackground>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../../components/ScreenError';
