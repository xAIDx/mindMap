import '../global.css';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Drawer } from 'expo-router/drawer';
import { SQLiteProvider } from 'expo-sqlite';
import { migrate } from '../db/schema';
import { SectionsDrawer } from '../components/SectionsDrawer';
import { PAPER } from '../constants/palette';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider
        databaseName="mindmap.db"
        onInit={migrate}
        options={{ enableChangeListener: true }}>
        <Drawer
          drawerContent={(props) => <SectionsDrawer navigation={props.navigation} />}
          backBehavior="history"
          screenOptions={{
            drawerPosition: 'left',
            drawerType: 'front',
            drawerStyle: { backgroundColor: PAPER.panel, width: 280 },
            headerStyle: { backgroundColor: PAPER.bg },
            headerShadowVisible: false,
            headerTintColor: PAPER.ink,
            sceneStyle: { backgroundColor: PAPER.bg },
          }}>
          <Drawer.Screen name="index" options={{ title: 'Мои полки' }} />
          <Drawer.Screen name="section/[id]" options={{ title: '' }} />
          <Drawer.Screen name="folder/[id]" options={{ title: '' }} />
          <Drawer.Screen name="page/[id]" options={{ title: '' }} />
          <Drawer.Screen name="share" options={{ title: 'Куда сохранить?' }} />
        </Drawer>
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
