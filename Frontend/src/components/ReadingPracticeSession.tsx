import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  adjustReadingLevel,
  getReadingSession,
  savePracticeActivity,
  saveReadingProgress,
} from '@/src/api/auth';
import { BackButton } from '@/src/components/BackButton';
import { PremiumNoticeModal } from '@/src/components/PremiumNoticeModal';
import { getAppTheme } from '@/src/theme';
import {
  ActivityRewardResponse,
  ReadingAdjustDirection,
  ReadingSentence,
} from '@/src/types/auth';
import { AppFontScale, FONT_SCALE_MULTIPLIERS } from '@/src/types/preferences';
import { getErrorMessage } from '@/src/utils/formatters';
import { createShadowStyle } from '@/src/utils/platformStyles';
import { speakText, stopSpeech } from '@/src/utils/speech';
import { useAndroidBackHandler } from '@/src/utils/useAndroidBackHandler';

const ADJUSTMENT_STREAK_THRESHOLD = 3;
const DEFAULT_DAILY_READING_LIMIT = 15;

function computeNextStreaks(
  direction: ReadingAdjustDirection,
  easyStreak: number,
  hardStreak: number
) {
  const nextEasyStreak = direction === 'easier' ? easyStreak + 1 : 0;
  const nextHardStreak = direction === 'harder' ? hardStreak + 1 : 0;
  const activeStreak = direction === 'easier' ? nextEasyStreak : nextHardStreak;
  return { nextEasyStreak, nextHardStreak, activeStreak };
}

type ReadingEmptyStateProps = {
  isDailyLimitReached: boolean;
  dailyLimit: number;
  dailyUsedCount: number;
  theme: ReturnType<typeof getAppTheme>;
  onOpenPremium: () => void;
  onBack: () => void;
  premiumModal: React.ReactNode;
};

function ReadingEmptyState({
  isDailyLimitReached,
  dailyLimit,
  dailyUsedCount,
  theme,
  onOpenPremium,
  onBack,
  premiumModal,
}: Readonly<ReadingEmptyStateProps>) {
  if (isDailyLimitReached) {
    return (
      <View style={[styles.centerState, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.emptyStateCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={[styles.emptyStateIcon, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="lock-closed" size={32} color="#d97706" />
          </View>
          <Text style={[styles.stateTitle, { color: theme.text }]}>
            Günlük okuma sınırı doldu
          </Text>
          <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
            Bugünkü {dailyLimit} cümlelik okuma pratiği hakkını ({dailyUsedCount}/{dailyLimit}) tamamladın. Daha fazlası için Premium&apos;a yükseltmelisin.
          </Text>
          <Pressable
            style={[styles.premiumActionButton, styles.fullWidthButton]}
            onPress={onOpenPremium}>
            <Ionicons name="lock-open-outline" size={18} color="#ffffff" />
            <Text style={styles.primaryButtonText}>Premium&apos;a yükselt</Text>
          </Pressable>
          <Pressable
            style={[
              styles.secondaryOutlineButton,
              styles.fullWidthButton,
              { borderColor: theme.border, backgroundColor: theme.surfaceAlt },
            ]}
            onPress={onBack}>
            <Text style={[styles.secondaryOutlineButtonText, { color: theme.text }]}>
              Pratik sayfasına dön
            </Text>
          </Pressable>
        </View>
        {premiumModal}
      </View>
    );
  }

  return (
    <View style={[styles.centerState, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.emptyStateCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}>
        <View style={[styles.emptyStateIcon, { backgroundColor: theme.accentSoft }]}>
          <Ionicons name="book-outline" size={32} color={theme.accent} />
        </View>
        <Text style={[styles.stateTitle, { color: theme.text }]}>
          Okunacak cümle bulunamadı
        </Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
          Şu anda okuma destesi için uygun kayıt bulunmuyor.
        </Text>
        <Pressable style={styles.primaryButton} onPress={onBack}>
          <Text style={styles.primaryButtonText}>Seçeneklere dön</Text>
        </Pressable>
      </View>
    </View>
  );
}

type ReadingCompletedStateProps = {
  sentencesCount: number;
  dailyUsedCount: number;
  dailyLimit: number;
  dailyRemainingCount: number;
  currentLevel: string;
  reward: ActivityRewardResponse | null;
  activityError: string;
  submittingActivity: boolean;
  isDailyLimitReached: boolean;
  isDarkMode: boolean;
  theme: ReturnType<typeof getAppTheme>;
  onRetrySubmit: () => void;
  onOpenPremium: () => void;
  onStartNewDeck: () => void;
  onBack: () => void;
  premiumModal: React.ReactNode;
};

function ReadingCompletedState({
  sentencesCount,
  dailyUsedCount,
  dailyLimit,
  dailyRemainingCount,
  currentLevel,
  reward,
  activityError,
  submittingActivity,
  isDailyLimitReached,
  isDarkMode,
  theme,
  onRetrySubmit,
  onOpenPremium,
  onStartNewDeck,
  onBack,
  premiumModal,
}: Readonly<ReadingCompletedStateProps>) {
  return (
    <View style={[styles.centerState, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.completionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}>
        <View style={styles.completionIcon}>
          <Ionicons name="checkmark" size={44} color="#ffffff" />
        </View>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Okuma tamamlandı</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
          {sentencesCount} cümle okudun · Bugün {dailyUsedCount}/{dailyLimit}
        </Text>
        <View
          style={[
            styles.completionLevelBadge,
            { backgroundColor: theme.accentSoft, borderColor: theme.accentMuted },
          ]}>
          <Text style={[styles.completionLevelText, { color: theme.accent }]}>
            Güncel seviye: {currentLevel}
          </Text>
        </View>
        {reward ? (
          <View style={[styles.rewardBadge, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="flame" size={18} color="#ea580c" />
            <Text style={styles.rewardText}>{reward.currentStreakDays} günlük seri</Text>
          </View>
        ) : null}
        {activityError && !reward ? (
          <>
            <Text style={styles.errorText}>{activityError}</Text>
            <Pressable
              style={[
                styles.primaryButton,
                styles.fullWidthButton,
                submittingActivity ? styles.buttonDisabled : null,
              ]}
              onPress={onRetrySubmit}
              disabled={submittingActivity}>
              <Text style={styles.primaryButtonText}>
                {submittingActivity ? 'Kaydediliyor...' : 'Aktiviteyi tekrar kaydet'}
              </Text>
            </Pressable>
          </>
        ) : null}
        {isDailyLimitReached ? (
          <Pressable
            style={[
              styles.limitLockBanner,
              {
                backgroundColor: theme.warningSoft,
                borderColor: isDarkMode ? '#78350f' : '#fde68a',
              },
            ]}
            onPress={onOpenPremium}>
            <View style={styles.limitLockIconWrap}>
              <Ionicons name="lock-closed" size={20} color="#d97706" />
            </View>
            <View style={styles.limitLockCopy}>
              <Text style={[styles.limitLockTitle, { color: theme.text }]}>
                Günlük {dailyLimit} cümle sınırına ulaştın
              </Text>
              <Text style={[styles.limitLockText, { color: theme.muted }]}>
                Daha fazla okuma pratiği için Premium&apos;a yükseltmelisin.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#d97706" />
          </Pressable>
        ) : (
          <Pressable
            style={[styles.primaryButton, styles.fullWidthButton]}
            onPress={onStartNewDeck}>
            <Text style={styles.primaryButtonText}>
              Yeni deste başlat ({dailyRemainingCount} cümle kaldı)
            </Text>
          </Pressable>
        )}
        <Pressable
          style={[
            styles.secondaryOutlineButton,
            styles.fullWidthButton,
            { borderColor: theme.border, backgroundColor: theme.surfaceAlt },
          ]}
          onPress={onBack}>
          <Text style={[styles.secondaryOutlineButtonText, { color: theme.text }]}>
            Pratik sayfasına geri dön
          </Text>
        </Pressable>
      </View>
      {premiumModal}
    </View>
  );
}

export type ReadingDailyUsage = {
  dailyLimit: number;
  dailyUsedCount: number;
  dailyRemainingCount: number;
  isDailyLimitReached: boolean;
};

type ReadingPracticeSessionProps = {
  accessToken: string;
  isDarkMode?: boolean;
  fontScale?: AppFontScale;
  onBack: () => void;
  onActivitySaved?: () => void;
  onLevelChanged?: () => void;
  onUsageChange?: (usage: ReadingDailyUsage) => void;
};

export function ReadingPracticeSession({
  accessToken,
  isDarkMode = false,
  fontScale = 'normal',
  onBack,
  onActivitySaved,
  onLevelChanged,
  onUsageChange,
}: Readonly<ReadingPracticeSessionProps>) {
  const insets = useSafeAreaInsets();
  const theme = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);
  const fontMultiplier = FONT_SCALE_MULTIPLIERS[fontScale];

  const [sentences, setSentences] = useState<ReadingSentence[]>([]);
  const [currentLevel, setCurrentLevel] = useState('A1');
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [isTranslationVisible, setIsTranslationVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [dailyLimit, setDailyLimit] = useState(DEFAULT_DAILY_READING_LIMIT);
  const [dailyUsedCount, setDailyUsedCount] = useState(0);
  const [dailyRemainingCount, setDailyRemainingCount] = useState(DEFAULT_DAILY_READING_LIMIT);
  const [isDailyLimitReached, setIsDailyLimitReached] = useState(false);
  const [isPremiumModalVisible, setIsPremiumModalVisible] = useState(false);

  const [easyStreak, setEasyStreak] = useState(0);
  const [hardStreak, setHardStreak] = useState(0);
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [actionError, setActionError] = useState('');

  const [submittingActivity, setSubmittingActivity] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [reward, setReward] = useState<ActivityRewardResponse | null>(null);

  const progressQueueRef = useRef<Promise<void>>(Promise.resolve());
  const isMountedRef = useRef(true);
  const currentLevelRef = useRef(currentLevel);

  const applyUsageUpdate = useCallback(
    (usage: ReadingDailyUsage) => {
      setDailyLimit(usage.dailyLimit);
      setDailyUsedCount(usage.dailyUsedCount);
      setDailyRemainingCount(usage.dailyRemainingCount);
      setIsDailyLimitReached(usage.isDailyLimitReached);
      onUsageChange?.(usage);
    },
    [onUsageChange]
  );

  useEffect(() => {
    currentLevelRef.current = currentLevel;
  }, [currentLevel]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopSpeech();
    };
  }, []);

  const loadDeck = useCallback(async () => {
    try {
      stopSpeech();
      setLoading(true);
      setError('');
      setActionError('');
      setActivityError('');
      setReward(null);
      setSentenceIndex(0);
      setIsTranslationVisible(false);
      setEasyStreak(0);
      setHardStreak(0);

      const response = await getReadingSession(accessToken);
      if (!isMountedRef.current) {
        return;
      }

      setSentences(response.sentences);
      setCurrentLevel(response.currentLevel);
      applyUsageUpdate({
        dailyLimit: response.dailyLimit,
        dailyUsedCount: response.dailyUsedCount,
        dailyRemainingCount: response.dailyRemainingCount,
        isDailyLimitReached: response.isDailyLimitReached,
      });
    } catch (requestError) {
      if (isMountedRef.current) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Okuma pratiği yüklenemedi.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [accessToken, applyUsageUpdate]);

  useEffect(() => {
    let active = true;

    const loadInitialDeck = async () => {
      try {
        const response = await getReadingSession(accessToken);
        if (!active || !isMountedRef.current) {
          return;
        }

        setSentences(response.sentences);
        setCurrentLevel(response.currentLevel);
        applyUsageUpdate({
          dailyLimit: response.dailyLimit,
          dailyUsedCount: response.dailyUsedCount,
          dailyRemainingCount: response.dailyRemainingCount,
          isDailyLimitReached: response.isDailyLimitReached,
        });
        setError('');
      } catch (requestError) {
        if (active && isMountedRef.current) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Okuma pratiği yüklenemedi.'
          );
        }
      } finally {
        if (active && isMountedRef.current) {
          setLoading(false);
        }
      }
    };

    void loadInitialDeck();

    return () => {
      active = false;
    };
  }, [accessToken, applyUsageUpdate]);

  const handleBack = useCallback(() => {
    stopSpeech();
    onBack();
  }, [onBack]);

  useAndroidBackHandler(() => {
    handleBack();
    return true;
  }, true);

  const enqueueProgressSave = useCallback(
    (lastReadId: number) => {
      const nextTask = progressQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          const response = await saveReadingProgress(accessToken, lastReadId);
          if (!isMountedRef.current) {
            return;
          }

          applyUsageUpdate({
            dailyLimit: response.dailyLimit,
            dailyUsedCount: response.dailyUsedCount,
            dailyRemainingCount: response.dailyRemainingCount,
            isDailyLimitReached: response.isDailyLimitReached,
          });

          if (response.currentLevel !== currentLevelRef.current) {
            currentLevelRef.current = response.currentLevel;
            setCurrentLevel(response.currentLevel);
            onLevelChanged?.();
          }
        })
        .catch(() => undefined);

      progressQueueRef.current = nextTask;
      return nextTask;
    },
    [accessToken, applyUsageUpdate, onLevelChanged]
  );

  const submitReadingCompletion = useCallback(
    async (readCount: number) => {
      try {
        setSubmittingActivity(true);
        setActivityError('');
        await progressQueueRef.current.catch(() => undefined);
        const response = await savePracticeActivity(accessToken, {
          attemptCount: readCount,
          correctCount: 0,
        });
        if (!isMountedRef.current) {
          return;
        }
        setReward(response);
        onActivitySaved?.();
      } catch (requestError) {
        if (isMountedRef.current) {
          setActivityError(
            requestError instanceof Error
              ? requestError.message
              : 'Okuma aktivitesi kaydedilemedi.'
          );
        }
      } finally {
        if (isMountedRef.current) {
          setSubmittingActivity(false);
        }
      }
    },
    [accessToken, onActivitySaved]
  );

  const advanceToNextCard = useCallback(
    async (readCardId: number) => {
      setIsTranslationVisible(false);
      setActionError('');

      const progressPromise = enqueueProgressSave(readCardId);
      const nextIndex = sentenceIndex + 1;

      if (nextIndex >= sentences.length) {
        setSentenceIndex(nextIndex);
        await progressPromise;
        await submitReadingCompletion(sentences.length);
        return;
      }

      setSentenceIndex(nextIndex);
    },
    [enqueueProgressSave, sentenceIndex, sentences.length, submitReadingCompletion]
  );

  const handleNextPress = async () => {
    const currentSentence = sentences[sentenceIndex];
    if (!currentSentence || isAdjusting || submittingActivity) {
      return;
    }

    stopSpeech();
    setEasyStreak(0);
    setHardStreak(0);
    await advanceToNextCard(currentSentence.id);
  };

  const handleDifficultyPress = async (direction: ReadingAdjustDirection) => {
    const currentSentence = sentences[sentenceIndex];
    if (!currentSentence || isAdjusting || submittingActivity) {
      return;
    }

    stopSpeech();
    setActionError('');

    const { nextEasyStreak, nextHardStreak, activeStreak } = computeNextStreaks(
      direction,
      easyStreak,
      hardStreak
    );

    if (activeStreak < ADJUSTMENT_STREAK_THRESHOLD) {
      setEasyStreak(nextEasyStreak);
      setHardStreak(nextHardStreak);
      await advanceToNextCard(currentSentence.id);
      return;
    }

    const remainingCount = sentences.length - (sentenceIndex + 1);
    try {
      setIsAdjusting(true);
      await progressQueueRef.current.catch(() => undefined);

      const response = await adjustReadingLevel(accessToken, {
        currentCardId: currentSentence.id,
        direction,
        remainingCount,
      });

      if (!isMountedRef.current) {
        return;
      }

      setEasyStreak(0);
      setHardStreak(0);
      setIsTranslationVisible(false);
      setCurrentLevel(response.currentLevel);
      applyUsageUpdate({
        dailyLimit: response.dailyLimit,
        dailyUsedCount: response.dailyUsedCount,
        dailyRemainingCount: response.dailyRemainingCount,
        isDailyLimitReached: response.isDailyLimitReached,
      });

      if (response.levelChanged) {
        onLevelChanged?.();
      }

      const nextIndex = sentenceIndex + 1;
      const canContinueWithAdjustedDeck =
        remainingCount > 0 && response.sentences.length > 0 && !response.isDailyLimitReached;

      setSentenceIndex(nextIndex);
      if (canContinueWithAdjustedDeck) {
        setSentences((current) => [...current.slice(0, nextIndex), ...response.sentences]);
      } else {
        await submitReadingCompletion(nextIndex);
      }
    } catch (requestError) {
      if (isMountedRef.current) {
        setActionError(getErrorMessage(requestError, 'Okuma seviyesi güncellenemedi.'));
      }
    } finally {
      if (isMountedRef.current) {
        setIsAdjusting(false);
      }
    }
  };

  if (loading) {
    return (
      <View style={[styles.centerState, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={[styles.stateTitle, { color: theme.text }]}>
          Okuma destesi hazırlanıyor...
        </Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
          Mevcut seviyene uygun cümleler getiriliyor.
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centerState, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.emptyStateCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <Text style={[styles.stateTitle, { color: theme.text }]}>
            Okuma destesi alınamadı
          </Text>
          <Text style={[styles.stateSubtitle, { color: theme.muted }]}>{error}</Text>
          <Pressable style={styles.primaryButton} onPress={() => void loadDeck()}>
            <Text style={styles.primaryButtonText}>Tekrar dene</Text>
          </Pressable>
          <Pressable
            style={[
              styles.secondaryOutlineButton,
              { borderColor: theme.border, backgroundColor: theme.surfaceAlt },
            ]}
            onPress={handleBack}>
            <Text style={[styles.secondaryOutlineButtonText, { color: theme.text }]}>
              Pratik sayfasına dön
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const premiumModal = (
    <PremiumNoticeModal
      visible={isPremiumModalVisible}
      message={`Okuma pratiğinde günlük ${dailyLimit} cümle sınırına ulaştın. Daha fazla okuma pratiği yapmak için Premium'a yükseltmelisin.`}
      theme={theme}
      onClose={() => setIsPremiumModalVisible(false)}
    />
  );

  if (sentences.length === 0) {
    return (
      <ReadingEmptyState
        isDailyLimitReached={isDailyLimitReached}
        dailyLimit={dailyLimit}
        dailyUsedCount={dailyUsedCount}
        theme={theme}
        onOpenPremium={() => setIsPremiumModalVisible(true)}
        onBack={handleBack}
        premiumModal={premiumModal}
      />
    );
  }

  const isSessionFinished = sentenceIndex >= sentences.length;
  if (isSessionFinished) {
    return (
      <ReadingCompletedState
        sentencesCount={sentences.length}
        dailyUsedCount={dailyUsedCount}
        dailyLimit={dailyLimit}
        dailyRemainingCount={dailyRemainingCount}
        currentLevel={currentLevel}
        reward={reward}
        activityError={activityError}
        submittingActivity={submittingActivity}
        isDailyLimitReached={isDailyLimitReached}
        isDarkMode={isDarkMode}
        theme={theme}
        onRetrySubmit={() => void submitReadingCompletion(sentences.length)}
        onOpenPremium={() => setIsPremiumModalVisible(true)}
        onStartNewDeck={() => void loadDeck()}
        onBack={handleBack}
        premiumModal={premiumModal}
      />
    );
  }

  const currentSentence = sentences[sentenceIndex];
  const isLastSentence = sentenceIndex + 1 >= sentences.length;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.sessionHeader,
          {
            paddingTop: insets.top + 8,
            borderBottomColor: theme.divider,
          },
        ]}>
        <View style={styles.sessionHeaderSide}>
          <BackButton onPress={handleBack} isDarkMode={isDarkMode} label="Pratik" />
        </View>
        <Text style={[styles.sessionHeaderTitle, { color: theme.text }]} numberOfLines={1}>
          Cümle {sentenceIndex + 1} / {sentences.length}
        </Text>
        <View style={styles.sessionHeaderRight}>
          <View
            style={[
              styles.headerLevelBadge,
              { backgroundColor: theme.accentSoft, borderColor: theme.accentMuted },
            ]}>
            <Text style={[styles.headerLevelText, { color: theme.accent }]}>
              {currentSentence.level}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.sessionContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.progressTrackWrap}>
          <View style={[styles.progressTrack, { backgroundColor: theme.surfaceSoft }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.round(((sentenceIndex + 1) / sentences.length) * 100)}%`,
                  backgroundColor: theme.accent,
                },
              ]}
            />
          </View>
          <Text style={[styles.dailyQuotaNote, { color: theme.muted }]}>
            Günlük okuma hakkı: {dailyUsedCount} / {dailyLimit}
          </Text>
        </View>

        <Pressable
          style={[
            styles.readingCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={() => setIsTranslationVisible((visible) => !visible)}>
          <View style={styles.cardTopRow}>
            <View style={styles.cardMetaRow}>
              <Text style={[styles.cardEyebrow, { color: theme.accent }]}>
                İNGİLİZCE CÜMLE
              </Text>
              <View
                style={[
                  styles.cardLevelPill,
                  { backgroundColor: theme.surfaceSoft, borderColor: theme.border },
                ]}>
                <Text style={[styles.cardLevelPillText, { color: theme.muted }]}>
                  {currentSentence.level}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cümleyi sesli dinle"
              hitSlop={8}
              style={[
                styles.ttsButton,
                { backgroundColor: theme.accentSoft, borderColor: theme.accentMuted },
              ]}
              onPress={(event) => {
                event.stopPropagation();
                speakText(currentSentence.en, 'en-US');
              }}>
              <Ionicons name="volume-high-outline" size={20} color={theme.accent} />
            </Pressable>
          </View>

          <Text
            style={[
              styles.englishSentence,
              { color: theme.text, fontSize: 25 * fontMultiplier, lineHeight: 35 * fontMultiplier },
            ]}>
            {currentSentence.en}
          </Text>

          <View style={[styles.cardDivider, { backgroundColor: theme.divider }]} />

          {isTranslationVisible ? (
            <View style={styles.translationWrap}>
              <Text style={[styles.translationEyebrow, { color: theme.success }]}>
                TÜRKÇE KARŞILIĞI
              </Text>
              <Text
                style={[
                  styles.turkishSentence,
                  {
                    color: theme.textSoft,
                    fontSize: 19 * fontMultiplier,
                    lineHeight: 28 * fontMultiplier,
                  },
                ]}>
                {currentSentence.tr}
              </Text>
              <Text style={[styles.tapHint, { color: theme.subtle }]}>
                Gizlemek için karta dokun
              </Text>
            </View>
          ) : (
            <View style={styles.revealPromptWrap}>
              <View
                style={[
                  styles.revealButton,
                  { backgroundColor: theme.surfaceSoft, borderColor: theme.accentMuted },
                ]}>
                <Ionicons name="eye-outline" size={18} color={theme.accent} />
                <Text style={[styles.revealButtonText, { color: theme.accent }]}>
                  Çeviriyi Gör
                </Text>
              </View>
              <Text style={[styles.tapHint, { color: theme.subtle }]}>
                Karta dokunarak da Türkçe karşılığını açabilirsin
              </Text>
            </View>
          )}
        </Pressable>

        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}

        <Pressable
          style={[
            styles.primaryButton,
            isAdjusting || submittingActivity ? styles.buttonDisabled : null,
          ]}
          onPress={() => void handleNextPress()}
          disabled={isAdjusting || submittingActivity}>
          <Text style={styles.primaryButtonText}>
            {isLastSentence ? 'Desteyi tamamla' : 'Sonraki'}
          </Text>
        </Pressable>

        <View style={styles.difficultyRow}>
          <Pressable
            style={[
              styles.difficultyButton,
              {
                backgroundColor: theme.surface,
                borderColor: easyStreak > 0 ? theme.success : theme.border,
              },
              isAdjusting ? styles.buttonDisabled : null,
            ]}
            onPress={() => void handleDifficultyPress('easier')}
            disabled={isAdjusting || submittingActivity}>
            <Ionicons name="trending-up-outline" size={16} color={theme.success} />
            <Text style={[styles.difficultyButtonText, { color: theme.textSoft }]}>
              Çok kolay{easyStreak > 0 ? ` (${easyStreak}/3)` : ''}
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.difficultyButton,
              {
                backgroundColor: theme.surface,
                borderColor: hardStreak > 0 ? theme.warning : theme.border,
              },
              isAdjusting ? styles.buttonDisabled : null,
            ]}
            onPress={() => void handleDifficultyPress('harder')}
            disabled={isAdjusting || submittingActivity}>
            <Ionicons name="trending-down-outline" size={16} color="#ea580c" />
            <Text style={[styles.difficultyButtonText, { color: theme.textSoft }]}>
              Zorlandı{hardStreak > 0 ? ` (${hardStreak}/3)` : ''}
            </Text>
          </Pressable>
        </View>

        {isAdjusting ? (
          <Text style={[styles.adaptiveNote, { color: theme.muted }]}>
            Seviye ve cümle konumu ayarlanıyor...
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  sessionHeader: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sessionHeaderSide: {
    minWidth: 86,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sessionHeaderRight: {
    minWidth: 86,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  sessionHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
  },
  headerLevelBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  headerLevelText: {
    fontSize: 13,
    fontWeight: '800',
  },
  sessionContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 14,
  },
  progressTrackWrap: {
    paddingVertical: 2,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  readingCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    gap: 18,
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 10 },
      opacity: 0.12,
      radius: 18,
      elevation: 4,
    }),
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardEyebrow: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  cardLevelPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  cardLevelPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  ttsButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  englishSentence: {
    fontWeight: '800',
  },
  cardDivider: {
    height: 1,
  },
  translationWrap: {
    gap: 8,
  },
  translationEyebrow: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  turkishSentence: {
    fontWeight: '600',
  },
  revealPromptWrap: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  revealButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1,
  },
  revealButtonText: {
    fontSize: 15,
    fontWeight: '800',
  },
  tapHint: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  primaryButton: {
    height: 54,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  difficultyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  difficultyButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  difficultyButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  adaptiveNote: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 12,
  },
  stateTitle: {
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  emptyStateCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 26,
    gap: 14,
  },
  emptyStateIcon: {
    width: 64,
    height: 64,
    borderRadius: 14,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionCard: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
    paddingVertical: 28,
    borderRadius: 18,
    borderWidth: 1,
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 12 },
      opacity: 0.14,
      radius: 20,
      elevation: 5,
    }),
  },
  completionIcon: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#22c55e',
    ...createShadowStyle({
      color: '#16a34a',
      offset: { width: 0, height: 8 },
      opacity: 0.24,
      radius: 14,
      elevation: 4,
    }),
  },
  completionLevelBadge: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  completionLevelText: {
    fontSize: 14,
    fontWeight: '800',
  },
  rewardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
  },
  rewardText: {
    color: '#c2410c',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryOutlineButton: {
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryOutlineButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  fullWidthButton: {
    width: '100%',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  dailyQuotaNote: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  premiumActionButton: {
    height: 54,
    borderRadius: 12,
    backgroundColor: '#d97706',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  limitLockBanner: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  limitLockIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(217, 119, 6, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  limitLockCopy: {
    flex: 1,
    gap: 2,
  },
  limitLockTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  limitLockText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
});
