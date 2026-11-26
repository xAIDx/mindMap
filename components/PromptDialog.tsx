import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { PAPER } from '../constants/palette';

type Props = {
  visible: boolean;
  title: string;
  placeholder?: string;
  initialValue?: string;
  saveLabel?: string;
  onCancel: () => void;
  onSave: (value: string) => void;
};

// Простое окно с одним полем ввода (например, для меток)
export function PromptDialog({
  visible,
  title,
  placeholder,
  initialValue = '',
  saveLabel = 'Добавить',
  onCancel,
  onSave,
}: Props) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setValue(initialValue);
      setError('');
    }
  }, [visible, initialValue]);

  const save = () => {
    if (!value.trim()) {
      setError('Поле пустое');
      return;
    }
    onSave(value);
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
            value={value}
            onChangeText={(t) => {
              setValue(t);
              setError('');
            }}
            placeholder={placeholder}
            placeholderTextColor={PAPER.inkSoft}
            autoFocus
            autoCapitalize="none"
            onSubmitEditing={save}
            className="rounded-xl px-3 py-2 text-base"
            style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: PAPER.line, color: PAPER.ink }}
          />
          {error ? <Text className="mt-1 text-sm text-red-700">{error}</Text> : null}
          <View className="mt-5 flex-row justify-end gap-3">
            <Pressable onPress={onCancel} className="rounded-xl px-4 py-2">
              <Text style={{ color: PAPER.inkSoft }}>Отмена</Text>
            </Pressable>
            <Pressable onPress={save} className="rounded-xl px-4 py-2" style={{ backgroundColor: PAPER.ink }}>
              <Text style={{ color: PAPER.bg }}>{saveLabel}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
