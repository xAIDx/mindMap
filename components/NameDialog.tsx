import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { FOLDER_COLORS, PAPER } from '../constants/palette';

type Props = {
  visible: boolean;
  title: string;
  initialName?: string;
  initialColor?: string;
  onCancel: () => void;
  onSave: (name: string, color: string) => void;
};

// Окно «название + цвет» — для разделов и папок
export function NameDialog({
  visible,
  title,
  initialName = '',
  initialColor = FOLDER_COLORS[0].bg,
  onCancel,
  onSave,
}: Props) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setName(initialName);
      setColor(initialColor);
      setError('');
    }
  }, [visible, initialName, initialColor]);

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Введи название');
      return;
    }
    onSave(trimmed, color);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable className="flex-1 items-center justify-center bg-black/40 p-6" onPress={onCancel}>
        <Pressable
          className="w-full rounded-2xl p-5"
          style={{ backgroundColor: PAPER.bg, borderWidth: 1, borderColor: PAPER.line }}
          onPress={() => {}}>
          <Text className="mb-3 text-lg" style={{ color: PAPER.ink }}>
            {title}
          </Text>

          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError('');
            }}
            placeholder="Например, Ascent"
            placeholderTextColor={PAPER.inkSoft}
            autoFocus
            className="rounded-xl px-3 py-2 text-base"
            style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: PAPER.line, color: PAPER.ink }}
            onSubmitEditing={save}
          />
          {error ? <Text className="mt-1 text-sm text-red-700">{error}</Text> : null}

          <View className="mt-4 flex-row flex-wrap gap-2">
            {FOLDER_COLORS.map((c) => (
              <Pressable
                key={c.bg}
                onPress={() => setColor(c.bg)}
                className="h-9 w-9 rounded-full"
                style={{
                  backgroundColor: c.bg,
                  borderWidth: color === c.bg ? 3 : 1,
                  borderColor: color === c.bg ? PAPER.ink : PAPER.line,
                }}
              />
            ))}
          </View>

          <View className="mt-5 flex-row justify-end gap-3">
            <Pressable onPress={onCancel} className="rounded-xl px-4 py-2">
              <Text style={{ color: PAPER.inkSoft }}>Отмена</Text>
            </Pressable>
            <Pressable onPress={save} className="rounded-xl px-4 py-2" style={{ backgroundColor: PAPER.ink }}>
              <Text style={{ color: PAPER.bg }}>Сохранить</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
