import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Link2 } from 'lucide-react-native';
import { getBacklinks, type Backlink } from '../db/links';
import { useScreenQuery } from '../db/useLiveQuery';
import { PAPER } from '../constants/palette';
import { hapticTap, playSound } from '../lib/feedback';

// Внизу записи: какие записи ссылаются на эту через [[Название]]
export function Backlinks({ pageId, title }: { pageId: number; title: string }) {
  const links = useScreenQuery(
    (d) => getBacklinks(d, pageId, title),
    [pageId, title],
    [] as Backlink[],
    ['blocks', 'pages']
  );
  if (!links.length) return null;

  return (
    <View style={{ marginTop: 24, paddingTop: 12, borderTopWidth: 1, borderColor: PAPER.line, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Link2 size={15} color={PAPER.inkSoft} />
        <Text style={{ color: PAPER.inkSoft, fontSize: 13 }}>Ссылаются сюда</Text>
      </View>
      {links.map((l) => (
        <Pressable
          key={l.id}
          accessibilityRole="link"
          onPress={() => {
            hapticTap();
            playSound('flip');
            router.push({ pathname: '/page/[id]', params: { id: String(l.id) } });
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingVertical: 10,
            paddingHorizontal: 12,
            borderRadius: 12,
            backgroundColor: PAPER.card,
            borderWidth: 1,
            borderColor: PAPER.line,
          }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: l.folder_color }} />
          <Text style={{ color: PAPER.ink, fontSize: 15, flex: 1 }} numberOfLines={1}>
            {l.title || 'Без названия'}
          </Text>
          <Text style={{ color: PAPER.inkSoft, fontSize: 12 }} numberOfLines={1}>
            {l.folder_name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
