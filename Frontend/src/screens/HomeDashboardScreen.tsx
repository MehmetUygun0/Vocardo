import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PremiumNoticeModal } from '@/src/components/PremiumNoticeModal';
import { SlidingTabIndicator } from '@/src/components/SlidingTabIndicator';
import { SlideInView, SlideOverlay } from '@/src/components/SlideOverlay';
import { SpotlightCoachOverlay, SpotlightRect } from '@/src/components/SpotlightCoachOverlay';
import {
  getGuidedTutorialPendingKey,
  GUIDED_TOUR_STEPS,
  TUTORIAL_SAMPLE_WORDS,
  TutorialTargetId,
} from '@/src/data/tutorialData';

import {
  deleteAccount,
  getDashboardSummary,
  getDailyWords,
  getProfile,
  getWordChain,
  updateDailyWords,
  updateLevel,
  updateTheme,
} from '@/src/api/auth';
import { DashboardHomeScreen } from '@/src/screens/DashboardHomeScreen';
import { DailyWordStudyScreen } from '@/src/screens/DailyWordStudyScreen';
import { LibraryScreen } from '@/src/screens/LibraryScreen';
import { LearningHowItWorksScreen } from '@/src/screens/LearningHowItWorksScreen';
import { PracticeScreen } from '@/src/screens/PracticeScreen';
import { SettingsScreen } from '@/src/screens/SettingsScreen';
import { WordChainScreen } from '@/src/screens/WordChainScreen';
import { WordleGameScreen } from '@/src/screens/WordleGameScreen';
import {
  DailyWordCard,
  DashboardSummaryResponse,
  ProfileResponse,
  StoredWordChainStory,
  WordTestResultItem,
} from '@/src/types/auth';
import {
  AppFontScale,
  AppPreferences,
  DEFAULT_APP_PREFERENCES,
} from '@/src/types/preferences';
import { getAppTheme } from '@/src/theme';
import { getErrorMessage, getUserStorageKey } from '@/src/utils/formatters';
import { readJsonStorageItem } from '@/src/utils/jsonStorage';
import {
  cancelDailyReminderNotifications,
  syncDailyReminderNotifications,
} from '@/src/utils/notifications';
import { createShadowStyle } from '@/src/utils/platformStyles';
import { useAndroidBackHandler } from '@/src/utils/useAndroidBackHandler';
import {
  getWordChainHistoryStorageKey,
  getWordChainUsageStorageKey,
  readWordChainHistory,
  readWordChainUsageInfo,
  WORD_CHAIN_DAILY_LIMIT,
  writeWordChainHistory,
  writeWordChainUsageInfo,
} from '@/src/utils/wordChainStorage';

type HomeDashboardScreenProps = {
  accessToken: string;
  userName: string;
  onLogout: () => void;
};

const bottomTabs = [
  { key: 'home', label: 'ANASAYFA', icon: 'home-outline', activeIcon: 'home' },
  {
    key: 'practice',
    label: 'PRATİK',
    icon: 'chatbubble-ellipses-outline',
    activeIcon: 'chatbubble-ellipses',
  },
  { key: 'library', label: 'KÜTÜPHANE', icon: 'library-outline', activeIcon: 'library' },
  { key: 'settings', label: 'AYARLAR', icon: 'settings-outline', activeIcon: 'settings' },
] as const;

type HomeTab = (typeof bottomTabs)[number]['key'];

const emptyProfile = (userName: string): ProfileResponse => ({
  userName,
  createdAt: new Date().toISOString(),
  level: 'A1',
  totalLearnedWords: 0,
  dailyNewWords: 10,
  hasCompletedDailyStudyToday: false,
  isDarkMode: false,
  levelBasedLearnedWords: [],
});

type WordChainBanner = {
  kind: 'info' | 'success' | 'error';
  message: string;
  storyId?: string;
};

const APP_PREFERENCES_STORAGE_KEY_PREFIX = 'app_preferences_v1';

function getAppPreferencesStorageKey(userName: string) {
  return getUserStorageKey(APP_PREFERENCES_STORAGE_KEY_PREFIX, userName);
}

function sanitizeAppPreferences(value: Partial<AppPreferences> | null): AppPreferences {
  const fontScale: AppFontScale =
    value?.fontScale === 'small' || value?.fontScale === 'normal' || value?.fontScale === 'large'
      ? value.fontScale
      : DEFAULT_APP_PREFERENCES.fontScale;

  return {
    isDarkMode: value?.isDarkMode === true,
    fontScale,
    dailyRemindersEnabled:
      typeof value?.dailyRemindersEnabled === 'boolean'
        ? value.dailyRemindersEnabled
        : DEFAULT_APP_PREFERENCES.dailyRemindersEnabled,
  };
}

export function HomeDashboardScreen({ accessToken, userName, onLogout }: Readonly<HomeDashboardScreenProps>) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<HomeTab>('home');
  const [pillBarWidth, setPillBarWidth] = useState(0);
  const activeTabIndex = Math.max(
    0,
    bottomTabs.findIndex((tab) => tab.key === activeTab)
  );

  const handlePillBarLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    setPillBarWidth((current) => (Math.abs(current - nextWidth) > 0.5 ? nextWidth : current));
  }, []);
  const [appPreferences, setAppPreferences] = useState<AppPreferences>(DEFAULT_APP_PREFERENCES);
  const [appPreferencesLoaded, setAppPreferencesLoaded] = useState(false);
  const [profile, setProfile] = useState<ProfileResponse>(emptyProfile(userName));
  const [profileError, setProfileError] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [isStudyOpen, setIsStudyOpen] = useState(false);
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);
  const [isWordChainOpen, setIsWordChainOpen] = useState(false);
  const [isWordleOpen, setIsWordleOpen] = useState(false);
  const [dailyWords, setDailyWords] = useState<DailyWordCard[]>([]);
  const [studySessionId, setStudySessionId] = useState(0);
  const [studyDueReviewCount, setStudyDueReviewCount] = useState(0);
  const [isStudySessionCompleted, setIsStudySessionCompleted] = useState(false);
  const [savedStudyIndex, setSavedStudyIndex] = useState(0);
  const [savedStudyResults, setSavedStudyResults] = useState<WordTestResultItem[]>([]);
  const [dailyWordsLoading, setDailyWordsLoading] = useState(false);
  const [dailyWordsError, setDailyWordsError] = useState('');
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummaryResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [isWordChainGenerating, setIsWordChainGenerating] = useState(false);
  const [wordChainBanner, setWordChainBanner] = useState<WordChainBanner | null>(null);
  const [wordChainError, setWordChainError] = useState('');
  const [isStudyChoiceModalVisible, setIsStudyChoiceModalVisible] = useState(false);
  const [isStudyLimitModalVisible, setIsStudyLimitModalVisible] = useState(false);
  const [isDailyWordPremiumModalVisible, setIsDailyWordPremiumModalVisible] = useState(false);
  const [libraryFocusedStoryId, setLibraryFocusedStoryId] = useState<string | null>(null);
  const [libraryHistoryRefreshToken, setLibraryHistoryRefreshToken] = useState(0);
  const [highlightReadingPracticeToken, setHighlightReadingPracticeToken] = useState(0);
  const [tutorialStepIndex, setTutorialStepIndex] = useState<number | null>(null);
  const [tutorialTargetRect, setTutorialTargetRect] = useState<SpotlightRect | null>(null);
  const [isCardTutorialOpen, setIsCardTutorialOpen] = useState(false);
  const [cardTutorialSessionId, setCardTutorialSessionId] = useState(0);
  const tabTargetRefs = useRef<Partial<Record<HomeTab, ComponentRef<typeof View> | null>>>({});
  const wordChainBannerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isWordChainOpenRef = useRef(false);
  const guidedTutorialPendingKey = useMemo(
    () => getGuidedTutorialPendingKey(userName),
    [userName]
  );
  const activeTutorialStep =
    tutorialStepIndex !== null ? GUIDED_TOUR_STEPS[tutorialStepIndex] ?? null : null;
  const appPreferencesStorageKey = useMemo(() => getAppPreferencesStorageKey(userName), [userName]);
  const isDarkMode = profile.isDarkMode === true;
  const fontScale = appPreferences.fontScale;
  const theme = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);
  const hasPendingStudy =
    !isStudySessionCompleted && dailyWords.length > 0 && savedStudyResults.length < dailyWords.length;

  const showWordChainBanner = (banner: WordChainBanner) => {
    if (wordChainBannerTimeoutRef.current) {
      clearTimeout(wordChainBannerTimeoutRef.current);
    }

    setWordChainBanner(banner);
    wordChainBannerTimeoutRef.current = setTimeout(() => {
      setWordChainBanner(null);
      wordChainBannerTimeoutRef.current = null;
    }, 3000);
  };

  const updateAppPreferences = useCallback(
    (patch: Partial<AppPreferences>) => {
      setAppPreferences((current) => {
        const nextPreferences = sanitizeAppPreferences({
          ...current,
          ...patch,
        });

        void AsyncStorage.setItem(appPreferencesStorageKey, JSON.stringify(nextPreferences));

        return nextPreferences;
      });
    },
    [appPreferencesStorageKey]
  );

  useEffect(() => {
    let isActive = true;

    const loadAppPreferences = async () => {
      const parsedValue = await readJsonStorageItem<Partial<AppPreferences> | null>(
        appPreferencesStorageKey,
        null
      );

      if (isActive) {
        setAppPreferences(sanitizeAppPreferences(parsedValue));
        setAppPreferencesLoaded(true);
      }
    };

    void loadAppPreferences();

    return () => {
      isActive = false;
    };
  }, [appPreferencesStorageKey]);

  const loadDashboard = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    try {
      setDashboardLoading(true);
      setDashboardError('');
      const response = await getDashboardSummary(accessToken);
      setDashboardSummary(response);
    } catch (error) {
      setDashboardError(getErrorMessage(error, 'Anasayfa verileri alınamadı.'));
    } finally {
      setDashboardLoading(false);
    }
  }, [accessToken]);

  const loadProfile = useCallback(async () => {
    if (!accessToken) {
      return null;
    }

    try {
      setProfileLoading(true);
      setProfileError('');
      const response = await getProfile(accessToken);
      setProfile(response);
      return response;
    } catch (error) {
      setProfileError(getErrorMessage(error, 'Profil yüklenemedi.'));
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) {
      return undefined;
    }

    let isActive = true;

    const loadInitialData = async () => {
      const [profileResult, dashboardResult] = await Promise.allSettled([
        getProfile(accessToken),
        getDashboardSummary(accessToken),
      ]);

      if (!isActive) {
        return;
      }

      if (profileResult.status === 'fulfilled') {
        setProfile(profileResult.value);
        setProfileError('');
      } else {
        setProfileError(
          profileResult.reason instanceof Error
            ? profileResult.reason.message
            : 'Profil yüklenemedi.'
        );
      }

      if (dashboardResult.status === 'fulfilled') {
        setDashboardSummary(dashboardResult.value);
        setDashboardError('');
      } else {
        setDashboardError(
          dashboardResult.reason instanceof Error
            ? dashboardResult.reason.message
            : 'Anasayfa verileri alınamadı.'
        );
      }
    };

    void loadInitialData();

    return () => {
      isActive = false;
    };
  }, [accessToken]);

  useEffect(() => () => {
    if (wordChainBannerTimeoutRef.current) {
      clearTimeout(wordChainBannerTimeoutRef.current);
    }
  }, []);

  useEffect(() => {
    isWordChainOpenRef.current = isWordChainOpen;
  }, [isWordChainOpen]);

  const handleDailyWordsChange = async (nextValue: number) => {
    try {
      setProfileLoading(true);
      setProfileError('');
      const response = await updateDailyWords(accessToken, nextValue);
      setProfile((current) => ({
        ...current,
        dailyNewWords: response.dailyNewWords,
      }));
      void loadDashboard();
    } catch (error) {
      setProfileError(getErrorMessage(error, 'Günlük kelime sayısı güncellenemedi.'));
    } finally {
      setProfileLoading(false);
    }
  };

  const handleLevelChange = async (nextLevel: string) => {
    if (nextLevel === profile.level) {
      return;
    }

    try {
      setProfileLoading(true);
      setProfileError('');
      await updateLevel(accessToken, { level: nextLevel });
      setDailyWords([]);
      setSavedStudyIndex(0);
      setSavedStudyResults([]);
      setIsStudySessionCompleted(false);
      setProfile((current) => ({
        ...current,
        level: nextLevel,
      }));
      void loadProfile();
      void loadDashboard();
    } catch (error) {
      setProfileError(getErrorMessage(error, 'Seviye güncellenemedi.'));
    } finally {
      setProfileLoading(false);
    }
  };

  const handleThemeChange = async (nextIsDarkMode: boolean) => {
    const previousIsDarkMode = profile.isDarkMode === true;
    setProfile((current) => ({
      ...current,
      isDarkMode: nextIsDarkMode,
    }));

    try {
      setProfileError('');
      const response = await updateTheme(accessToken, nextIsDarkMode);
      setProfile((current) => ({
        ...current,
        isDarkMode: response.isDarkMode === true,
      }));
    } catch (error) {
      setProfile((current) => ({
        ...current,
        isDarkMode: previousIsDarkMode,
      }));
      setProfileError(getErrorMessage(error, 'Tema ayarı güncellenemedi.'));
    }
  };

  useEffect(() => {
    if (!appPreferencesLoaded) {
      return;
    }

    void syncDailyReminderNotifications({
      enabled: appPreferences.dailyRemindersEnabled,
      requestPermission: appPreferences.dailyRemindersEnabled,
      skipToday: isStudySessionCompleted,
    });
  }, [appPreferences.dailyRemindersEnabled, appPreferencesLoaded, isStudySessionCompleted]);

  const handleToggleDailyReminders = useCallback(
    async (nextEnabled: boolean) => {
      setProfileError('');

      if (!nextEnabled) {
        updateAppPreferences({ dailyRemindersEnabled: false });
        await cancelDailyReminderNotifications();
        return;
      }

      const result = await syncDailyReminderNotifications({
        enabled: true,
        requestPermission: true,
        skipToday: isStudySessionCompleted,
      });

      if (result.supported && !result.granted) {
        updateAppPreferences({ dailyRemindersEnabled: false });
        setProfileError('Bildirim izni verilmedi. Cihaz ayarlarından bildirimlere izin verebilirsin.');
        return;
      }

      updateAppPreferences({ dailyRemindersEnabled: true });
    },
    [isStudySessionCompleted, updateAppPreferences]
  );

  const handleLogout = useCallback(() => {
    void cancelDailyReminderNotifications();
    onLogout();
  }, [onLogout]);

  const handleDeleteAccount = useCallback(async () => {
    await deleteAccount(accessToken);
    await cancelDailyReminderNotifications();
    await AsyncStorage.multiRemove([
      appPreferencesStorageKey,
      guidedTutorialPendingKey,
      getWordChainUsageStorageKey(userName),
      getWordChainHistoryStorageKey(userName),
    ]);
    onLogout();
  }, [accessToken, appPreferencesStorageKey, guidedTutorialPendingKey, onLogout, userName]);

  const markGuidedTutorialDone = useCallback(() => {
    void AsyncStorage.removeItem(guidedTutorialPendingKey);
  }, [guidedTutorialPendingKey]);

  const startGuidedTutorial = useCallback(() => {
    setIsStudyOpen(false);
    setIsHowItWorksOpen(false);
    setIsWordChainOpen(false);
    setIsWordleOpen(false);
    setIsCardTutorialOpen(false);
    setTutorialTargetRect(null);
    setActiveTab('home');
    setTutorialStepIndex(0);
  }, []);

  const handleSkipGuidedTutorial = useCallback(() => {
    markGuidedTutorialDone();
    setTutorialStepIndex(null);
    setTutorialTargetRect(null);
    setIsCardTutorialOpen(false);
  }, [markGuidedTutorialDone]);

  const handleLaunchCardTutorial = useCallback(() => {
    setTutorialStepIndex(null);
    setTutorialTargetRect(null);
    setCardTutorialSessionId((value) => value + 1);
    setIsCardTutorialOpen(true);
  }, []);

  const handleTutorialNextStep = useCallback(() => {
    if (tutorialStepIndex === null) {
      return;
    }

    if (tutorialStepIndex >= GUIDED_TOUR_STEPS.length - 1) {
      handleLaunchCardTutorial();
      return;
    }

    setTutorialStepIndex(tutorialStepIndex + 1);
  }, [handleLaunchCardTutorial, tutorialStepIndex]);

  const handleTutorialPrevStep = useCallback(() => {
    if (tutorialStepIndex === null || tutorialStepIndex <= 0) {
      return;
    }

    setTutorialStepIndex(tutorialStepIndex - 1);
  }, [tutorialStepIndex]);

  const handleDashboardTutorialRect = useCallback(
    (targetId: TutorialTargetId, rect: SpotlightRect) => {
      if (activeTutorialStep?.id === targetId) {
        setTutorialTargetRect(rect);
      }
    },
    [activeTutorialStep?.id]
  );

  useEffect(() => {
    let isActive = true;
    let startTimer: ReturnType<typeof setTimeout> | null = null;

    const checkPendingTutorial = async () => {
      const pending = await AsyncStorage.getItem(guidedTutorialPendingKey);
      if (!isActive || pending !== 'true') {
        return;
      }

      startTimer = setTimeout(() => {
        if (isActive) {
          setActiveTab('home');
          setTutorialStepIndex(0);
        }
      }, 480);
    };

    void checkPendingTutorial();

    return () => {
      isActive = false;
      if (startTimer) {
        clearTimeout(startTimer);
      }
    };
  }, [guidedTutorialPendingKey]);

  useEffect(() => {
    if (!activeTutorialStep) {
      return undefined;
    }

    if (activeTab !== activeTutorialStep.tab) {
      setActiveTab(activeTutorialStep.tab);
    }

    if (!activeTutorialStep.id.startsWith('tab-')) {
      return undefined;
    }

    const tabKey = activeTutorialStep.tab;
    const measureTimer = setTimeout(() => {
      const node = tabTargetRefs.current[tabKey];
      if (!node || typeof node.measureInWindow !== 'function') {
        return;
      }

      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          setTutorialTargetRect({
            x,
            y,
            width,
            height,
            borderRadius: 999,
          });
        }
      });
    }, 240);

    return () => {
      clearTimeout(measureTimer);
    };
  }, [activeTab, activeTutorialStep]);

  const navigateToPractice = useCallback(() => {
    setIsStudyChoiceModalVisible(false);
    setIsStudyLimitModalVisible(false);
    setActiveTab('practice');
  }, []);

  const handleCloseStudy = useCallback(() => {
    setIsStudyOpen(false);

    if (isStudySessionCompleted) {
      setDailyWords([]);
      setSavedStudyIndex(0);
      setSavedStudyResults([]);
      setIsStudySessionCompleted(false);
    }
  }, [isStudySessionCompleted]);

  const handleDashboardBackPress = useCallback(() => {
    if (isStudyChoiceModalVisible) {
      setIsStudyChoiceModalVisible(false);
      return true;
    }

    if (isCardTutorialOpen) {
      handleSkipGuidedTutorial();
      return true;
    }

    if (tutorialStepIndex !== null) {
      if (tutorialStepIndex > 0) {
        handleTutorialPrevStep();
      } else {
        handleSkipGuidedTutorial();
      }
      return true;
    }

    if (isStudyLimitModalVisible) {
      navigateToPractice();
      return true;
    }

    if (isDailyWordPremiumModalVisible) {
      setIsDailyWordPremiumModalVisible(false);
      return true;
    }

    if (isStudyOpen) {
      handleCloseStudy();
      return true;
    }

    if (isHowItWorksOpen) {
      setIsHowItWorksOpen(false);
      return true;
    }

    if (isWordChainOpen) {
      setIsWordChainOpen(false);
      return true;
    }

    if (isWordleOpen) {
      setIsWordleOpen(false);
      return true;
    }

    if (activeTab !== 'home') {
      setActiveTab('home');
      return true;
    }

    return false;
  }, [
    activeTab,
    handleCloseStudy,
    handleSkipGuidedTutorial,
    handleTutorialPrevStep,
    isCardTutorialOpen,
    isDailyWordPremiumModalVisible,
    isHowItWorksOpen,
    isStudyChoiceModalVisible,
    isStudyLimitModalVisible,
    isStudyOpen,
    isWordChainOpen,
    isWordleOpen,
    navigateToPractice,
    tutorialStepIndex,
  ]);

  useAndroidBackHandler(handleDashboardBackPress);

  const startNewDailyWords = async (countsAsExtraSession = false) => {
    try {
      setDailyWordsLoading(true);
      setDailyWordsError('');
      setDailyWords([]);
      setIsStudySessionCompleted(false);
      setSavedStudyIndex(0);
      setSavedStudyResults([]);
      setStudySessionId((value) => value + 1);
      setStudyDueReviewCount(countsAsExtraSession ? 0 : (dashboardSummary?.dueReviewWords ?? 0));
      setIsStudyOpen(true);
      const response = await getDailyWords(accessToken, { forceNew: countsAsExtraSession });
      if (countsAsExtraSession && response.length === 0) {
        setIsStudyOpen(false);
        setDailyWords([]);
        setIsStudyLimitModalVisible(true);
        return;
      }
      setDailyWords(response);
    } catch (error) {
      const apiError = error as Error & { status?: number; code?: string };
      const message = getErrorMessage(error, 'Günlük kelimeler yüklenemedi.');

      if (apiError.code === 'PREMIUM_REQUIRED' || apiError.status === 403) {
        setIsStudyOpen(false);
        setDailyWords([]);
        setIsDailyWordPremiumModalVisible(true);
        void loadProfile();
        void loadDashboard();
        return;
      }

      if (
        countsAsExtraSession &&
        message.toLocaleLowerCase('tr-TR').includes('günlük yeni kelime')
      ) {
        setIsStudyOpen(false);
        setDailyWords([]);
        setIsStudyLimitModalVisible(true);
        return;
      }

      setDailyWordsError(message);
    } finally {
      setDailyWordsLoading(false);
    }
  };

  const handleStartStudy = async () => {
    const refreshedProfile = await loadProfile();
    const isDailyWordLimitReached =
      refreshedProfile?.isDailyWordLimitReached ??
      profile.isDailyWordLimitReached ??
      dashboardSummary?.isDailyWordLimitReached ??
      false;

    if (isDailyWordLimitReached) {
      setDailyWords([]);
      setSavedStudyIndex(0);
      setSavedStudyResults([]);
      setIsDailyWordPremiumModalVisible(true);
      return;
    }

    if (hasPendingStudy) {
      setDailyWordsError('');
      setIsStudyOpen(true);
      return;
    }

    const hasCompletedDailyStudyToday =
      refreshedProfile?.hasCompletedDailyStudyToday ?? profile.hasCompletedDailyStudyToday;

    if (hasCompletedDailyStudyToday) {
      setIsStudyChoiceModalVisible(true);
      return;
    }

    await startNewDailyWords();
  };

  const handleStudyProgressChange = useCallback((progress: {
    currentIndex: number;
    results: WordTestResultItem[];
  }) => {
    setSavedStudyIndex(progress.currentIndex);
    setSavedStudyResults(progress.results);
  }, []);

  const handleStudyComplete = useCallback(() => {
    setIsStudySessionCompleted(true);
    setSavedStudyIndex(0);
    setSavedStudyResults([]);
    setProfile((current) => ({
      ...current,
      hasCompletedDailyStudyToday: true,
    }));
    void loadProfile();
    void loadDashboard();
  }, [loadDashboard, loadProfile]);

  const handleCreateWordChainInBackground = async () => {
    if (isWordChainGenerating) {
      return;
    }

    try {
      setIsWordChainGenerating(true);
      setWordChainError('');

      const usageInfo = await readWordChainUsageInfo(userName);
      if (usageInfo.count >= WORD_CHAIN_DAILY_LIMIT) {
        const message = 'Bugünkü 3 hikâye oluşturma hakkını kullandın. Hikâyelerine Kütüphane sayfasından bakabilirsin.';
        setWordChainError(message);
        showWordChainBanner({
          kind: 'error',
          message,
        });
        return;
      }

      const response = await getWordChain(accessToken);
      const nextCount = usageInfo.count + 1;
      const nextStory: StoredWordChainStory = {
        ...response,
        id: `${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      const currentHistory = await readWordChainHistory(userName);
      const nextHistory = [nextStory, ...currentHistory].slice(0, 20);

      await Promise.all([
        writeWordChainUsageInfo(userName, {
          date: usageInfo.date,
          count: nextCount,
        }),
        writeWordChainHistory(userName, nextHistory),
      ]);

      setLibraryHistoryRefreshToken((value) => value + 1);
      if (isWordChainOpenRef.current) {
        setIsWordChainOpen(false);
        setLibraryFocusedStoryId(nextStory.id);
        setActiveTab('library');
      } else {
        showWordChainBanner({
          kind: 'success',
          message: 'Hikâyen hazır. Dokunarak açabilirsin.',
          storyId: nextStory.id,
        });
      }
    } catch (error) {
      const message = getErrorMessage(error, 'Hikâye oluşturulamadı.');
      setWordChainError(message);
      if (!isWordChainOpenRef.current) {
        showWordChainBanner({
          kind: 'error',
          message,
        });
      }
    } finally {
      setIsWordChainGenerating(false);
    }
  };

  const handleWordChainBannerPress = () => {
    if (!wordChainBanner?.storyId) {
      return;
    }

    setLibraryFocusedStoryId(wordChainBanner.storyId);
    setActiveTab('library');
    setWordChainBanner(null);

    if (wordChainBannerTimeoutRef.current) {
      clearTimeout(wordChainBannerTimeoutRef.current);
      wordChainBannerTimeoutRef.current = null;
    }
  };

  const bannerAccentColor = useMemo(() => {
    if (wordChainBanner?.kind === 'success') {
      return '#16a34a';
    }

    if (wordChainBanner?.kind === 'error') {
      return '#dc2626';
    }

    return '#0ea5e9';
  }, [wordChainBanner?.kind]);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <SlideInView transitionKey={activeTab} activeIndex={activeTabIndex} distanceRatio={0.25}>
        {activeTab === 'settings' ? (
          <SettingsScreen
            profile={profile}
            isDarkMode={isDarkMode}
            fontScale={fontScale}
            dailyRemindersEnabled={appPreferences.dailyRemindersEnabled}
            onToggleDarkMode={(value) => void handleThemeChange(value)}
            onChangeFontScale={(value) => updateAppPreferences({ fontScale: value })}
            onToggleDailyReminders={(value) => void handleToggleDailyReminders(value)}
            onSelectLevel={handleLevelChange}
            onIncreaseDailyWords={() => handleDailyWordsChange(Math.min(25, profile.dailyNewWords + 1))}
            onDecreaseDailyWords={() => handleDailyWordsChange(Math.max(5, profile.dailyNewWords - 1))}
            onIncreaseDailyWordsByFive={() =>
              handleDailyWordsChange(Math.min(25, profile.dailyNewWords + 5))
            }
            onDecreaseDailyWordsByFive={() =>
              handleDailyWordsChange(Math.max(5, profile.dailyNewWords - 5))
            }
            onOpenHowItWorks={() => setIsHowItWorksOpen(true)}
            onStartTutorial={startGuidedTutorial}
            loading={profileLoading}
            error={profileError}
            onLogout={handleLogout}
            onDeleteAccount={handleDeleteAccount}
          />
        ) : null}

        {activeTab === 'library' ? (
          <LibraryScreen
            accessToken={accessToken}
            userName={userName}
            isDarkMode={isDarkMode}
            fontScale={fontScale}
            focusedStoryId={libraryFocusedStoryId}
            historyRefreshToken={libraryHistoryRefreshToken}
            onConsumeFocusedStory={() => setLibraryFocusedStoryId(null)}
            onOpenReadingPractice={() => {
              setHighlightReadingPracticeToken((token) => token + 1);
              setActiveTab('practice');
            }}
          />
        ) : null}

        {activeTab === 'practice' ? (
          <PracticeScreen
            accessToken={accessToken}
            isDarkMode={isDarkMode}
            fontScale={fontScale}
            highlightReadingToken={highlightReadingPracticeToken}
            onConsumeHighlightReading={() => setHighlightReadingPracticeToken(0)}
            onActivitySaved={() => void loadDashboard()}
            onLevelChanged={() => {
              void loadProfile();
              void loadDashboard();
            }}
          />
        ) : null}

        {activeTab === 'home' ? (
          <DashboardHomeScreen
            userName={userName}
            isDarkMode={isDarkMode}
            fontScale={fontScale}
            summary={dashboardSummary}
            loading={dashboardLoading}
            error={dashboardError}
            hasPendingStudy={hasPendingStudy}
            activeTutorialTargetId={activeTutorialStep?.id ?? null}
            onTutorialTargetRect={handleDashboardTutorialRect}
            onRefresh={() => void loadDashboard()}
            onStartStudy={() => void handleStartStudy()}
            onOpenWordChain={() => setIsWordChainOpen(true)}
            onOpenPractice={() => setActiveTab('practice')}
            onOpenWordle={() => setIsWordleOpen(true)}
            onOpenLibrary={() => setActiveTab('library')}
          />
        ) : null}
      </SlideInView>

      <View
        pointerEvents="box-none"
        style={[
          styles.bottomBarWrap,
          {
            paddingBottom: Math.max(insets.bottom + 8, 16),
          },
        ]}>
        <View
          onLayout={handlePillBarLayout}
          style={[
            styles.bottomBarPill,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}>
          <SlidingTabIndicator
            count={bottomTabs.length}
            activeIndex={activeTabIndex}
            containerWidth={pillBarWidth}
            padding={6}
            borderRadius={999}
            backgroundColor={theme.accentSoft}
          />
          {bottomTabs.map((tab) => {
            const isActive = activeTab === tab.key;

            return (
              <View
                key={tab.key}
                ref={(node) => {
                  tabTargetRefs.current[tab.key] = node;
                }}
                collapsable={false}
                style={styles.bottomTabSlot}>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  style={({ pressed }) => [
                    styles.bottomTab,
                    pressed && !isActive ? styles.bottomTabPressed : null,
                  ]}
                  onPress={() => {
                    setActiveTab(tab.key);
                    if (tab.key === 'home') {
                      void loadDashboard();
                    }
                  }}>
                  <Ionicons
                    name={isActive ? tab.activeIcon : tab.icon}
                    size={21}
                    color={isActive ? theme.accent : theme.subtle}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.bottomTabLabel,
                      { color: isActive ? theme.accent : theme.subtle },
                      isActive ? styles.bottomTabLabelActive : null,
                    ]}>
                    {tab.label}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      <SlideOverlay visible={isCardTutorialOpen} backgroundColor={theme.background} zIndex={25}>
        <DailyWordStudyScreen
          key={`tutorial-${cardTutorialSessionId}`}
          accessToken={accessToken}
          words={TUTORIAL_SAMPLE_WORDS}
          isDarkMode={isDarkMode}
          isTutorialMode
          onSkipTutorial={handleSkipGuidedTutorial}
          onFinishTutorial={(startRealStudy) => {
            markGuidedTutorialDone();
            setIsCardTutorialOpen(false);
            setActiveTab('home');
            if (startRealStudy) {
              setTimeout(() => {
                void handleStartStudy();
              }, 260);
            }
          }}
          onBack={handleSkipGuidedTutorial}
        />
      </SlideOverlay>

      <SpotlightCoachOverlay
        visible={activeTutorialStep !== null && !isCardTutorialOpen}
        targetRect={tutorialTargetRect}
        stepIndex={tutorialStepIndex ?? 0}
        totalSteps={GUIDED_TOUR_STEPS.length}
        title={activeTutorialStep?.title ?? ''}
        description={activeTutorialStep?.description ?? ''}
        nextLabel={activeTutorialStep?.nextLabel ?? 'İleri'}
        showBack={(tutorialStepIndex ?? 0) > 0}
        allowTargetPress={activeTutorialStep?.allowTargetPress === true}
        isDarkMode={isDarkMode}
        onNext={handleTutorialNextStep}
        onBack={handleTutorialPrevStep}
        onSkip={handleSkipGuidedTutorial}
        onTargetPress={handleLaunchCardTutorial}
      />

      <SlideOverlay visible={isStudyOpen} backgroundColor={theme.background} zIndex={20}>
        <DailyWordStudyScreen
          key={studySessionId}
          accessToken={accessToken}
          words={dailyWords}
          dueReviewCount={studyDueReviewCount}
          isDarkMode={isDarkMode}
          initialCurrentIndex={savedStudyIndex}
          initialResults={savedStudyResults}
          loading={dailyWordsLoading}
          error={dailyWordsError}
          onProgressChange={handleStudyProgressChange}
          onComplete={handleStudyComplete}
          onBack={handleCloseStudy}
        />
      </SlideOverlay>

      <SlideOverlay visible={isHowItWorksOpen} backgroundColor={theme.background} zIndex={20}>
        <LearningHowItWorksScreen
          isDarkMode={isDarkMode}
          fontScale={fontScale}
          onBack={() => setIsHowItWorksOpen(false)}
        />
      </SlideOverlay>

      <SlideOverlay visible={isWordChainOpen} backgroundColor={theme.background} zIndex={20}>
        <WordChainScreen
          accessToken={accessToken}
          userName={userName}
          isDarkMode={isDarkMode}
          isGenerating={isWordChainGenerating}
          generationError={wordChainError}
          onBack={() => {
            setIsWordChainOpen(false);
          }}
          onCreateInBackground={() => {
            void handleCreateWordChainInBackground();
          }}
          onGoToHistory={(storyId) => {
            setIsWordChainOpen(false);
            setLibraryFocusedStoryId(storyId ?? null);
            setActiveTab('library');
            setLibraryHistoryRefreshToken((value) => value + 1);
          }}
        />
      </SlideOverlay>

      <SlideOverlay visible={isWordleOpen} backgroundColor={theme.background} zIndex={20}>
        <WordleGameScreen
          accessToken={accessToken}
          isDarkMode={isDarkMode}
          onBack={() => setIsWordleOpen(false)}
        />
      </SlideOverlay>

      <Modal
        visible={isStudyChoiceModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsStudyChoiceModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Yeni kelimelere geçilsin mi?</Text>
            <Text style={[styles.modalMessage, { color: theme.muted }]}>
              Bugünkü kelime çalışmasını tamamladın. İstersen yeni kelimelere geçebilir ya da
              bugünküleri pratikte tekrar edebilirsin.
            </Text>
            <View style={styles.modalButtonStack}>
              <Pressable
                style={styles.modalPrimaryButton}
                onPress={() => {
                  setIsStudyChoiceModalVisible(false);
                  void startNewDailyWords(true);
                }}>
                <Text style={styles.modalPrimaryButtonText}>Evet</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.modalSecondaryButton,
                  { backgroundColor: theme.surfaceSoft, borderColor: theme.border },
                ]}
                onPress={navigateToPractice}>
                <Text style={[styles.modalSecondaryButtonText, { color: theme.accent }]}>
                  Hayır, bugünküleri tekrar et
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isStudyLimitModalVisible}
        transparent
        animationType="fade"
        onRequestClose={navigateToPractice}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Günlük sınır doldu</Text>
            <Text style={[styles.modalMessage, { color: theme.muted }]}>
              Günlük yeni kelime sınırına ulaştınız. Lütfen tekrar yapın.
            </Text>
            <Pressable style={styles.modalPrimaryButton} onPress={navigateToPractice}>
              <Text style={styles.modalPrimaryButtonText}>Tamam</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <PremiumNoticeModal
        visible={isDailyWordPremiumModalVisible}
        message={`${profile.level} seviyesinde ücretsiz ${profile.freeLevelWordLimit ?? 80} kelime sınırına ulaştın. Daha fazla günlük kelime çalışması için Premium'a yükseltmelisin.`}
        theme={theme}
        onClose={() => setIsDailyWordPremiumModalVisible(false)}
      />

      {wordChainBanner ? (
        <Pressable
          style={[
            styles.notificationBanner,
            {
              borderColor: bannerAccentColor,
              top: insets.top + 12,
              backgroundColor: theme.surface,
            },
          ]}
          onPress={handleWordChainBannerPress}
          disabled={!wordChainBanner.storyId}>
          <View style={[styles.notificationAccent, { backgroundColor: bannerAccentColor }]} />
          <View style={styles.notificationContent}>
            <Text style={[styles.notificationTitle, { color: theme.textSoft }]}>Hikâye Oluştur</Text>
            <Text style={[styles.notificationText, { color: theme.muted }]}>{wordChainBanner.message}</Text>
          </View>
          {wordChainBanner.storyId ? (
            <Ionicons name="chevron-forward" size={18} color="#64748b" />
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f0f0c9',
  },
  bottomBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  bottomBarPill: {
    height: 64,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    position: 'relative',
    ...createShadowStyle({
      color: '#0f172a',
      offset: { width: 0, height: 8 },
      opacity: 0.1,
      radius: 18,
      elevation: 6,
    }),
  },
  bottomTabSlot: {
    flex: 1,
    height: '100%',
  },
  bottomTab: {
    flex: 1,
    height: '100%',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  bottomTabPressed: {
    opacity: 0.72,
  },
  bottomTabLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  bottomTabLabelActive: {
    fontWeight: '800',
  },
  notificationBanner: {
    position: 'absolute',
    top: 18,
    left: 16,
    right: 16,
    minHeight: 72,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 10 },
      opacity: 0.16,
      radius: 18,
      elevation: 6,
    }),
    zIndex: 50,
  },
  notificationAccent: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: 999,
    marginRight: 12,
  },
  notificationContent: {
    flex: 1,
    gap: 4,
  },
  notificationTitle: {
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
    color: '#1f2937',
  },
  notificationText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingVertical: 22,
    borderWidth: 1,
    borderColor: '#e6edf6',
    gap: 14,
    ...createShadowStyle({
      color: '#0f172a',
      offset: { width: 0, height: 14 },
      opacity: 0.16,
      radius: 24,
      elevation: 6,
    }),
  },
  modalTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 15,
    lineHeight: 22,
    color: '#475569',
    textAlign: 'center',
  },
  modalButtonStack: {
    gap: 10,
  },
  modalPrimaryButton: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modalPrimaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  modalSecondaryButton: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modalSecondaryButtonText: {
    color: '#1d4ed8',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
});
