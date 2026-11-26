import { useRef, useState } from 'react';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Circle, MoveUpRight, PenLine, Undo2 } from 'lucide-react-native';
import { hapticTap } from '../lib/feedback';
import { isTinyMark, MARK_COLORS, type Mark, type MarkKind } from '../lib/marks';
import { MarksOverlay } from './MarksOverlay';

type Props = {
  visible: boolean;
  uri: string;
  ratio: number;
  marks: Mark[] | undefined;
  onCancel: () => void;
  onSave: (marks: Mark[]) => void;
};

const TOOLS: { kind: MarkKind; label: string; Icon: typeof PenLine }[] = [
  { kind: 'arrow', label: 'Стрелка', Icon: MoveUpRight },
  { kind: 'line', label: 'Линия', Icon: PenLine },
  { kind: 'circle', label: 'Круг', Icon: Circle },
];

// Рисование на фото: стрелки, линии от руки, круги. Оригинал фото не меняется
export function MarkupEditor({ visible, onCancel, ...rest }: Props) {
  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      {/* содержимое создаётся заново при каждом открытии */}
      {visible ? <EditorBody onCancel={onCancel} {...rest} /> : null}
    </Modal>
  );
}

function EditorBody({ uri, ratio, marks: initial, onCancel, onSave }: Omit<Props, 'visible'>) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [marks, setMarks] = useState<Mark[]>(initial ?? []);
  const [draft, setDraft] = useState<Mark | null>(null);
  const [tool, setTool] = useState<MarkKind>('arrow');
  const [color, setColor] = useState(MARK_COLORS[0]);

  // фото вписываем в экран между верхней и нижней панелью
  const maxW = win.width - 24;
  const maxH = win.height - insets.top - insets.bottom - 200;
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }

  // текущая отметка, пока палец на фото
  const draftRef = useRef<Mark | null>(null);

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (e) => {
      const x = clamp01(e.x / w);
      const y = clamp01(e.y / h);
      draftRef.current = { kind: tool, color, pts: [x, y, x, y] };
      setDraft(draftRef.current);
    },
    onUpdate: (e) => {
      const d = draftRef.current;
      if (!d) return;
      const x = clamp01(e.x / w);
      const y = clamp01(e.y / h);
      if (d.kind === 'line') {
        const lx = d.pts[d.pts.length - 2];
        const ly = d.pts[d.pts.length - 1];
        // точки ближе 3 px не добавляем — линия легче
        if (Math.hypot((x - lx) * w, (y - ly) * h) < 3) return;
        draftRef.current = { ...d, pts: [...d.pts, x, y] };
      } else {
        draftRef.current = { ...d, pts: [d.pts[0], d.pts[1], x, y] };
      }
      setDraft(draftRef.current);
    },
    onFinalize: () => {
      const m = draftRef.current;
      draftRef.current = null;
      setDraft(null);
      if (m && !isTinyMark(m, w, h)) {
        hapticTap();
        setMarks((all) => [...all, m]);
      }
    },
  });

  const pickTool = (k: MarkKind) => {
    hapticTap();
    setTool(k);
  };
  const pickColor = (c: string) => {
    hapticTap();
    setColor(c);
  };

  const shown = draft ? [...marks, draft] : marks;

  return (
    <GestureHandlerRootView
      style={{ flex: 1, backgroundColor: '#111', paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center justify-between px-4" style={{ height: 56 }}>
        <Pressable onPress={onCancel} hitSlop={10}>
          <Text style={{ color: '#D3D1C7', fontSize: 16 }}>Отмена</Text>
        </Pressable>
        <Pressable
          onPress={() => setMarks((all) => all.slice(0, -1))}
          disabled={!marks.length}
          hitSlop={10}
          style={{ opacity: marks.length ? 1 : 0.35 }}>
          <Undo2 size={22} color="#F1EFE8" />
        </Pressable>
        <Pressable onPress={() => onSave(marks)} hitSlop={10}>
          <Text style={{ color: '#FAC775', fontSize: 16, fontWeight: '600' }}>Готово</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: w, height: h }}>
          <Image source={{ uri }} style={{ width: w, height: h }} contentFit="cover" />
          <MarksOverlay marks={shown} width={w} height={h} />
          {/* прозрачный слой ловит касания */}
          <GestureDetector gesture={pan}>
            <View style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} />
          </GestureDetector>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 14 }}>
        <View className="flex-row justify-center" style={{ gap: 10 }}>
          {TOOLS.map(({ kind, label, Icon }) => (
            <Pressable
              key={kind}
              onPress={() => pickTool(kind)}
              className="flex-row items-center rounded-full px-3 py-2"
              style={{ gap: 6, backgroundColor: tool === kind ? '#F1EFE8' : 'rgba(255,255,255,0.1)' }}>
              <Icon size={16} color={tool === kind ? '#2C2C2A' : '#F1EFE8'} />
              <Text style={{ color: tool === kind ? '#2C2C2A' : '#F1EFE8', fontSize: 13 }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View className="flex-row justify-center" style={{ gap: 14 }}>
          {MARK_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => pickColor(c)}
              hitSlop={6}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: c,
                borderWidth: color === c ? 3 : 1,
                borderColor: color === c ? '#F1EFE8' : 'rgba(255,255,255,0.3)',
              }}
            />
          ))}
        </View>
      </View>
    </GestureHandlerRootView>
  );
}


const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
