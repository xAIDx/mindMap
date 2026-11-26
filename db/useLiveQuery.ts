import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';

// Загружает данные из базы и сам перезагружает их при любом изменении в базе.
// Когда меняются параметры (другая папка), старые данные не показываются ни на миг.
export function useLiveQuery<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  deps: unknown[],
  initial: T
) {
  const db = useSQLiteContext();
  const key = JSON.stringify(deps);
  const [state, setState] = useState<{ key: string; data: T }>({ key, data: initial });

  // всегда держим свежую функцию запроса, не перезапуская подписку
  const queryRef = useRef(query);
  useLayoutEffect(() => {
    queryRef.current = query;
  });

  useEffect(() => {
    let active = true;
    const load = () => {
      queryRef
        .current(db)
        .then((data) => {
          if (active) setState({ key, data });
        })
        .catch(console.warn);
    };
    load();
    const sub = addDatabaseChangeListener(load);
    return () => {
      active = false;
      sub.remove();
    };
  }, [db, key]);

  return state.key === key ? state.data : initial;
}
