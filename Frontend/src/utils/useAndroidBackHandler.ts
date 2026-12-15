import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';

export function useAndroidBackHandler(onBackPress: () => boolean, enabled = true) {
  useEffect(() => {
    if (Platform.OS !== 'android' || !enabled) {
      return undefined;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [enabled, onBackPress]);
}
