// Клиент Supabase — через него идут вход в аккаунт, записи и файлы.
// Вход (сессия) хранится в маленькой отдельной базе expo-sqlite/kv-store — работает и на телефоне, и на ПК.
import './polyfills';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import { SUPABASE_ANON_KEY, SUPABASE_URL, syncConfigured } from '../constants/supabase';

let client: SupabaseClient | null = null;

/** null — сервер ещё не настроен (нет адреса/ключа) */
export function supabase(): SupabaseClient | null {
  if (!syncConfigured()) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: Storage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

export const MEDIA_BUCKET = 'media';
