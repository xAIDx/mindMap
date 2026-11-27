import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { removeTagFromPage, Tag } from '../../db/tags';
import { PAPER } from '../../constants/palette';
import { hapticTap } from '../../lib/feedback';
import { showMenu } from '../../lib/menu';

type Props = {
  pageId: number;
  tags: Tag[];
  onAddTag: () => void; // нажали «+ метка»
};

// Строка меток под заголовком: #метка #метка + метка
export function TagRow({ pageId, tags, onAddTag }: Props) {
  const db = useSQLiteContext();

  const tagMenu = (t: Tag) => {
    hapticTap();
    showMenu({
      title: `#${t.name}`,
      actions: [
        {
          label: 'Все записи с этой меткой',
          onPress: () => router.push({ pathname: '/tag/[name]', params: { name: t.name } }),
        },
        { label: 'Убрать с записи', destructive: true, onPress: () => removeTagFromPage(db, pageId, t.id) },
      ],
    });
  };

  return (
    <View className="mb-4 flex-row flex-wrap items-center gap-1.5">
      {tags.map((t) => (
        <Pressable
          key={t.id}
          onPress={() => tagMenu(t)}
          className="rounded-full px-2.5 py-0.5"
          style={{ backgroundColor: PAPER.panel, borderWidth: 1, borderColor: PAPER.line }}>
          <Text className="text-xs" style={{ color: PAPER.inkSoft }}>
            #{t.name}
          </Text>
        </Pressable>
      ))}
      <Pressable onPress={onAddTag} className="rounded-full px-2.5 py-0.5">
        <Text className="text-xs" style={{ color: PAPER.inkSoft }}>
          + метка
        </Text>
      </Pressable>
    </View>
  );
}
