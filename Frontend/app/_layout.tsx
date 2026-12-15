import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, ToastAndroid } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { LaunchSplashScreen } from '@/src/components/LaunchSplashScreen';
import { useAndroidBackHandler } from '@/src/utils/useAndroidBackHandler';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const EXIT_BACK_PRESS_INTERVAL_MS = 2000;

export default function RootLayout() {
  const [isLaunchSplashVisible, setIsLaunchSplashVisible] = useState(true);
  const lastBackPressTimeRef = useRef(0);

  const handleLaunchSplashComplete = useCallback(() => {
    setIsLaunchSplashVisible(false);
  }, []);

  const handleExitBackPress = useCallback(() => {
    if (isLaunchSplashVisible) {
      return true;
    }

    const now = Date.now();

    if (now - lastBackPressTimeRef.current <= EXIT_BACK_PRESS_INTERVAL_MS) {
      BackHandler.exitApp();
      return true;
    }

    lastBackPressTimeRef.current = now;
    ToastAndroid.show('Çıkmak için geri tuşuna 2 kere basın.', ToastAndroid.SHORT);
    return true;
  }, [isLaunchSplashVisible]);

  useAndroidBackHandler(handleExitBackPress);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Slot />
      {isLaunchSplashVisible ? (
        <LaunchSplashScreen onComplete={handleLaunchSplashComplete} />
      ) : null}
      <StatusBar style={isLaunchSplashVisible ? 'dark' : 'auto'} />
    </SafeAreaProvider>
  );
}
