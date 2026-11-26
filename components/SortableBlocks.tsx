import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  scrollTo,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withSpring,
  withTiming,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const GAP = 12;
const HOLD_MS = 350;
// насколько близко к краю экрана начинать прокрутку и как быстро ехать
const EDGE_TOP = 150;
const EDGE_BOTTOM = 200;
const MAX_SPEED = 14;

type Layouts = Record<number, { y: number; h: number }>;

type Props<T extends { id: number }> = {
  items: T[];
  renderItem: (item: T) => ReactNode;
  onReorder: (ids: number[]) => void;
  onDragChange?: (dragging: boolean) => void;
  onDragStart?: () => void;
  /** можно ли таскать этот элемент (текст — нельзя) */
  canDrag?: (item: T) => boolean;
  /** прокрутка страницы — чтобы ехать, когда блок тащат к краю */
  scrollRef: AnimatedRef<any>;
  scrollY: SharedValue<number>;
};

type Shared = {
  ids: SharedValue<number[]>;
  layouts: SharedValue<Layouts>;
  dragId: SharedValue<number>;
  dragFrom: SharedValue<number>;
  dragTo: SharedValue<number>;
  dragY: SharedValue<number>;
  dragH: SharedValue<number>;
  touchY: SharedValue<number>;
  startScroll: SharedValue<number>;
  speed: SharedValue<number>;
  scrollY: SharedValue<number>;
};

// Пересчитать, где сейчас блок и на какое место он встанет (с учётом прокрутки)
function recompute(sh: Shared) {
  'worklet';
  const id = sh.dragId.value;
  if (id === -1) return;
  const me = sh.layouts.value[id];
  if (!me) return;
  const dy = sh.touchY.value + (sh.scrollY.value - sh.startScroll.value);
  sh.dragY.set(dy);
  const center = me.y + me.h / 2 + dy;
  let to = 0;
  const ids = sh.ids.value;
  for (let k = 0; k < ids.length; k++) {
    if (ids[k] === id) continue;
    const L = sh.layouts.value[ids[k]];
    if (L && L.y + L.h / 2 < center) to++;
  }
  sh.dragTo.set(to);
}

// Список блоков, которые можно перетаскивать: зажал → блок приподнимается → тащишь → отпускаешь.
// У края экрана страница сама прокручивается.
export function SortableBlocks<T extends { id: number }>({
  items,
  renderItem,
  onReorder,
  onDragChange,
  onDragStart,
  canDrag,
  scrollRef,
  scrollY,
}: Props<T>) {
  const { height: winH } = useWindowDimensions();

  // Свой порядок сразу после отпускания, пока база не сохранила новый.
  const [pending, setPending] = useState<{ local: number[]; base: string } | null>(null);
  const ids = items.map((i) => i.id);
  const visibleIds = pending && pending.base === ids.join(',') ? pending.local : ids;
  const byId = new Map(items.map((i) => [i.id, i]));

  const sh: Shared = {
    ids: useSharedValue<number[]>([]),
    layouts: useSharedValue<Layouts>({}),
    dragId: useSharedValue(-1),
    dragFrom: useSharedValue(-1),
    dragTo: useSharedValue(-1),
    dragY: useSharedValue(0),
    dragH: useSharedValue(0),
    touchY: useSharedValue(0),
    startScroll: useSharedValue(0),
    speed: useSharedValue(0),
    scrollY,
  };

  const idsKey = visibleIds.join(',');
  useEffect(() => {
    sh.ids.set(idsKey ? idsKey.split(',').map(Number) : []);
  }, [idsKey, sh.ids]);

  // когда новый порядок уже нарисован — сбрасываем перетаскивание без анимации
  useLayoutEffect(() => {
    sh.dragId.set(-1);
    sh.dragY.set(0);
  }, [pending, sh.dragId, sh.dragY]);

  // каждый кадр: если блок держат у края — прокручиваем страницу
  useFrameCallback(() => {
    'worklet';
    if (sh.dragId.value === -1 || sh.speed.value === 0) return;
    const next = Math.max(0, sh.scrollY.value + sh.speed.value);
    scrollTo(scrollRef, 0, next, false);
    recompute(sh);
  });

  const drop = (from: number, to: number) => {
    onDragChange?.(false);
    if (from === to || from < 0) {
      sh.dragId.set(-1);
      sh.dragY.set(0);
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
            sh={sh}
            winH={winH}
            draggable={canDrag ? canDrag(item) : true}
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
  sh: Shared;
  winH: number;
  draggable: boolean;
  onStart: () => void;
  onDrop: (from: number, to: number) => void;
  children: ReactNode;
};

function SortableRow({ id, index, sh, winH, draggable, onStart, onDrop, children }: RowProps) {
  const onLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    sh.layouts.set({ ...sh.layouts.value, [id]: { y, h: height } });
  };

  const pan = usePanGesture({
    enabled: draggable,
    activateAfterLongPress: HOLD_MS,
    onActivate: () => {
      'worklet';
      sh.dragId.set(id);
      sh.dragFrom.set(index);
      sh.dragTo.set(index);
      sh.dragY.set(0);
      sh.touchY.set(0);
      sh.startScroll.set(sh.scrollY.value);
      sh.dragH.set(sh.layouts.value[id]?.h ?? 0);
      scheduleOnRN(onStart);
    },
    onUpdate: (e) => {
      'worklet';
      if (sh.dragId.value !== id) return;
      sh.touchY.set(e.translationY);
      // палец у края — едем
      const y = e.absoluteY;
      let speed = 0;
      if (y < EDGE_TOP) speed = -MAX_SPEED * Math.min(1, (EDGE_TOP - y) / EDGE_TOP);
      else if (y > winH - EDGE_BOTTOM) speed = MAX_SPEED * Math.min(1, (y - (winH - EDGE_BOTTOM)) / EDGE_BOTTOM);
      sh.speed.set(speed);
      recompute(sh);
    },
    onFinalize: () => {
      'worklet';
      sh.speed.set(0);
      if (sh.dragId.value !== id) return;
      scheduleOnRN(onDrop, sh.dragFrom.value, sh.dragTo.value);
    },
  });

  const style = useAnimatedStyle(() => {
    const active = sh.dragId.value;
    if (active === -1) {
      return { zIndex: 0, transform: [{ translateY: 0 }, { scale: 1 }] };
    }
    if (active === id) {
      return {
        zIndex: 10,
        transform: [{ translateY: sh.dragY.value }, { scale: withSpring(1.04) }],
      };
    }
    const from = sh.dragFrom.value;
    const to = sh.dragTo.value;
    const gap = sh.dragH.value + GAP;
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
