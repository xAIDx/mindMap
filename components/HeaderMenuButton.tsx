import { Pressable } from 'react-native';
import { Menu } from 'lucide-react-native';
import { openDrawer } from '../lib/drawer';
import { hapticTap } from '../lib/feedback';
import { PAPER } from '../constants/palette';

// Кнопка ☰ в шапке — открывает боковую панель
export function HeaderMenuButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Открыть разделы"
      hitSlop={12}
      onPress={() => {
        hapticTap();
        openDrawer();
      }}
      style={{ padding: 4 }}>
      <Menu size={26} color={PAPER.ink} strokeWidth={2} />
    </Pressable>
  );
}
