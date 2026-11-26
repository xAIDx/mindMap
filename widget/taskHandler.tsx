import * as SQLite from 'expo-sqlite';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { RecentWidget, type WidgetPage } from './RecentWidget';

// Последние записи прямо из базы приложения (виджет работает, даже когда приложение закрыто)
export async function loadWidgetPages(limit = 4): Promise<WidgetPage[]> {
  try {
    const db = await SQLite.openDatabaseAsync('mindmap.db');
    return await db.getAllAsync<WidgetPage>(
      `SELECT p.id, p.title, f.name AS folder, f.color AS color
       FROM pages p JOIN folders f ON f.id = p.folder_id
       WHERE p.deleted_at IS NULL AND (p.title <> '' OR EXISTS (SELECT 1 FROM blocks b WHERE b.page_id = p.id))
       ORDER BY p.pinned DESC, p.updated_at DESC
       LIMIT ?`,
      limit
    );
  } catch {
    return [];
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<RecentWidget pages={await loadWidgetPages()} />);
      break;
    default:
      break;
  }
}
