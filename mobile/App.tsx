import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Geist_300Light } from '@expo-google-fonts/geist/300Light';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { useFonts } from 'expo-font';
import { useKeepAwake } from 'expo-keep-awake';
import { NavigationBar } from 'expo-navigation-bar';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PanelScreen } from './src/screens/PanelScreen';
import { colors, FontFamiliesContext, geistFonts, systemFonts } from './src/theme';

export default function App() {
  // La pantalla del móvil no se apaga mientras el panel esté abierto.
  useKeepAwake();

  const [fontsLoaded, fontError] = useFonts({
    Geist_300Light,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
  });

  useEffect(() => {
    // En web no existe el bloqueo de orientación nativo.
    if (Platform.OS === 'web') {
      return;
    }
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch((error) => {
      console.warn('No se pudo bloquear la orientación horizontal:', error);
    });
  }, []);

  const fontsReady = fontsLoaded || fontError !== null;

  return (
    <SafeAreaProvider style={styles.provider}>
      <StatusBar hidden />
      <NavigationBar hidden />
      {fontsReady ? (
        <FontFamiliesContext.Provider value={fontError ? systemFonts : geistFonts}>
          <PanelScreen />
        </FontFamiliesContext.Provider>
      ) : (
        <View style={styles.loading} />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  provider: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loading: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
