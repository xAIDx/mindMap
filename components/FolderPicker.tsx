import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAllFolders, type FolderWithSection } from '../db/folders';
import { useLiveQuery } from '../db/useLiveQuery';
import { hand, PAPER, PAPER_SHADOW, textOn } from '../constants/palette';
import { PressableScale } from './PressableScale';

type Props = {
  visible: boolean;
  title: string;
  /** папку, где запись лежит сейчас, показываем неактивной */
  currentFolderId?: number;
  onPick: (folder: FolderWithSection) => void;
  onClose: () => void;
};

// Выбор папки (для переноса записи): разделы → папки
export function FolderPicker({ visible, ...rest }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={rest.onClose}>
      {visible ? <PickerBody {...rest} /> : null}
    </Modal>
  );
}

function PickerBody({ title, currentFolderId, onPick, onClose }: Omit<Props, 'visible'>) {
  const insets = useSafeAreaInsets();
  const folders = useLiveQuery(getAllFolders, [], [] as FolderWithSection[], ['folders']);
  const [open, setOpen] = useState<number | null>(null);

  // группируем папки по разделам
  const groups = new Map<number, { name: string; color: string; items: FolderWithSection[] }>();
  for (const f of folders) {
    const sid = f.parent_id ?? 0;
    if (!groups.has(sid)) groups.set(sid, { name: f.section_name, color: f.section_color, items: [] });
    groups.get(sid)!.items.push(f);
  }

  return (
    <Pressable
      onPress={onClose}
      style={{
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(44,44,42,0.35)',
        padding: 12,
        paddingBottom: insets.bottom + 12,
      }}>
      <Pressable
        onPress={() => {}}
        style={{ maxHeight: '75%', backgroundColor: PAPER.bg, borderRadius: 22, padding: 18, ...PAPER_SHADOW }}>
        <Text style={{ color: PAPER.ink, ...hand(30) }}>{title}</Text>
        <ScrollView style={{ marginTop: 8 }} contentContainerStyle={{ gap: 8 }}>
          {groups.size === 0 ? (
            <Text style={{ color: PAPER.inkSoft }}>Других папок пока нет.</Text>
          ) : null}
          {[...groups.entries()].map(([sid, g]) => {
            const isOpen = open === sid || groups.size === 1;
            return (
              <View key={sid}>
                <PressableScale
                  onPress={() => setOpen(isOpen ? null : sid)}
                  style={{ height: 46, borderRadius: 12, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: g.color }}>
                  <Text style={{ color: textOn(g.color), ...hand(22, true) }}>
                    {isOpen ? '▾ ' : '▸ '}
                    {g.name}
                  </Text>
                </PressableScale>
                {isOpen ? (
                  <View style={{ marginLeft: 14, marginTop: 6, gap: 6 }}>
                    {g.items.map((f) => {
                      const current = f.id === currentFolderId;
                      return (
                        <PressableScale
                          key={f.id}
                          disabled={current}
                          onPress={() => onPick(f)}
                          style={{
                            height: 44,
                            borderRadius: 10,
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingHorizontal: 12,
                            backgroundColor: PAPER.card,
                            borderWidth: 1,
                            borderColor: PAPER.line,
                            opacity: current ? 0.5 : 1,
                          }}>
                          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: f.color, marginRight: 10 }} />
                          <Text style={{ color: PAPER.ink, flex: 1 }}>{f.name}</Text>
                          {current ? <Text style={{ color: PAPER.inkSoft, fontSize: 12 }}>сейчас здесь</Text> : null}
                        </PressableScale>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
        <Pressable onPress={onClose} style={{ height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
          <Text style={{ color: PAPER.inkSoft }}>Отмена</Text>
        </Pressable>
      </Pressable>
    </Pressable>
  );
}
