import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const REMINDER_CHANNEL_ID = 'vocardo-daily-reminders';
const REMINDER_DATA_KIND = 'vocardo-daily-reminder';
const SCHEDULE_HORIZON_DAYS = 14;
const MS_PER_DAY = 86_400_000;

const REMINDER_SLOTS = [
  { hour: 15, minute: 0 },
  { hour: 20, minute: 0 },
] as const;

const REMINDER_MESSAGES = [
  {
    type: 'new-words',
    title: 'Vocardo',
    body: 'Bugün yeni kelimeler seni bekliyor',
  },
  {
    type: 'review-words',
    title: 'Vocardo',
    body: 'Tekrar etmen gereken kelimeler var',
  },
  {
    type: 'practice',
    title: 'Vocardo',
    body: 'Biraz pratik yapman lazım',
  },
] as const;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
  });
}

let isChannelConfigured = false;
let syncQueue: Promise<unknown> = Promise.resolve();

function getMessageForDate(date: Date) {
  const calendarDayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY
  );
  const index =
    ((calendarDayNumber % REMINDER_MESSAGES.length) + REMINDER_MESSAGES.length) %
    REMINDER_MESSAGES.length;
  return REMINDER_MESSAGES[index];
}

async function ensureAndroidChannelAsync() {
  if (Platform.OS !== 'android' || isChannelConfigured) {
    return;
  }

  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: 'Günlük Çalışma Hatırlatmaları',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 200, 150, 200],
    lightColor: '#2563eb',
  });
  isChannelConfigured = true;
}

async function ensureNotificationPermissionAsync(requestIfNeeded: boolean): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) {
    return true;
  }

  if (!requestIfNeeded) {
    return false;
  }

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

async function cancelDailyRemindersInternal() {
  if (Platform.OS === 'web') {
    return;
  }

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const reminderIds = scheduled
    .filter((item) => item.content.data?.kind === REMINDER_DATA_KIND)
    .map((item) => item.identifier);

  await Promise.all(
    reminderIds.map((identifier) =>
      Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined)
    )
  );
}

type SyncDailyRemindersOptions = {
  enabled: boolean;
  requestPermission?: boolean;
  skipToday?: boolean;
};

type SyncDailyRemindersResult = {
  supported: boolean;
  granted: boolean;
  scheduledCount: number;
};

export function cancelDailyReminderNotifications(): Promise<void> {
  const run = syncQueue.then(async () => {
    try {
      await cancelDailyRemindersInternal();
    } catch {
      // Ignore notification errors on unsupported runtimes
    }
  });
  syncQueue = run.catch(() => undefined);
  return run;
}

async function scheduleRemindersForHorizon(now: Date, skipToday: boolean): Promise<number> {
  const minTriggerMs = now.getTime() + 60_000;
  let scheduledCount = 0;

  for (let dayOffset = 0; dayOffset < SCHEDULE_HORIZON_DAYS; dayOffset += 1) {
    if (skipToday && dayOffset === 0) {
      continue;
    }

    const dayBase = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
    const message = getMessageForDate(dayBase);
    const androidChannelTrigger = Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {};

    for (const slot of REMINDER_SLOTS) {
      const triggerDate = new Date(
        dayBase.getFullYear(),
        dayBase.getMonth(),
        dayBase.getDate(),
        slot.hour,
        slot.minute,
        0,
        0
      );

      if (triggerDate.getTime() <= minTriggerMs) {
        continue;
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: message.title,
          body: message.body,
          sound: true,
          data: {
            kind: REMINDER_DATA_KIND,
            reminderType: message.type,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          ...androidChannelTrigger,
        },
      });
      scheduledCount += 1;
    }
  }

  return scheduledCount;
}

export function syncDailyReminderNotifications({
  enabled,
  requestPermission = false,
  skipToday = false,
}: SyncDailyRemindersOptions): Promise<SyncDailyRemindersResult> {
  const run = syncQueue.then(async (): Promise<SyncDailyRemindersResult> => {
    if (Platform.OS === 'web') {
      return { supported: false, granted: false, scheduledCount: 0 };
    }

    try {
      await ensureAndroidChannelAsync();

      if (!enabled) {
        await cancelDailyRemindersInternal();
        return { supported: true, granted: true, scheduledCount: 0 };
      }

      const granted = await ensureNotificationPermissionAsync(requestPermission);
      if (!granted) {
        return { supported: true, granted: false, scheduledCount: 0 };
      }

      await cancelDailyRemindersInternal();
      const scheduledCount = await scheduleRemindersForHorizon(new Date(), skipToday);

      return { supported: true, granted: true, scheduledCount };
    } catch {
      return { supported: true, granted: false, scheduledCount: 0 };
    }
  });

  syncQueue = run.catch(() => undefined);
  return run;
}
