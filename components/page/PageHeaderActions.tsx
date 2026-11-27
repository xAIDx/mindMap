import { Pressable, View } from 'react-native';
import { Share2, Trash2, Undo2 } from 'lucide-react-native';
import { PAPER } from '../../constants/palette';

type Props = {
  canUndo: boolean;
  onUndo: () => void;
  onShare: () => void;
  onDelete: () => void;
};

// Кнопки справа в шапке записи: отменить, поделиться (.md), удалить
export function PageHeaderActions({ canUndo, onUndo, onShare, onDelete }: Props) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      {canUndo ? (
        <Pressable onPress={onUndo} hitSlop={10} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel="Отменить">
          <Undo2 size={22} color={PAPER.ink} strokeWidth={2} />
        </Pressable>
      ) : null}
      <Pressable onPress={onShare} hitSlop={10} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel="Поделиться как Markdown">
        <Share2 size={21} color={PAPER.inkSoft} strokeWidth={2} />
      </Pressable>
      <Pressable onPress={onDelete} hitSlop={10} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel="Удалить запись">
        <Trash2 size={22} color={PAPER.inkSoft} strokeWidth={2} />
      </Pressable>
    </View>
  );
}
