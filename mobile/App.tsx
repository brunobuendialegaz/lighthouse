import { useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PanelScreen } from './src/screens/PanelScreen';
import { colors } from './src/theme';

export default function App() {
  // La pantalla del móvil no se apaga mientras el panel esté abierto.
  useKeepAwake();

  useEffect(() => {
    // En web no existe el bloqueo de orientación nativo.
    if (Platform.OS === 'web') {
      return;
    }
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch((error) => {
      console.warn('No se pudo bloquear la orientación horizontal:', error);
    });
  }, []);

  return (
    <SafeAreaProvider style={styles.provider}>
      <StatusBar hidden />
      <PanelScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  provider: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
