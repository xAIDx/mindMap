import { Pressable, Text, View } from 'react-native';
import { textOn } from '../constants/palette';

type Props = {
  name: string;
  color: string;
  subtitle?: string;
  onPress: () => void;
  onLongPress?: () => void;
};

// Карточка-папка с «ушком» сверху слева
export function FolderCard({ name, color, subtitle, onPress, onLongPress }: Props) {
  const text = textOn(color);
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} className="flex-1 pt-3 active:opacity-80">
      <View
        className="absolute left-0 top-0 h-4 w-[55%] rounded-t-lg"
        style={{ backgroundColor: color }}
      />
      <View className="h-20 justify-end rounded-b-xl rounded-tr-xl p-3" style={{ backgroundColor: color }}>
        <Text className="text-base font-medium" style={{ color: text }} numberOfLines={1}>
          {name}
        </Text>
        {subtitle ? (
          <Text className="text-xs" style={{ color: text, opacity: 0.8 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
