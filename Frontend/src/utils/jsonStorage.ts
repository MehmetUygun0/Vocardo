import AsyncStorage from '@react-native-async-storage/async-storage';

export async function readJsonStorageItem<T>(key: string, fallbackValue: T): Promise<T> {
  const savedValue = await AsyncStorage.getItem(key);

  if (!savedValue) {
    return fallbackValue;
  }

  try {
    return JSON.parse(savedValue) as T;
  } catch {
    await AsyncStorage.removeItem(key);
    return fallbackValue;
  }
}
