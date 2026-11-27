// ПК-версия: автокопий в файл нет — записи и так хранятся на сервере синхронизации
import type { SQLiteDatabase } from 'expo-sqlite';

export type AutoBackupFile = { uri: string; name: string; size: number; time: number };
export const listAutoBackups = (): AutoBackupFile[] => [];
export const isAutoBackupEnabled = async (_db: SQLiteDatabase) => false;
export const runAutoBackup = async (_db: SQLiteDatabase) => {};
export const autoBackupIfDue = async (_db: SQLiteDatabase) => {};
