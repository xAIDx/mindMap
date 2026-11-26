import { useLayoutEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { Folder, getFolder } from '../../db/folders';
import { useLiveQuery } from '../../db/useLiveQuery';
import { PAPER } from '../../constants/palette';

// Экран папки. Страницы-дневники добавим на этапе 3.
export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const folderId = Number(id);
  const navigation = useNavigation();

  const folder = useLiveQuery((d) => getFolder(d, folderId), [folderId], null as Folder | null);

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

  return (
    <View className="flex-1 items-center justify-center p-8">
      <View className="mb-4 h-3 w-24 rounded-full" style={{ backgroundColor: folder?.color }} />
      <Text className="text-center text-base" style={{ color: PAPER.inkSoft }}>
        Здесь будут записи папки «{folder?.name}».{'\n'}Сделаем на этапе 3.
      </Text>
    </View>
  );
}
