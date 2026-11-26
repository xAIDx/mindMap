import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Pin } from 'lucide-react-native';
import { pageSummary, type PageRow } from '../db/pages';
import { hand, PAPER, PAPER_SHADOW } from '../constants/palette';
import { plural } from '../lib/plural';
import { PressableScale } from './PressableScale';

type Props = {
  page: PageRow;
  color: string;
  index: number;
  /** показать, из какой папки запись (на главном экране и в поиске) */
  folderName?: string;
  onPress: () => void;
  onLongPress: () => void;
};

function formatDate(sec: number) {
  const d = new Date(sec * 1000);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

// Запись в списке — как листок из блокнота с полоской скотча цвета папки
export function PageCard({ page, color, index, folderName, onPress, onLongPress }: Props) {
  const { preview, thumb } = pageSummary(page);
  const tags = page.tags ? page.tags.split(',') : [];
  const extras = [
    page.media_count ? plural(page.media_count, 'фото/видео', 'фото/видео', 'фото/видео') : null,
    page.link_count ? plural(page.link_count, 'ссылка', 'ссылки', 'ссылок') : null,
  ].filter(Boolean);
  const tilt = index % 2 === 0 ? '-0.4deg' : '0.4deg';

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[page.title || 'Без названия', preview].filter(Boolean).join('. ')}
      accessibilityHint="Удерживай, чтобы открыть меню записи"
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      scaleTo={0.98}
      style={{
        backgroundColor: PAPER.card,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingTop: 14,
        paddingBottom: 12,
        marginTop: 6,
        transform: [{ rotate: tilt }],
        ...PAPER_SHADOW,
      }}>
      {/* скотч */}
      <View
        style={{
          position: 'absolute',
          top: -7,
          left: 20,
          width: 52,
          height: 16,
          borderRadius: 2,
          backgroundColor: color,
          opacity: 0.85,
          transform: [{ rotate: '-5deg' }],
        }}
      />

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {page.pinned ? (
              <Pin size={16} color={color === PAPER.line ? PAPER.inkSoft : PAPER.ink} fill={color} strokeWidth={2} />
            ) : null}
            <Text style={{ flex: 1, color: PAPER.ink, ...hand(26, true) }} numberOfLines={1}>
              {page.title || 'Без названия'}
            </Text>
          </View>
          {preview ? (
            <Text className="mt-0.5 text-sm" style={{ color: PAPER.inkSoft, lineHeight: 19 }} numberOfLines={2}>
              {preview}
            </Text>
          ) : null}
        </View>

        {thumb ? (
          <Image
            source={{ uri: thumb }}
            contentFit="cover"
            style={{
              width: 58,
              height: 58,
              borderRadius: 6,
              borderWidth: 3,
              borderColor: PAPER.card,
              transform: [{ rotate: '3deg' }],
            }}
          />
        ) : null}
      </View>

      <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {tags.map((t) => (
          <View
            key={t}
            style={{ backgroundColor: PAPER.panel, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text className="text-xs" style={{ color: PAPER.inkSoft }}>
              #{t}
            </Text>
          </View>
        ))}
        {extras.length ? (
          <Text className="text-xs" style={{ color: PAPER.inkSoft }}>
            {extras.join(' · ')}
          </Text>
        ) : null}
        <Text className="text-xs" style={{ color: PAPER.inkSoft, marginLeft: 'auto', opacity: 0.8 }}>
          {folderName ? `${folderName} · ` : ''}
          {formatDate(page.updated_at)}
        </Text>
      </View>
    </PressableScale>
  );
}
