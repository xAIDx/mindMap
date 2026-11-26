import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useFocusEffect } from 'expo-router';

type Table = 'folders' | 'pages' | 'blocks' | 'tags' | 'page_tags' | 'settings';

// Общая логика: загрузить, подписаться на изменения нужных таблиц, перезагрузить.
function useQueryCore<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  deps: unknown[],
  initial: T,
  tables: Table[],
  activeRef: RefObject<boolean> | null,
  tick: number
) {
  const db = useSQLiteContext();
  const key = JSON.stringify(deps);
  const [state, setState] = useState<{ key: string; data: T }>({ key, data: initial });

  // всегда держим свежую функцию запроса, не перезапуская подписку
  const queryRef = useRef(query);
  useLayoutEffect(() => {
    queryRef.current = query;
  });

  const tablesKey = tables.join(',');

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const watch = tablesKey.split(',');

    const load = () => {
      queryRef
        .current(db)
        .then((data) => {
          if (alive) setState({ key, data });
        })
        .catch(console.warn);
    };

    load();

    const sub = addDatabaseChangeListener((e) => {
      // реагируем только на свои таблицы
      if (!watch.includes(e.tableName)) return;
      // экран скрыт (под другим в стеке) — обновимся, когда вернёмся
      if (activeRef && !activeRef.current) return;
      // одна операция может менять много строк — собираем их в одну перезагрузку
      if (timer) clearTimeout(timer);
      timer = setTimeout(load, 40);
    });

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, [db, key, tablesKey, activeRef, tick]);

  return state.key === key ? state.data : initial;
}

// Для мест вне экранов (боковая панель): всегда живые данные
export function useLiveQuery<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  deps: unknown[],
  initial: T,
  tables: Table[]
) {
  return useQueryCore(query, deps, initial, tables, null, 0);
}

// Для экранов: пока экран закрыт другим экраном, не тратим силы на обновления,
// а при возвращении один раз перезагружаемся
export function useScreenQuery<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  deps: unknown[],
  initial: T,
  tables: Table[]
) {
  const focused = useRef(true);
  const wasHidden = useRef(false);
  const [tick, setTick] = useState(0);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (wasHidden.current) {
        wasHidden.current = false;
        setTick((t) => t + 1);
      }
      return () => {
        focused.current = false;
        wasHidden.current = true;
      };
    }, [])
  );

  return useQueryCore(query, deps, initial, tables, focused, tick);
}
