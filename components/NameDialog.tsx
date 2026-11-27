import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { ImagePlus } from 'lucide-react-native';
import { FOLDER_COLORS, hand, PAPER, textOn } from '../constants/palette';
import { COVER_PATTERNS, coverPattern, isPhotoCover, patternCover } from '../lib/cover';
import { pickMedia, removeMedia } from '../lib/media';
import { hapticTap } from '../lib/feedback';
import { FolderShape } from './FolderShape';

type Props = {
  visible: boolean;
  title: string;
  initialName?: string;
  initialColor?: string;
  placeholder?: string;
  initialCover?: string | null;
  onCancel: () => void;
  /** cover: null — без обложки */
  onSave: (name: string, color: string, cover: string | null) => void;
};

// Окно «название + цвет + обложка» — для разделов и папок
export function NameDialog({ visible, onCancel, ...rest }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      {/* содержимое создаётся заново при каждом открытии — поля сами сбрасываются */}
      {visible ? <DialogBody onCancel={onCancel} {...rest} /> : null}
    </Modal>
  );
}

function DialogBody({
  title,
  initialName = '',
  initialColor = FOLDER_COLORS[0].bg,
  placeholder = 'Название',
  initialCover = null,
  onCancel,
  onSave,
}: Omit<Props, 'visible'>) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [cover, setCover] = useState<string | null>(initialCover);
  const [error, setError] = useState('');
  // фото, выбранные в этом окне: если их не сохранили — удаляем файлы при закрытии
  const photos = useRef({ picked: [] as string[], kept: null as string | null });

  useEffect(() => {
    const st = photos.current;
    return () => {
      for (const uri of st.picked) if (uri !== st.kept) removeMedia(uri);
    };
  }, []);

  const pickPhoto = async () => {
    hapticTap();
    try {
      const m = await pickMedia('images');
      if (!m) return;
      photos.current.picked.push(m.uri);
      setCover(m.uri);
    } catch (e) {
      console.warn(e);
    }
  };

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Введи название');
      return;
    }
    photos.current.kept = cover;
    onSave(trimmed, color, cover);
  };

  const photo = isPhotoCover(cover) ? cover : null;
  const pattern = coverPattern(cover);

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
          value={name}
          onChangeText={(t) => {
            setName(t);
            setError('');
          }}
          placeholder={placeholder}
          placeholderTextColor={PAPER.inkSoft}
          autoFocus
          className="rounded-xl px-3 py-2 text-base"
          style={{ backgroundColor: PAPER.field, borderWidth: 1, borderColor: PAPER.line, color: PAPER.ink }}
          onSubmitEditing={save}
        />
        {error ? <Text className="mt-1 text-sm text-red-700">{error}</Text> : null}

        <Text className="mt-4 text-sm" style={{ color: PAPER.inkSoft }}>
          Цвет
        </Text>
        <View className="mt-2 flex-row flex-wrap gap-2">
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

        <Text className="mt-4 text-sm" style={{ color: PAPER.inkSoft }}>
          Обложка
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 8 }}>
          <CoverOption label="Нет" selected={!cover} onPress={() => setCover(null)}>
            <FolderShape color={color} tab={5} tabRatio={0.45} radius={7} shadow={false}>
              <View style={{ height: 30 }} />
            </FolderShape>
          </CoverOption>
          {COVER_PATTERNS.map((p) => (
            <CoverOption
              key={p.kind}
              label={p.label}
              selected={pattern === p.kind}
              onPress={() => setCover(patternCover(p.kind))}>
              <FolderShape
                color={color}
                tab={5}
                tabRatio={0.45}
                radius={7}
                shadow={false}
                pattern={p.kind}
                patternColor={textOn(color)}>
                <View style={{ height: 30 }} />
              </FolderShape>
            </CoverOption>
          ))}
          <CoverOption label="Фото" selected={!!photo} onPress={pickPhoto}>
            {photo ? (
              <Image source={{ uri: photo }} style={{ width: 48, height: 35, borderRadius: 6 }} contentFit="cover" />
            ) : (
              <View
                style={{
                  width: 48,
                  height: 35,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: PAPER.inkSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <ImagePlus size={18} color={PAPER.inkSoft} />
              </View>
            )}
          </CoverOption>
        </ScrollView>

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
  );
}

function CoverOption({
  label,
  selected,
  onPress,
  children,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable onPress={onPress} style={{ alignItems: 'center', gap: 4 }}>
      <View
        style={{
          width: 56,
          padding: 2,
          borderRadius: 9,
          borderWidth: 2,
          borderColor: selected ? PAPER.ink : 'transparent',
        }}>
        {children}
      </View>
      <Text style={{ color: selected ? PAPER.ink : PAPER.inkSoft, fontSize: 11 }}>{label}</Text>
    </Pressable>
  );
}
