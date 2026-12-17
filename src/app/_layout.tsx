import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DedicationSplash } from '../components/Dedication';
import { useSettings } from '../store/settings';

export default function RootLayout() {
  const night = useSettings((s) => s.night);
  return (
    <SafeAreaProvider>
      <StatusBar style={night ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="download" />
        <Stack.Screen name="reader" />
        <Stack.Screen name="contents" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
      </Stack>
      <DedicationSplash />
    </SafeAreaProvider>
  );
}
