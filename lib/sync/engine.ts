// Синхронизация телефон ↔ ПК.
//
// 1) push — отправить на сервер всё из «исходящих» (sync_outbox): какие строки поменялись.
// 2) pull — забрать с сервера всё, что новее последнего seq, и записать к себе.
// Конфликты решаются просто: кто сохранил последним — тот и прав.
import type { SQLiteDatabase } from 'expo-sqlite';
import { getSetting, setSetting } from '../../db/settings';
import { enqueueEverything } from '../../db/syncTracking';
import { supabase } from '../supabase';
import { toLocal, toRemote } from './media';
import { isRemote, mapBlockMedia } from './mediaRefs';

type Tbl = 'folders' | 'tags' | 'pages' | 'blocks' | 'page_tags';
// родители раньше детей: папка → запись → блок
const ORDER: Tbl[] = ['folders', 'tags', 'pages', 'blocks', 'page_tags'];
const rank = (t: string) => ORDER.indexOf(t as Tbl);

type Remote = { tbl: Tbl; uid: string; data: Record<string, unknown> | null; deleted: boolean; seq?: number };

const SEQ_KEY = 'sync_seq'; // до какого seq мы уже всё забрали
const USER_KEY = 'sync_user'; // чей аккаунт синхронизировался на этом устройстве
const LAST_KEY = 'sync_last'; // когда была последняя удачная синхронизация

// ---------- отправка ----------

// строка из базы → данные для сервера (вместо локальных id — uid родителей, вместо путей к фото — «sb:…»)
async function serialize(db: SQLiteDatabase, userId: string, tbl: Tbl, uid: string) {
  const up = (u: string) => toRemote(db, userId, u);
  if (tbl === 'folders') {
    const r = await db.getFirstAsync<Record<string, any>>(
      `SELECT f.name, f.color, f.icon, f.sort, f.created_at, f.cover, p.uid AS parent
       FROM folders f LEFT JOIN folders p ON p.id = f.parent_id WHERE f.uid = ?`,
      uid
    );
    if (r?.cover) r.cover = await up(r.cover);
    return r;
  }
  if (tbl === 'tags') return db.getFirstAsync<Record<string, any>>('SELECT name FROM tags WHERE uid = ?', uid);
  if (tbl === 'pages') {
    return db.getFirstAsync<Record<string, any>>(
      `SELECT p.title, p.sort, p.created_at, p.updated_at, p.deleted_at, p.pinned, f.uid AS folder
       FROM pages p JOIN folders f ON f.id = p.folder_id WHERE p.uid = ?`,
      uid
    );
  }
  if (tbl === 'blocks') {
    const r = await db.getFirstAsync<Record<string, any>>(
      `SELECT b.type, b.content, b.sort, p.uid AS page
       FROM blocks b JOIN pages p ON p.id = b.page_id WHERE b.uid = ?`,
      uid
    );
    if (r) r.content = await mapBlockMedia(r.type, r.content, up);
    return r;
  }
  // page_tags: uid = «uid записи:uid метки»
  const [page, tag] = uid.split(':');
  const r = await db.getFirstAsync(
    `SELECT 1 FROM page_tags pt JOIN pages p ON p.id = pt.page_id JOIN tags t ON t.id = pt.tag_id
     WHERE p.uid = ? AND t.uid = ?`,
    page,
    tag
  );
  return r ? { page, tag } : null;
}

async function push(db: SQLiteDatabase, userId: string) {
  const sb = supabase()!;
  const top = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(id) AS m FROM sync_outbox');
  const cutoff = top?.m;
  if (!cutoff) return 0;
  const items = await db.getAllAsync<{ tbl: Tbl; uid: string }>(
    'SELECT DISTINCT tbl, uid FROM sync_outbox WHERE id <= ?',
    cutoff
  );
  items.sort((a, b) => rank(a.tbl) - rank(b.tbl));
  for (let i = 0; i < items.length; i += 200) {
    const rows = [];
    for (const it of items.slice(i, i + 200)) {
      const data = await serialize(db, userId, it.tbl, it.uid);
      rows.push({ user_id: userId, tbl: it.tbl, uid: it.uid, data: data ?? null, deleted: !data });
    }
    const { error } = await sb.from('records').upsert(rows, { onConflict: 'user_id,tbl,uid' });
    if (error) throw error;
  }
  // отправленное убираем; то, что поменялось за время отправки (id > cutoff), уйдёт в следующий раз
  await db.runAsync('DELETE FROM sync_outbox WHERE id <= ?', cutoff);
  return items.length;
}

// ---------- приём ----------

const idOf = async (db: SQLiteDatabase, tbl: string, uid: unknown) =>
  uid ? ((await db.getFirstAsync<{ id: number }>(`SELECT id FROM ${tbl} WHERE uid = ?`, uid as string))?.id ?? null) : null;


// «обнови, а если такой строки нет — вставь». Не через «INSERT … DO UPDATE»:
// такая команда ломает триггеры поиска (INSERT OR IGNORE внутри них перестаёт игнорировать)
async function put(db: SQLiteDatabase, tbl: string, uid: string, row: Record<string, unknown>) {
  const cols = Object.keys(row);
  const vals = cols.map((c) => (row[c] === undefined ? null : row[c])) as (string | number | null)[];
  const res = await db.runAsync(`UPDATE ${tbl} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE uid = ?`, ...vals, uid);
  if (res.changes === 0) {
    await db.runAsync(`INSERT INTO ${tbl} (uid, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`, uid, ...vals);
  }
}

/** записать одну строку с сервера к себе. false — родителя ещё нет, попробуем позже */
async function applyOne(db: SQLiteDatabase, r: Remote): Promise<boolean> {
  const d = r.data ?? {};
  if (r.deleted || !r.data) {
    if (r.tbl === 'page_tags') {
      const [p, t] = r.uid.split(':');
      await db.runAsync(
        'DELETE FROM page_tags WHERE page_id = (SELECT id FROM pages WHERE uid = ?) AND tag_id = (SELECT id FROM tags WHERE uid = ?)',
        p,
        t
      );
    } else {
      await db.runAsync(`DELETE FROM ${r.tbl} WHERE uid = ?`, r.uid);
    }
    return true;
  }
  switch (r.tbl) {
    case 'folders': {
      const parent = await idOf(db, 'folders', d.parent);
      if (d.parent && parent == null) return false;
      await put(db, 'folders', r.uid, {
        parent_id: parent,
        name: d.name ?? '',
        color: d.color ?? '#FAC775',
        icon: d.icon ?? null,
        sort: d.sort ?? 0,
        created_at: d.created_at ?? 0,
        cover: d.cover ?? null,
      });
      return true;
    }
    case 'tags': {
      // метка с таким названием уже есть (под другим uid) — просто берём uid с сервера
      await db.runAsync('UPDATE tags SET uid = ? WHERE name = ? AND uid <> ?', r.uid, d.name as string, r.uid);
      await put(db, 'tags', r.uid, { name: d.name ?? '' });
      return true;
    }
    case 'pages': {
      const folder = await idOf(db, 'folders', d.folder);
      if (folder == null) return false;
      await put(db, 'pages', r.uid, {
        folder_id: folder,
        title: d.title ?? '',
        sort: d.sort ?? 0,
        created_at: d.created_at ?? 0,
        updated_at: d.updated_at ?? 0,
        deleted_at: d.deleted_at ?? null,
        pinned: d.pinned ?? 0,
      });
      return true;
    }
    case 'blocks': {
      const page = await idOf(db, 'pages', d.page);
      if (page == null) return false;
      await put(db, 'blocks', r.uid, { page_id: page, type: d.type, content: d.content ?? '{}', sort: d.sort ?? 0 });
      return true;
    }
    case 'page_tags': {
      const page = await idOf(db, 'pages', d.page);
      const tag = await idOf(db, 'tags', d.tag);
      if (page == null || tag == null) return false;
      const has = await db.getFirstAsync('SELECT 1 FROM page_tags WHERE page_id = ? AND tag_id = ?', page, tag);
      if (!has) await db.runAsync('INSERT INTO page_tags (page_id, tag_id) VALUES (?, ?)', page, tag);
      return true;
    }
  }
}

// фото с сервера («sb:…») → локальные файлы, ещё до записи в базу (скачивание долгое, его нельзя внутри транзакции)
async function localizeMedia(db: SQLiteDatabase, r: Remote) {
  if (!r.data) return;
  const down = (u: string) => toLocal(db, u);
  if (r.tbl === 'blocks') r.data.content = await mapBlockMedia(String(r.data.type), String(r.data.content), down);
  if (r.tbl === 'folders' && isRemote(r.data.cover as string)) r.data.cover = await down(r.data.cover as string);
}

async function applyBatch(db: SQLiteDatabase, rows: Remote[]) {
  rows.sort((a, b) => rank(a.tbl) - rank(b.tbl));
  // (на ПК «эксклюзивных» транзакций нет — обычная; пакет маленький и применяется быстро)
  const tx = db;
  await db.withTransactionAsync(async () => {
    // пока пишем чужие изменения, триггеры не кладут их обратно в «исходящие»
    await tx.runAsync('UPDATE sync_flag SET applying = 1');
    try {
      for (const r of rows) {
        if (await applyOne(tx, r)) await tx.runAsync('DELETE FROM sync_pending WHERE tbl = ? AND uid = ?', r.tbl, r.uid);
        else
          await tx.runAsync(
            'INSERT OR REPLACE INTO sync_pending (tbl, uid, data) VALUES (?, ?, ?)',
            r.tbl,
            r.uid,
            JSON.stringify(r)
          );
      }
      // отложенные строки: вдруг их родитель уже пришёл
      for (let round = 0; round < 5; round++) {
        const waiting = await tx.getAllAsync<{ data: string }>('SELECT data FROM sync_pending');
        if (!waiting.length) break;
        const list = waiting.map((w) => JSON.parse(w.data) as Remote).sort((a, b) => rank(a.tbl) - rank(b.tbl));
        let progress = false;
        for (const r of list) {
          if (await applyOne(tx, r)) {
            await tx.runAsync('DELETE FROM sync_pending WHERE tbl = ? AND uid = ?', r.tbl, r.uid);
            progress = true;
          }
        }
        if (!progress) break;
      }
    } finally {
      await tx.runAsync('UPDATE sync_flag SET applying = 0');
    }
  });
}

async function pull(db: SQLiteDatabase) {
  const sb = supabase()!;
  let seq = Number((await getSetting(db, SEQ_KEY)) ?? 0);
  let total = 0;
  for (;;) {
    const { data, error } = await sb
      .from('records')
      .select('tbl, uid, data, deleted, seq')
      .gt('seq', seq)
      .order('seq')
      .limit(300);
    if (error) throw error;
    if (!data?.length) break;
    const rows = data as Remote[];
    for (const r of rows) await localizeMedia(db, r);
    await applyBatch(db, rows);
    seq = Math.max(...rows.map((r) => r.seq ?? 0));
    await setSetting(db, SEQ_KEY, String(seq));
    total += rows.length;
    if (rows.length < 300) break;
  }
  return total;
}

// ---------- снаружи ----------

export type SyncResult = { sent: number; received: number };

let running: Promise<SyncResult | null> | null = null;

/** синхронизировать сейчас. Если уже идёт — дождаться той же. null — не вошли в аккаунт */
export function syncNow(db: SQLiteDatabase): Promise<SyncResult | null> {
  if (!running) {
    running = (async () => {
      const sb = supabase();
      if (!sb) return null;
      const { data } = await sb.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return null;
      // первый вход на этом устройстве (или другой аккаунт) — отправляем всё, что есть, и забираем всё с сервера
      if ((await getSetting(db, USER_KEY)) !== userId) {
        await db.runAsync('DELETE FROM sync_outbox');
        await enqueueEverything(db);
        await setSetting(db, SEQ_KEY, '0');
        await setSetting(db, USER_KEY, userId);
      }
      const sent = await push(db, userId);
      const received = await pull(db);
      await setSetting(db, LAST_KEY, String(Date.now()));
      return { sent, received };
    })().finally(() => {
      running = null;
    });
  }
  return running;
}
