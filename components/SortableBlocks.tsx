import { useLayoutEffect, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const GAP = 12;
const HOLD_MS = 350;

type Layouts = Record<number, { y: number; h: number }>;

type Props<T extends { id: number }> = {
  items: T[];
  renderItem: (item: T) => ReactNode;
  onReorder: (ids: number[]) => void;
  onDragChange?: (dragging: boolean) => void;
  onDragStart?: () => void;
};

// Список блоков, которые можно перетаскивать: зажал → блок приподнимается → тащишь → отпускаешь
export function SortableBlocks<T extends { id: number }>({
  items,
  renderItem,
  onReorder,
  onDragChange,
  onDragStart,
}: Props<T>) {
  // Свой порядок сразу после отпускания, пока база не сохранила новый.
  // base — каким был порядок из базы в момент отпускания; как только база изменилась, берём её порядок.
  const [pending, setPending] = useState<{ local: number[]; base: string } | null>(null);
  const ids = items.map((i) => i.id);
  const visibleIds = pending && pending.base === ids.join(',') ? pending.local : ids;
  const byId = new Map(items.map((i) => [i.id, i]));

  const layouts = useSharedValue<Layouts>({});
  const dragId = useSharedValue(-1);
  const dragFrom = useSharedValue(-1);
  const dragTo = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const dragH = useSharedValue(0);

  // когда новый порядок уже нарисован — сбрасываем состояние перетаскивания без анимации
  useLayoutEffect(() => {
    dragId.set(-1);
    dragY.set(0);
  }, [pending, dragId, dragY]);

  const drop = (from: number, to: number) => {
    onDragChange?.(false);
    if (from === to || from < 0) {
      dragId.set(-1);
      dragY.set(0);
      return;
    }
    const next = [...visibleIds];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setPending({ local: next, base: ids.join(',') });
    onReorder(next);
  };

  const start = () => {
    onDragChange?.(true);
    onDragStart?.();
  };

  return (
    <View>
      {visibleIds.map((id, index) => {
        const item = byId.get(id);
        if (!item) return null;
        return (
          <SortableRow
            key={id}
            id={id}
            index={index}
            ids={visibleIds}
            layouts={layouts}
            dragId={dragId}
            dragFrom={dragFrom}
            dragTo={dragTo}
            dragY={dragY}
            dragH={dragH}
            onStart={start}
            onDrop={drop}>
            {renderItem(item)}
          </SortableRow>
        );
      })}
    </View>
  );
}

type RowProps = {
  id: number;
  index: number;
  ids: number[];
  layouts: SharedValue<Layouts>;
  dragId: SharedValue<number>;
  dragFrom: SharedValue<number>;
  dragTo: SharedValue<number>;
  dragY: SharedValue<number>;
  dragH: SharedValue<number>;
  onStart: () => void;
  onDrop: (from: number, to: number) => void;
  children: ReactNode;
};

function SortableRow({
  id,
  index,
  ids,
  layouts,
  dragId,
  dragFrom,
  dragTo,
  dragY,
  dragH,
  onStart,
  onDrop,
  children,
}: RowProps) {
  const onLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    layouts.set({ ...layouts.value, [id]: { y, h: height } });
  };

  const pan = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    onActivate: () => {
      'worklet';
      dragId.set(id);
      dragFrom.set(index);
      dragTo.set(index);
      dragY.set(0);
      dragH.set(layouts.value[id]?.h ?? 0);
      scheduleOnRN(onStart);
    },
    onUpdate: (e) => {
      'worklet';
      if (dragId.value !== id) return;
      dragY.set(e.translationY);
      const me = layouts.value[id];
      if (!me) return;
      const center = me.y + me.h / 2 + e.translationY;
      let to = 0;
      for (let k = 0; k < ids.length; k++) {
        const other = ids[k];
        if (other === id) continue;
        const L = layouts.value[other];
        if (L && L.y + L.h / 2 < center) to++;
      }
      dragTo.set(to);
    },
    onFinalize: () => {
      'worklet';
      if (dragId.value !== id) return;
      scheduleOnRN(onDrop, dragFrom.value, dragTo.value);
    },
  });

  const style = useAnimatedStyle(() => {
    const active = dragId.value;
    if (active === -1) {
      return { zIndex: 0, transform: [{ translateY: 0 }, { scale: 1 }] };
    }
    if (active === id) {
      return {
        zIndex: 10,
        transform: [{ translateY: dragY.value }, { scale: withSpring(1.04) }],
      };
    }
    const from = dragFrom.value;
    const to = dragTo.value;
    const gap = dragH.value + GAP;
    let shift = 0;
    if (from < to && index > from && index <= to) shift = -gap;
    else if (from > to && index >= to && index < from) shift = gap;
    return { zIndex: 0, transform: [{ translateY: withTiming(shift, { duration: 160 }) }, { scale: 1 }] };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View onLayout={onLayout} style={[{ marginBottom: GAP }, style]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
