import { useLayoutEffect } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { getPagesByTag, type PageWithFolder } from '../../db/pages';
import { useScreenQuery } from '../../db/useLiveQuery';
import { hand, PAPER } from '../../constants/palette';
import { recordsLabel } from '../../lib/plural';
import { hapticTap, playSound } from '../../lib/feedback';
import { openPageMenu } from '../../lib/pageActions';
import { PaperBackground } from '../../components/PaperBackground';
import { PageCard } from '../../components/PageCard';

// Все записи с одной меткой — из всех разделов и папок сразу
export default function TagScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const tag = String(name ?? '');
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const pages = useScreenQuery((d) => getPagesByTag(d, tag), [tag], [] as PageWithFolder[], [
    'pages',
    'blocks',
    'folders',
    'tags',
    'page_tags',
  ]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: `#${tag}` });
  }, [navigation, tag]);

  return (
    <PaperBackground>
      <FlatList
        data={pages}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40, width: '100%', maxWidth: 1000, alignSelf: 'center' }}
        ListHeaderComponent={
          pages.length ? (
            <Text style={{ color: PAPER.inkSoft, fontSize: 13 }}>{recordsLabel(pages.length)} из всех папок</Text>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(index * 30).duration(220)}>
            <PageCard
              page={item}
              index={index}
              color={item.folder_color}
              folderName={item.folder_name}
              onPress={() => {
                playSound('flip');
                hapticTap();
                router.push({ pathname: '/page/[id]', params: { id: String(item.id) } });
              }}
              onLongPress={() => openPageMenu(db, item)}
            />
          </Animated.View>
        )}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', marginTop: 60 }}>
            <Text style={{ color: PAPER.ink, ...hand(28) }}>Пусто</Text>
            <Text style={{ color: PAPER.inkSoft, marginTop: 4 }}>Ни у одной записи нет метки #{tag}.</Text>
          </View>
        }
      />
    </PaperBackground>
  );
}

// экран упал — показываем ScreenError вместо вылета приложения
export { ScreenError as ErrorBoundary } from '../../components/ScreenError';
