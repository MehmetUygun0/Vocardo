import AsyncStorage from '@react-native-async-storage/async-storage';

import { StoredWordChainStory } from '@/src/types/auth';
import { getUserStorageKey } from '@/src/utils/formatters';
import { readJsonStorageItem } from '@/src/utils/jsonStorage';

type WordChainUsageInfo = {
  date: string;
  count: number;
};

export const WORD_CHAIN_DAILY_LIMIT = 3;

const WORD_CHAIN_USAGE_STORAGE_KEY_PREFIX = 'word_chain_daily_limit_v2';
const WORD_CHAIN_HISTORY_STORAGE_KEY_PREFIX = 'word_chain_history_v2';

export function getWordChainUsageStorageKey(userName: string) {
  return getUserStorageKey(WORD_CHAIN_USAGE_STORAGE_KEY_PREFIX, userName);
}

export function getWordChainHistoryStorageKey(userName: string) {
  return getUserStorageKey(WORD_CHAIN_HISTORY_STORAGE_KEY_PREFIX, userName);
}

function getTodayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function readWordChainUsageInfo(userName: string): Promise<WordChainUsageInfo> {
  const todayKey = getTodayKey();
  const parsedValue = await readJsonStorageItem<WordChainUsageInfo | null>(
    getWordChainUsageStorageKey(userName),
    null
  );

  if (!parsedValue || parsedValue.date !== todayKey) {
    return {
      date: todayKey,
      count: 0,
    };
  }

  return parsedValue;
}

export async function writeWordChainUsageInfo(userName: string, usageInfo: WordChainUsageInfo) {
  await AsyncStorage.setItem(getWordChainUsageStorageKey(userName), JSON.stringify(usageInfo));
}

export async function readWordChainHistory(userName: string) {
  const items = await readJsonStorageItem<StoredWordChainStory[]>(
    getWordChainHistoryStorageKey(userName),
    []
  );

  if (!Array.isArray(items)) {
    return [];
  }

  return items.filter(
    (item): item is StoredWordChainStory =>
      Boolean(item) && typeof item.story === 'string' && item.story.trim().length > 0
  );
}

export async function writeWordChainHistory(userName: string, history: StoredWordChainStory[]) {
  await AsyncStorage.setItem(getWordChainHistoryStorageKey(userName), JSON.stringify(history));
}
