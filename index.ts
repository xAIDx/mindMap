// Точка входа: сначала регистрируем обработчик виджета, потом запускаем само приложение
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './widget/taskHandler';

registerWidgetTaskHandler(widgetTaskHandler);

// eslint-disable-next-line import/first
import 'expo-router/entry';
