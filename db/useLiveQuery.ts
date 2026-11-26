import { useCallback, useEffect, useState } from 'react';
import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';

// Загружает данные из базы и сам перезагружает их при любом изменении в базе.
// Благодаря этому панель и экраны обновляются сразу после создания/удаления.
export function useLiveQuery<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  deps: unknown[],
  initial: T
) {
  const db = useSQLiteContext();
  const [data, setData] = useState<T>(initial);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => {
    query(db).then(setData).catch(console.warn);
  }, [db, ...deps]);

  useEffect(() => {
    load();
    const sub = addDatabaseChangeListener(load);
    return () => sub.remove();
  }, [load]);

  return data;
}
