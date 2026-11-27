import { useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { hand, PAPER } from '../constants/palette';

type Props = {
  visible: boolean;
  title: string;
  placeholder?: string;
  initialValue?: string;
  saveLabel?: string;
  onCancel: () => void;
  onSave: (value: string) => void;
};

// Простое окно с одним полем ввода (метки, ссылки)
export function PromptDialog({ visible, onCancel, ...rest }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      {visible ? <DialogBody onCancel={onCancel} {...rest} /> : null}
    </Modal>
  );
}

function DialogBody({
  title,
  placeholder,
  initialValue = '',
  saveLabel = 'Добавить',
  onCancel,
  onSave,
}: Omit<Props, 'visible'>) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');

  const save = () => {
    if (!value.trim()) {
      setError('Поле пустое');
      return;
    }
    onSave(value);
  };

  return (
    <Pressable className="flex-1 items-center justify-center bg-black/40 p-6" onPress={onCancel}>
      <Pressable
        className="w-full rounded-2xl p-5"
        // maxWidth — чтобы на широком экране ПК окно не растягивалось (телефон уже 560)
        style={{ backgroundColor: PAPER.bg, borderWidth: 1, borderColor: PAPER.line, maxWidth: 560 }}
        onPress={() => {}}>
        <Text className="mb-3" style={{ color: PAPER.ink, ...hand(28) }}>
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
          style={{ backgroundColor: PAPER.field, borderWidth: 1, borderColor: PAPER.line, color: PAPER.ink }}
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
  );
}
