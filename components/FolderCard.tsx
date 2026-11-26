import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { hand, PAPER_SHADOW, textOn } from '../constants/palette';
import { coverPattern, isPhotoCover } from '../lib/cover';
import { FolderShape } from './FolderShape';
import { PressableScale } from './PressableScale';

type Props = {
  name: string;
  color: string;
  cover?: string | null;
  subtitle?: string;
  onPress: () => void;
  onLongPress?: () => void;
};

const TAB = 12;

// Карточка-папка: одна фигура с «ушком», при нажатии чуть проседает.
// Обложка — узор на самой папке или фото, приклеенное скотчем справа
export function FolderCard({ name, color, cover, subtitle, onPress, onLongPress }: Props) {
  const text = textOn(color);
  const photo = isPhotoCover(cover) ? cover : null;
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      scaleTo={0.96}
      style={{ flex: 1 }}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${name}, ${subtitle}` : name}
      accessibilityHint={onLongPress ? 'Удерживай, чтобы изменить' : undefined}>
      <FolderShape color={color} tab={TAB} tabRatio={0.45} pattern={coverPattern(cover)} patternColor={text}>
        <View
          style={{
            height: 88,
            justifyContent: 'flex-end',
            paddingHorizontal: 12,
            paddingBottom: 10,
            paddingRight: photo ? 76 : 12,
          }}>
          <Text style={{ color: text, ...hand(25) }} numberOfLines={1}>
            {name}
          </Text>
          {subtitle ? (
            <Text className="text-xs" style={{ color: text, opacity: 0.8 }} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {photo ? <PhotoSticker uri={photo} /> : null}
      </FolderShape>
    </PressableScale>
  );
}

function PhotoSticker({ uri }: { uri: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        right: 10,
        top: 8,
        width: 62,
        height: 66,
        padding: 3,
        borderRadius: 4,
        backgroundColor: '#FBF8F1',
        transform: [{ rotate: '4deg' }],
        ...PAPER_SHADOW,
      }}>
      <Image source={{ uri }} style={{ flex: 1, borderRadius: 2 }} contentFit="cover" transition={150} />
      {/* полоска скотча */}
      <View
        style={{
          position: 'absolute',
          top: -6,
          left: 16,
          width: 30,
          height: 12,
          backgroundColor: 'rgba(250,238,218,0.75)',
          transform: [{ rotate: '-6deg' }],
        }}
      />
    </View>
  );
}
