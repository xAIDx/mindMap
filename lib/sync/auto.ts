// Когда синхронизироваться — само, без кнопок:
// • при запуске и при входе в аккаунт;
// • через пару секунд после любой правки (что-то попало в «исходящие»);
// • раз в 30 секунд, пока приложение открыто, — забрать правки с другого устройства;
// • когда возвращаешься в приложение.
import { AppState } from 'react-native';
import { addDatabaseChangeListener, type SQLiteDatabase } from 'expo-sqlite';
import { getSetting } from '../../db/settings';
import { supabase } from '../supabase';
import { syncNow } from './engine';
import { setSyncStatus } from './status';

const AFTER_EDIT_MS = 2500;
const POLL_MS = 30_000;

let started = false;

// ошибки Supabase — не Error, а объект { message, code, details, hint }: достаём из него текст
export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object') {
    const o = e as { message?: string; code?: string; details?: string; hint?: string; error?: string };
    const parts = [o.message ?? o.error, o.details, o.hint, o.code && `код ${o.code}`].filter(Boolean);
    if (parts.length) return parts.join(' · ');
    try {
      return JSON.stringify(e);
    } catch {
      // ниже — запасной вариант
    }
  }
  return String(e);
}

export async function runSync(db: SQLiteDatabase) {
  setSyncStatus({ state: 'syncing' });
  try {
    const res = await syncNow(db);
    if (!res) {
      setSyncStatus({ state: 'off' });
      return;
    }
    setSyncStatus({ state: 'idle', message: undefined, last: Date.now() });
  } catch (e) {
    const message = errorText(e);
    console.warn('Синхронизация не удалась:', message);
    setSyncStatus({ state: 'error', message });
  }
}

export function startAutoSync(db: SQLiteDatabase) {
  const sb = supabase();
  if (!sb || started) return;
  started = true;

  getSetting(db, 'sync_last').then((v) => v && setSyncStatus({ last: Number(v) }));

  let timer: ReturnType<typeof setTimeout> | null = null;
  const soon = (ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => runSync(db), ms);
  };

  // любая правка → «исходящие» пополнились → отправим чуть позже (набираешь текст — не на каждую букву)
  addDatabaseChangeListener((e) => {
    if (e.tableName === 'sync_outbox') soon(AFTER_EDIT_MS);
  });

  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') soon(100);
    if (event === 'SIGNED_OUT') setSyncStatus({ state: 'off' });
  });

  setInterval(() => {
    if (AppState.currentState === 'active') runSync(db);
  }, POLL_MS);
  AppState.addEventListener('change', (s) => {
    if (s === 'active') soon(300);
  });

  soon(1500);
}
