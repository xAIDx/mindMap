/**
 * @jest-environment node
 */
// Синхронизация «по-настоящему»: два устройства с настоящей SQLite (встроенной в Node)
// и поддельный сервер в памяти. Проверяем, что записи доезжают, правки и удаления тоже,
// метки не двоятся и ничего не отправляется обратно эхом.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';

// ---- поддельный сервер Supabase ----
type Rec = { tbl: string; uid: string; data: unknown; deleted: boolean; seq: number };
const mockServer = { rows: new Map<string, Rec>(), seq: 0, reversed: false };

function mockQuery() {
  let gt = 0;
  let limit = 1000;
  const q = {
    select: () => q,
    gt: (_c: string, v: number) => ((gt = v), q),
    order: () => q,
    limit: (n: number) => ((limit = n), q),
    then: (ok: (r: unknown) => void) => {
      let list = [...mockServer.rows.values()].filter((r) => r.seq > gt).sort((a, b) => a.seq - b.seq);
      // проверка «ребёнок пришёл раньше родителя»
      if (mockServer.reversed) list = list.reverse().map((r, i) => ({ ...r, seq: gt + i + 1 }));
      ok({ data: list.slice(0, limit), error: null });
    },
    upsert: async (rows: Omit<Rec, 'seq'>[]) => {
      for (const r of rows) mockServer.rows.set(`${r.tbl}|${r.uid}`, { ...r, seq: ++mockServer.seq });
      return { error: null };
    },
  };
  return q;
}

jest.mock('../lib/supabase', () => ({
  supabase: () => ({
    from: () => mockQuery(),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }) },
  }),
}));
jest.mock('../lib/sync/media', () => ({ toRemote: async (_d: unknown, _u: string, x: string) => x, toLocal: async (_d: unknown, x: string) => x }));
jest.mock('../lib/media', () => ({ removeMedia: () => {}, removeMediaOfBlocks: () => {}, duplicateMedia: (x: string) => x }));

// eslint-disable-next-line import/first
import { migrate } from '../db/schema';
// eslint-disable-next-line import/first
import { syncNow } from '../lib/sync/engine';
// eslint-disable-next-line import/first
import { createFolder, deleteFolder } from '../db/folders';
// eslint-disable-next-line import/first
import { createPage, trashPage, updatePageTitle } from '../db/pages';
// eslint-disable-next-line import/first
import { addBlock, getBlocks, updateBlock } from '../db/blocks';
// eslint-disable-next-line import/first
import { addTagToPage, getPageTags } from '../db/tags';

// ---- настоящая SQLite из Node, обёрнутая под API expo-sqlite ----
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite');

function device(): SQLiteDatabase {
  const d = new DatabaseSync(':memory:');
  const args = (p: unknown[]) => (p.length === 1 && Array.isArray(p[0]) ? p[0] : p).map((v) => (v === undefined ? null : v));
  const db = {
    execAsync: async (sql: string) => d.exec(sql),
    runAsync: async (sql: string, ...p: unknown[]) => {
      const r = d.prepare(sql).run(...args(p));
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: r.changes };
    },
    getAllAsync: async (sql: string, ...p: unknown[]) => d.prepare(sql).all(...args(p)).map((r: object) => ({ ...r })),
    getFirstAsync: async (sql: string, ...p: unknown[]) => {
      const r = d.prepare(sql).get(...args(p));
      return r ? { ...r } : null;
    },
    withTransactionAsync: async (fn: () => Promise<void>) => {
      d.exec('BEGIN');
      try {
        await fn();
        d.exec('COMMIT');
      } catch (e) {
        d.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}

async function fresh() {
  const db = device();
  await migrate(db);
  return db;
}

// следующий syncNow на этом «устройстве» думает, что вошёл тот же пользователь
const count = async (db: SQLiteDatabase, sql: string, ...p: unknown[]) =>
  ((await db.getFirstAsync<{ n: number }>(sql, ...(p as string[]))) as { n: number }).n;

describe('синхронизация', () => {
  beforeEach(() => {
    mockServer.rows.clear();
    mockServer.seq = 0;
    mockServer.reversed = false;
  });

  it('запись с телефона появляется на ПК со всеми блоками и метками', async () => {
    const phone = await fresh();
    const section = await createFolder(phone, 'Учёба');
    const folder = await createFolder(phone, 'JS', section);
    const page = await createPage(phone, folder, 'Конспект');
    await addBlock(phone, page, 'text', { text: '1. let и const' });
    await addBlock(phone, page, 'checklist', { items: [{ text: 'замыкания', done: false }] });
    await addTagToPage(phone, page, 'js');

    expect(await syncNow(phone)).toEqual({ sent: 7, received: 7 });

    const pc = await fresh();
    const res = await syncNow(pc);
    expect(res?.received).toBe(7);
    const p = await pc.getFirstAsync<{ id: number; title: string; folder: string; section: string }>(
      `SELECT p.id, p.title, f.name AS folder, s.name AS section FROM pages p
       JOIN folders f ON f.id = p.folder_id JOIN folders s ON s.id = f.parent_id`
    );
    expect(p).toMatchObject({ title: 'Конспект', folder: 'JS', section: 'Учёба' });
    const blocks = await getBlocks(pc, p!.id);
    expect(blocks.map((b) => b.type)).toEqual(['text', 'checklist']);
    expect(JSON.parse(blocks[0].content).text).toBe('1. let и const');
    expect((await getPageTags(pc, p!.id)).map((t) => t.name)).toEqual(['js']);
    // принятое не уходит обратно эхом
    expect(await count(pc, 'SELECT COUNT(*) AS n FROM sync_outbox')).toBe(0);
  });

  it('правки и удаления доезжают в обе стороны', async () => {
    const phone = await fresh();
    const f = await createFolder(phone, 'Раздел');
    const page = await createPage(phone, f, 'Было');
    const block = await addBlock(phone, page, 'text', { text: 'старый текст' });
    await syncNow(phone);
    const pc = await fresh();
    await syncNow(pc);

    // на ПК меняем текст и название
    const pcPage = (await pc.getFirstAsync<{ id: number }>('SELECT id FROM pages'))!.id;
    const pcBlock = (await getBlocks(pc, pcPage))[0];
    await updateBlock(pc, pcBlock.id, { text: 'новый текст с ПК' });
    await updatePageTitle(pc, pcPage, 'Стало');
    await syncNow(pc);
    await syncNow(phone);
    expect(JSON.parse((await getBlocks(phone, page)).find((b) => b.id === block)!.content).text).toBe('новый текст с ПК');
    expect((await phone.getFirstAsync<{ title: string }>('SELECT title FROM pages'))!.title).toBe('Стало');

    // на телефоне — в корзину, потом удаляем папку целиком
    await trashPage(phone, page);
    await syncNow(phone);
    await syncNow(pc);
    expect(await count(pc, 'SELECT COUNT(*) AS n FROM pages WHERE deleted_at IS NOT NULL')).toBe(1);
    await deleteFolder(phone, f);
    await syncNow(phone);
    await syncNow(pc);
    expect(await count(pc, 'SELECT COUNT(*) AS n FROM folders')).toBe(0);
    expect(await count(pc, 'SELECT COUNT(*) AS n FROM blocks')).toBe(0);
  });

  it('метка с одним названием на двух устройствах — одна метка', async () => {
    const phone = await fresh();
    const pc = await fresh();
    for (const db of [phone, pc]) {
      const f = await createFolder(db, 'Р');
      const p = await createPage(db, f, 'з');
      await addTagToPage(db, p, 'js');
    }
    await syncNow(phone);
    await syncNow(pc);
    await syncNow(phone);
    for (const db of [phone, pc]) {
      expect(await count(db, 'SELECT COUNT(*) AS n FROM tags')).toBe(1);
      expect(await count(db, 'SELECT COUNT(*) AS n FROM pages')).toBe(2);
      expect(await count(db, 'SELECT COUNT(*) AS n FROM page_tags')).toBe(2);
    }
  });

  it('блок пришёл раньше своей записи — подождёт и всё равно встанет', async () => {
    const phone = await fresh();
    const f = await createFolder(phone, 'Р');
    const p = await createPage(phone, f, 'з');
    await addBlock(phone, p, 'text', { text: 'привет' });
    await syncNow(phone);
    mockServer.reversed = true; // сервер отдаёт в обратном порядке: блок, запись, папка
    const pc = await fresh();
    await syncNow(pc);
    expect(await count(pc, 'SELECT COUNT(*) AS n FROM blocks')).toBe(1);
    expect(await count(pc, 'SELECT COUNT(*) AS n FROM sync_pending')).toBe(0);
  });
});
