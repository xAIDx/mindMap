import { Text, View } from 'react-native';
import { PAPER } from '../constants/palette';

// Стартовый экран: подсказка, пока раздел не выбран
export default function Home() {
  return (
    <View className="flex-1 items-center justify-center p-8">
      <Text className="mb-2 text-2xl" style={{ color: PAPER.ink }}>
        Мои полки
      </Text>
      <Text className="text-center text-base" style={{ color: PAPER.inkSoft }}>
        Открой панель слева (☰) и выбери раздел или создай новый.
      </Text>
    </View>
  );
}
