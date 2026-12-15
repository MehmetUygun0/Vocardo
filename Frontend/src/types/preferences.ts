export type AppFontScale = 'small' | 'normal' | 'large';

export type AppPreferences = {
  isDarkMode: boolean;
  fontScale: AppFontScale;
  dailyRemindersEnabled: boolean;
};

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  isDarkMode: false,
  fontScale: 'normal',
  dailyRemindersEnabled: true,
};

export const FONT_SCALE_MULTIPLIERS: Record<AppFontScale, number> = {
  small: 0.92,
  normal: 1,
  large: 1.12,
};
