import { Text, View } from 'react-native';
import { hand, PAPER } from '../constants/palette';
import { PaperBackground } from '../components/PaperBackground';

// Стартовый экран: подсказка, пока раздел не выбран
export default function Home() {
  return (
    <PaperBackground dots>
      <View className="flex-1 items-center justify-center p-8">
        <Text style={{ color: PAPER.ink, ...hand(44) }}>Мои полки</Text>
        <Text className="mt-2 text-center text-base" style={{ color: PAPER.inkSoft }}>
          Нажми ☰ слева сверху, чтобы выбрать раздел или создать новый.
        </Text>
      </View>
    </PaperBackground>
  );
}
