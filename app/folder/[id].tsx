import { useLayoutEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Folder, getFolder } from '../../db/folders';
import { createPage, getPages, movePage, PageRow } from '../../db/pages';
import { getFolderTags } from '../../db/tags';
import { useScreenQuery } from '../../db/useLiveQuery';
import { PAPER, PAPER_SHADOW } from '../../constants/palette';
import { PaperBackground } from '../../components/PaperBackground';
import { PageCard } from '../../components/PageCard';
import { PressableScale } from '../../components/PressableScale';
import { hapticTap, playSound } from '../../lib/feedback';
import { openPageMenu } from '../../lib/pageActions';
import { showToast } from '../../lib/toast';
import { FolderPicker } from '../../components/FolderPicker';
import Animated, { FadeInDown } from 'react-native-reanimated';


// Экран папки: список записей (например, лайнапов на карте) + фильтр по меткам
export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const folderId = Number(id);
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const [tag, setTag] = useState<string | null>(null);
  const [moving, setMoving] = useState<PageRow | null>(null);

  const folder = useScreenQuery((d) => getFolder(d, folderId), [folderId], null as Folder | null, ['folders']);
  const pages = useScreenQuery((d) => getPages(d, folderId, tag), [folderId, tag], [] as PageRow[], [
    'pages',
    'blocks',
    'tags',
    'page_tags',
  ]);
  const tags = useScreenQuery((d) => getFolderTags(d, folderId), [folderId], [] as string[], [
    'tags',
    'page_tags',
    'pages',
  ]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: folder?.name ?? '',
    });
  }, [navigation, folder?.name]);

  const openPage = (pageId: number, isNew = false) => {
    playSound('flip');
    hapticTap();
    router.push({
      pathname: '/page/[id]',
      params: { id: String(pageId), ...(isNew ? { isNew: '1' } : {}) },
    });
  };

  const pageMenu = (p: PageRow) => openPageMenu(db, p, { onMove: () => setMoving(p) });


  return (
    <PaperBackground>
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
                onPress={() => {
                  hapticTap();
                  setTag(t);
                }}
                onLongPress={() => {
                  if (!t) return;
                  hapticTap();
                  router.push({ pathname: '/tag/[name]', params: { name: t } });
                }}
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
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 110 }}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(index * 30).duration(220)}>
            <PageCard
              page={item}
              index={index}
              color={folder?.color ?? PAPER.line}
              onPress={() => openPage(item.id)}
              onLongPress={() => pageMenu(item)}
            />
          </Animated.View>
        )}
        ListEmptyComponent={
          <Text className="mt-10 text-center text-base" style={{ color: PAPER.inkSoft }}>
            {tag ? `Нет записей с меткой #${tag}` : 'Здесь пока пусто.\nНажми «+», чтобы создать первую запись.'}
          </Text>
        }
      />

      <PressableScale
        onPress={async () => openPage(await createPage(db, folderId), true)}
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
      <FolderPicker
        visible={moving !== null}
        title="Куда переместить?"
        currentFolderId={folderId}
        onClose={() => setMoving(null)}
        onPick={async (f) => {
          const p = moving;
          setMoving(null);
          if (!p) return;
          playSound('flip');
          await movePage(db, p.id, f.id);
          showToast({
            message: `Перенёс в «${f.name}»`,
            actionLabel: 'Вернуть',
            onAction: () => movePage(db, p.id, folderId),
          });
        }}
      />
    </PaperBackground>
  );
}
