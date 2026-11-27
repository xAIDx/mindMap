// Состояние синхронизации для экрана «Синхронизация» и значка: идёт / ошибка / когда была последняя.
export type SyncStatus = { state: 'off' | 'idle' | 'syncing' | 'error'; message?: string; last?: number };

let status: SyncStatus = { state: 'off' };
const subs = new Set<() => void>();

export const getSyncStatus = () => status;
export function setSyncStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  subs.forEach((f) => f());
}
export function subscribeSyncStatus(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
