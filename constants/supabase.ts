// Адрес сервера синхронизации (Supabase) и публичный ключ.
// Эти два значения не секретные: ключ «anon» встраивается в приложение,
// а чужие записи защищены правилами доступа на сервере (supabase/schema.sql).
// Секретный ключ service_role сюда НЕ класть никогда.
export const SUPABASE_URL = 'https://kvsxjfhvwezcttcbqlhp.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_rFiUcl1PFyTD4K-X4NIbyw_mm0K0xQJ';

export const syncConfigured = () => !!SUPABASE_URL && !!SUPABASE_ANON_KEY;
