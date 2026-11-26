import { Text, View } from 'react-native';
import { hand, textOn } from '../constants/palette';
import { FolderShape } from './FolderShape';
import { PressableScale } from './PressableScale';

type Props = {
  name: string;
  color: string;
  subtitle?: string;
  onPress: () => void;
  onLongPress?: () => void;
};

// Карточка-папка: одна фигура с «ушком», при нажатии чуть проседает
export function FolderCard({ name, color, subtitle, onPress, onLongPress }: Props) {
  const text = textOn(color);
  return (
    <PressableScale onPress={onPress} onLongPress={onLongPress} delayLongPress={300} scaleTo={0.96} style={{ flex: 1 }}>
      <FolderShape color={color} tab={12} tabRatio={0.45}>
        <View style={{ height: 88, justifyContent: 'flex-end', paddingHorizontal: 12, paddingBottom: 10 }}>
          <Text style={{ color: text, ...hand(25) }} numberOfLines={1}>
            {name}
          </Text>
          {subtitle ? (
            <Text className="text-xs" style={{ color: text, opacity: 0.8 }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </FolderShape>
    </PressableScale>
  );
}
