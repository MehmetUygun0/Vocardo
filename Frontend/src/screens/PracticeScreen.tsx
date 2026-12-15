import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getPracticeSession, getReadingSession, savePracticeActivity } from '@/src/api/auth';
import { BackButton } from '@/src/components/BackButton';
import { PremiumNoticeModal } from '@/src/components/PremiumNoticeModal';
import { ReadingDailyUsage, ReadingPracticeSession } from '@/src/components/ReadingPracticeSession';
import { getAppTheme } from '@/src/theme';
import { ActivityRewardResponse, PracticeMode, PracticeSessionResponse } from '@/src/types/auth';
import { AppFontScale, FONT_SCALE_MULTIPLIERS } from '@/src/types/preferences';
import { createShadowStyle } from '@/src/utils/platformStyles';
import { useAndroidBackHandler } from '@/src/utils/useAndroidBackHandler';

type PracticeScreenProps = {
  accessToken: string;
  isDarkMode?: boolean;
  fontScale?: AppFontScale;
  highlightReadingToken?: number;
  onConsumeHighlightReading?: () => void;
  onActivitySaved?: () => void;
  onLevelChanged?: () => void;
};

const practiceOptions: {
  mode: PracticeMode;
  title: string;
  description: string;
  accentColor: string;
}[] = [
  {
    mode: 'daily',
    title: 'Günün pratiği',
    description: 'Bugün doğru cevapladığın veya yakın zamanda tekrar edeceğin kelimelerle hızlı tekrar yap.',
    accentColor: '#15803d',
  },
  {
    mode: 'learning',
    title: 'Öğrenmekte olduklarım',
    description: 'Henüz tamamlanmamış kelimelerinden rastgele 15 soruluk pratik aç.',
    accentColor: '#4d7c0f',
  },
  {
    mode: 'learned',
    title: 'Öğrendiklerimin pratiği',
    description: 'Bitirdiğin kelimeleri yeniden görüp hafızanı taze tut.',
    accentColor: '#0369a1',
  },
];

function getChoiceCardStyles(
  hasSelection: boolean,
  isCorrect: boolean,
  isSelected: boolean,
  theme: ReturnType<typeof getAppTheme>
) {
  if (!hasSelection) {
    return [styles.choiceCardDefault, { backgroundColor: theme.surface, borderColor: theme.border }];
  }
  if (isCorrect) {
    return [styles.choiceCardCorrect];
  }
  if (isSelected) {
    return [styles.choiceCardWrong];
  }
  return [styles.choiceCardDisabled, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }];
}

function getNextQuestionButtonLabel(
  submittingActivity: boolean,
  questionIndex: number,
  totalQuestions: number
): string {
  if (submittingActivity) {
    return 'Kaydediliyor...';
  }
  return questionIndex + 1 >= totalQuestions ? 'Sonucu gör' : 'Sıradaki soru';
}

function getReadingQuotaBadgeText(readingUsage: ReadingDailyUsage | null): string {
  if (!readingUsage) {
    return 'Günlük limit: 15 cümle';
  }
  if (readingUsage.isDailyLimitReached) {
    return `Bugünkü sınır doldu (${readingUsage.dailyUsedCount}/${readingUsage.dailyLimit}) · Premium`;
  }
  return `Bugünkü okuma: ${readingUsage.dailyUsedCount}/${readingUsage.dailyLimit}`;
}

type QuizCompletedViewProps = {
  title: string;
  totalQuestions: number;
  correctCount: number;
  reward: ActivityRewardResponse | null;
  activityError: string;
  submittingActivity: boolean;
  theme: ReturnType<typeof getAppTheme>;
  onRetrySubmit: () => void;
  onReset: () => void;
};

function QuizCompletedView({
  title,
  totalQuestions,
  correctCount,
  reward,
  activityError,
  submittingActivity,
  theme,
  onRetrySubmit,
  onReset,
}: Readonly<QuizCompletedViewProps>) {
  return (
    <View style={styles.centerState}>
      <View style={[styles.completionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.completionIcon}>
          <Ionicons name="checkmark" size={44} color="#ffffff" />
        </View>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Pratik tamamlandı</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
          {title} için {correctCount} / {totalQuestions} doğru yaptın.
        </Text>
        <View style={[styles.completionScoreBadge, { backgroundColor: theme.successSoft, borderColor: theme.success }]}>
          <Text style={[styles.completionScoreText, { color: theme.success }]}>
            {correctCount} doğru · {totalQuestions - correctCount} yanlış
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
              style={[styles.primaryButton, styles.retrySaveButton, submittingActivity ? styles.buttonDisabled : null]}
              onPress={onRetrySubmit}
              disabled={submittingActivity}>
              <Text style={styles.primaryButtonText}>
                {submittingActivity ? 'Kaydediliyor...' : 'Aktiviteyi tekrar kaydet'}
              </Text>
            </Pressable>
          </>
        ) : null}
        <Pressable style={styles.completionBackButton} onPress={onReset}>
          <Ionicons name="chevron-back" size={20} color="#ffffff" />
          <Text style={styles.primaryButtonText}>Pratik sayfasına geri dön</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function PracticeScreen({
  accessToken,
  isDarkMode = false,
  fontScale = 'normal',
  highlightReadingToken = 0,
  onConsumeHighlightReading,
  onActivitySaved,
  onLevelChanged,
}: Readonly<PracticeScreenProps>) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const theme = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);
  const fontMultiplier = FONT_SCALE_MULTIPLIERS[fontScale];
  const [isReadingActive, setIsReadingActive] = useState(false);
  const readingSlideAnim = useRef(new Animated.Value(0)).current;
  const isClosingReadingRef = useRef(false);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const quizSlideAnim = useRef(new Animated.Value(0)).current;
  const isClosingQuizRef = useRef(false);
  const [session, setSession] = useState<PracticeSessionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [submittingActivity, setSubmittingActivity] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [reward, setReward] = useState<ActivityRewardResponse | null>(null);
  const [readingUsage, setReadingUsage] = useState<ReadingDailyUsage | null>(null);
  const [isReadingPremiumModalVisible, setIsReadingPremiumModalVisible] = useState(false);
  const [readingHighlightAnim] = useState(() => new Animated.Value(0));
  const readingPulseRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    let active = true;

    const loadReadingQuota = async () => {
      try {
        const response = await getReadingSession(accessToken);
        if (!active) {
          return;
        }

        setReadingUsage({
          dailyLimit: response.dailyLimit,
          dailyUsedCount: response.dailyUsedCount,
          dailyRemainingCount: response.dailyRemainingCount,
          isDailyLimitReached: response.isDailyLimitReached,
        });
      } catch {
        // Quota badge falls back silently if the session check fails.
      }
    };

    void loadReadingQuota();

    return () => {
      active = false;
    };
  }, [accessToken]);

  useEffect(() => {
    return () => {
      readingPulseRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!highlightReadingToken) {
      return;
    }

    onConsumeHighlightReading?.();
    readingPulseRef.current?.stop();
    readingHighlightAnim.setValue(0);

    const pulseAnimation = Animated.sequence([
      Animated.delay(140),
      Animated.timing(readingHighlightAnim, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.delay(220),
      Animated.timing(readingHighlightAnim, {
        toValue: 0.35,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(readingHighlightAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.delay(220),
      Animated.timing(readingHighlightAnim, {
        toValue: 0,
        duration: 420,
        useNativeDriver: true,
      }),
    ]);

    readingPulseRef.current = pulseAnimation;
    pulseAnimation.start();
  }, [highlightReadingToken, onConsumeHighlightReading, readingHighlightAnim]);

  const currentQuestion = session?.questions[questionIndex] ?? null;
  const isSessionFinished = !!session && questionIndex >= session.questions.length;

  const correctChoice = useMemo(() => {
    if (!currentQuestion) {
      return null;
    }

    return currentQuestion.choices.find((choice) => choice.id === currentQuestion.correctChoiceId) ?? null;
  }, [currentQuestion]);

  const closeQuizOverlay = useCallback(
    (clearError = true) => {
      if (isClosingQuizRef.current) {
        return;
      }

      isClosingQuizRef.current = true;
      Animated.timing(quizSlideAnim, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        isClosingQuizRef.current = false;
        if (finished) {
          setIsQuizOpen(false);
          setSession(null);
          setQuestionIndex(0);
          setSelectedChoiceId(null);
          setCorrectCount(0);
          setActivityError('');
          setReward(null);
          if (clearError) {
            setError('');
          }
        }
      });
    },
    [quizSlideAnim]
  );

  const startPractice = async (mode: PracticeMode) => {
    try {
      isClosingQuizRef.current = false;
      quizSlideAnim.stopAnimation();
      quizSlideAnim.setValue(0);
      setIsQuizOpen(true);
      setLoading(true);
      setError('');
      setSession(null);
      setQuestionIndex(0);
      setSelectedChoiceId(null);
      setCorrectCount(0);
      setActivityError('');
      setReward(null);

      requestAnimationFrame(() => {
        Animated.spring(quizSlideAnim, {
          toValue: 1,
          useNativeDriver: true,
          damping: 24,
          stiffness: 220,
          mass: 0.9,
        }).start();
      });

      const response = await getPracticeSession(accessToken, mode);
      setSession(response);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Pratik yüklenemedi.');
      closeQuizOverlay(false);
    } finally {
      setLoading(false);
    }
  };

  const resetPractice = useCallback(() => {
    closeQuizOverlay(true);
  }, [closeQuizOverlay]);

  const handleBackPress = useCallback(() => {
    resetPractice();
    return true;
  }, [resetPractice]);

  useAndroidBackHandler(handleBackPress, isQuizOpen);

  const handleChoicePress = (choiceId: string) => {
    if (!currentQuestion || selectedChoiceId) {
      return;
    }

    setSelectedChoiceId(choiceId);
    if (choiceId === currentQuestion.correctChoiceId) {
      setCorrectCount((value) => value + 1);
    }
  };

  const submitPracticeActivity = async (attemptCount: number, finalCorrectCount: number) => {
    try {
      setSubmittingActivity(true);
      setActivityError('');
      const response = await savePracticeActivity(accessToken, {
        attemptCount,
        correctCount: finalCorrectCount,
      });
      setReward(response);
      onActivitySaved?.();
    } catch (requestError) {
      setActivityError(
        requestError instanceof Error ? requestError.message : 'Pratik aktivitesi kaydedilemedi.'
      );
    } finally {
      setSubmittingActivity(false);
    }
  };

  const handleNextQuestion = async () => {
    if (!session || submittingActivity) {
      return;
    }

    if (questionIndex + 1 >= session.questions.length) {
      await submitPracticeActivity(session.questions.length, correctCount);
    }

    setSelectedChoiceId(null);
    setQuestionIndex((value) => value + 1);
  };

  const openReadingSession = useCallback(() => {
    isClosingReadingRef.current = false;
    readingSlideAnim.stopAnimation();
    readingSlideAnim.setValue(0);
    setIsReadingActive(true);
    requestAnimationFrame(() => {
      Animated.spring(readingSlideAnim, {
        toValue: 1,
        useNativeDriver: true,
        damping: 24,
        stiffness: 220,
        mass: 0.9,
      }).start();
    });
  }, [readingSlideAnim]);

  const closeReadingSession = useCallback(() => {
    if (isClosingReadingRef.current) {
      return;
    }

    isClosingReadingRef.current = true;
    Animated.timing(readingSlideAnim, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      isClosingReadingRef.current = false;
      if (finished) {
        setIsReadingActive(false);
      }
    });
  }, [readingSlideAnim]);

  const combinedOverlayProgress = Animated.add(readingSlideAnim, quizSlideAnim);
  const readingTranslateX = readingSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [screenWidth, 0],
  });
  const quizTranslateX = quizSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [screenWidth, 0],
  });
  const menuTranslateX = combinedOverlayProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -screenWidth * 0.14],
    extrapolate: 'clamp',
  });
  const menuOpacity = combinedOverlayProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.84],
    extrapolate: 'clamp',
  });

  const renderQuizOverlayContent = () => {
    if (loading || !session) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={[styles.stateTitle, { color: theme.text }]}>Pratik hazırlanıyor...</Text>
          <Text style={[styles.stateSubtitle, { color: theme.muted }]}>Sorular senin için oluşturuluyor.</Text>
        </View>
      );
    }

    if (session.questions.length === 0) {
      return (
        <ScrollView
          contentContainerStyle={[
            styles.emptyStateContent,
            { paddingTop: insets.top + 32 },
          ]}
          showsVerticalScrollIndicator={false}>
          <View style={[styles.emptyStateCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.emptyStateIcon, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="hourglass-outline" size={34} color={theme.accent} />
            </View>
            <Text style={[styles.stateTitle, { color: theme.text }]}>Bu bölüm için soru bulunamadı</Text>
            <Text style={[styles.emptyStateSubtitle, { color: theme.muted }]}>{session.description}</Text>
            <Pressable style={styles.primaryButton} onPress={resetPractice}>
              <Text style={styles.primaryButtonText}>Seçeneklere dön</Text>
            </Pressable>
          </View>
        </ScrollView>
      );
    }

    if (isSessionFinished) {
      return (
        <QuizCompletedView
          title={session.title}
          totalQuestions={session.questions.length}
          correctCount={correctCount}
          reward={reward}
          activityError={activityError}
          submittingActivity={submittingActivity}
          theme={theme}
          onRetrySubmit={() => void submitPracticeActivity(session.questions.length, correctCount)}
          onReset={resetPractice}
        />
      );
    }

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
            <BackButton onPress={resetPractice} isDarkMode={isDarkMode} label="Pratik" />
          </View>
          <Text style={[styles.sessionHeaderTitle, { color: theme.text }]} numberOfLines={1}>
            Soru {questionIndex + 1} / {session.questions.length}
          </Text>
          <View style={styles.sessionHeaderSide} />
        </View>

        <ScrollView
          contentContainerStyle={styles.sessionContent}
          showsVerticalScrollIndicator={false}>
          <View style={styles.heroHeader}>
            <Text style={[styles.heroLabel, { color: theme.accent }]}>{session.title}</Text>
            <Text style={[styles.heroTitle, { color: theme.text, fontSize: 28 * fontMultiplier }]}>
              Soru {questionIndex + 1} / {session.questions.length}
            </Text>
            <Text style={[styles.heroText, { color: theme.muted, fontSize: 15 * fontMultiplier }]}>
              {session.description}
            </Text>
          </View>

          {currentQuestion ? (
            <View style={[styles.questionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.questionInstruction, { color: theme.accent, fontSize: 15 * fontMultiplier }]}>
                {currentQuestion.instruction}
              </Text>
              <Text style={[styles.questionPrompt, { color: theme.text, fontSize: 28 * fontMultiplier }]}>
                {currentQuestion.prompt}
              </Text>
            </View>
          ) : null}

          <View style={styles.choiceList}>
            {currentQuestion?.choices.map((choice) => {
              const isSelected = selectedChoiceId === choice.id;
              const isCorrect = currentQuestion.correctChoiceId === choice.id;
              const hasSelection = Boolean(selectedChoiceId);
              const choiceStyles = getChoiceCardStyles(hasSelection, isCorrect, isSelected, theme);
              const isHighlightedChoice = hasSelection && (isCorrect || isSelected);

              return (
                <Pressable
                  key={choice.id}
                  style={[styles.choiceCard, ...choiceStyles]}
                  onPress={() => handleChoicePress(choice.id)}
                  disabled={hasSelection}>
                  <Text
                    style={[
                      styles.choiceText,
                      { color: isHighlightedChoice ? '#1f2937' : theme.text },
                    ]}>
                    {choice.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {selectedChoiceId ? (
            <View style={[styles.feedbackCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.feedbackTitle, { color: theme.text }]}>
                {selectedChoiceId === currentQuestion?.correctChoiceId ? 'Doğru cevap' : 'Yanlış cevap'}
              </Text>
              {selectedChoiceId !== currentQuestion?.correctChoiceId && correctChoice ? (
                <Text style={[styles.feedbackText, { color: theme.muted }]}>Doğru cevap: {correctChoice.text}</Text>
              ) : (
                <Text style={[styles.feedbackText, { color: theme.muted }]}>Harika, doğru seçeneği buldun.</Text>
              )}

              <Pressable
                style={[styles.primaryButton, submittingActivity ? styles.buttonDisabled : null]}
                onPress={() => void handleNextQuestion()}
                disabled={submittingActivity}>
                <Text style={styles.primaryButtonText}>
                  {getNextQuestionButtonLabel(
                    submittingActivity,
                    questionIndex,
                    session.questions.length
                  )}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </View>
    );
  };

  const defaultReadingQuotaColor = isDarkMode ? theme.accent : '#4338ca';

  return (
    <View style={styles.screen}>
      <Animated.View
        style={[
          styles.screen,
          isReadingActive || isQuizOpen
            ? {
                opacity: menuOpacity,
                transform: [{ translateX: menuTranslateX }],
              }
            : null,
        ]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
          showsVerticalScrollIndicator={false}>
        <View style={styles.heroHeader}>
          <Text style={[styles.heroLabel, { color: theme.accent }]}>Pratik</Text>
          <Text style={[styles.heroTitle, { color: theme.text, fontSize: 28 * fontMultiplier }]}>
            Ne çalışmak istiyorsun?
          </Text>
          <Text style={[styles.heroText, { color: theme.muted, fontSize: 15 * fontMultiplier }]}>
            Anlık tekrar için hazırlanan dört seçenekli sorularla hızlı pratik yapabilirsin.
          </Text>
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <View style={styles.optionList}>
          <Animated.View
            style={[
              styles.readingCardAnimatedWrap,
              {
                transform: [
                  {
                    scale: readingHighlightAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.022],
                    }),
                  },
                ],
              },
            ]}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.readingHighlightHalo,
                {
                  opacity: readingHighlightAnim,
                },
              ]}
            />
            <Pressable
              style={[
                styles.optionCard,
                styles.readingOptionCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
              onPress={() => {
                setError('');
                if (readingUsage?.isDailyLimitReached) {
                  setIsReadingPremiumModalVisible(true);
                  return;
                }
                openReadingSession();
              }}>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.readingHighlightOverlay,
                  {
                    opacity: readingHighlightAnim,
                    backgroundColor: isDarkMode
                      ? 'rgba(129, 140, 248, 0.24)'
                      : 'rgba(99, 102, 241, 0.16)',
                    borderColor: isDarkMode ? '#818cf8' : '#4f46e5',
                  },
                ]}
              />
              <View
                style={[
                  styles.optionAccent,
                  { backgroundColor: readingUsage?.isDailyLimitReached ? '#d97706' : '#4f46e5' },
                ]}
              />
              <View style={styles.optionContentRow}>
                <View style={styles.optionCopy}>
                  <Text style={[styles.optionTitle, { color: theme.text }]}>
                    Okuma Pratiği
                  </Text>
                  <Text style={[styles.optionDescription, { color: theme.muted }]}>
                    {readingUsage?.isDailyLimitReached
                      ? `Günlük ${readingUsage.dailyLimit} cümlelik okuma sınırın doldu. Daha fazlası için Premium'a yükselt.`
                      : 'Mevcut seviyene uygun 15 cümlelik desteyle sınav stresi olmadan okuma yap ve çevirileri incele.'}
                  </Text>
                  <Text
                    style={[
                      styles.readingQuotaBadgeText,
                      {
                        color: readingUsage?.isDailyLimitReached
                          ? '#d97706'
                          : defaultReadingQuotaColor,
                      },
                    ]}>
                    {getReadingQuotaBadgeText(readingUsage)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.optionArrow,
                    { backgroundColor: readingUsage?.isDailyLimitReached ? '#d97706' : '#4f46e5' },
                  ]}>
                  <Ionicons
                    name={readingUsage?.isDailyLimitReached ? 'lock-closed' : 'book-outline'}
                    size={21}
                    color="#ffffff"
                  />
                </View>
              </View>
            </Pressable>
          </Animated.View>

          {practiceOptions.map((option) => (
            <Pressable
              key={option.mode}
              style={[
                styles.optionCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
              onPress={() => void startPractice(option.mode)}>
              <View
                style={[
                  styles.optionAccent,
                  { backgroundColor: option.accentColor },
                ]}
              />
              <View style={styles.optionContentRow}>
                <View style={styles.optionCopy}>
                  <Text style={[styles.optionTitle, { color: theme.text }]}>{option.title}</Text>
                  <Text style={[styles.optionDescription, { color: theme.muted }]}>
                    {option.description}
                  </Text>
                </View>
                <View style={[styles.optionArrow, { backgroundColor: option.accentColor }]}>
                  <Ionicons name="arrow-forward" size={21} color="#ffffff" />
                </View>
              </View>
            </Pressable>
          ))}
        </View>

        <PremiumNoticeModal
          visible={isReadingPremiumModalVisible}
          title="Günlük okuma sınırı doldu"
          message={`Okuma pratiğinde günde en fazla ${readingUsage?.dailyLimit ?? 15} cümle ücretsizdir. Daha fazla okuma pratiği için Premium'a yükseltmelisin.`}
          theme={theme}
          onClose={() => setIsReadingPremiumModalVisible(false)}
        />
          </ScrollView>
        </Animated.View>

        {isReadingActive ? (
          <Animated.View
            style={[
              styles.readingOverlay,
              {
                backgroundColor: theme.background,
                transform: [{ translateX: readingTranslateX }],
              },
            ]}>
            <ReadingPracticeSession
              accessToken={accessToken}
              isDarkMode={isDarkMode}
              fontScale={fontScale}
              onBack={closeReadingSession}
              onActivitySaved={onActivitySaved}
              onLevelChanged={onLevelChanged}
              onUsageChange={setReadingUsage}
            />
          </Animated.View>
        ) : null}

        {isQuizOpen ? (
          <Animated.View
            style={[
              styles.readingOverlay,
              {
                backgroundColor: theme.background,
                transform: [{ translateX: quizTranslateX }],
              },
            ]}>
            {renderQuizOverlayContent()}
          </Animated.View>
        ) : null}
      </View>
    );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  readingOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
  },
  sessionHeader: {
    paddingHorizontal: 16,
    paddingBottom: 6,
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
  sessionHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
  },
  sessionContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 108,
    gap: 11,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 108,
    gap: 16,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  retrySaveButton: {
    width: '100%',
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
  stateTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#1f2937',
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 16,
    lineHeight: 24,
    color: '#64748b',
    textAlign: 'center',
  },
  emptyStateContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 32,
  },
  emptyStateCard: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 14,
    paddingHorizontal: 22,
    paddingVertical: 26,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e6edf6',
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 12 },
      opacity: 0.12,
      radius: 18,
      elevation: 4,
    }),
  },
  emptyStateIcon: {
    width: 64,
    height: 64,
    borderRadius: 14,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eff6ff',
  },
  emptyStateSubtitle: {
    fontSize: 15,
    lineHeight: 23,
    color: '#475569',
    textAlign: 'left',
  },
  completionCard: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
    paddingVertical: 28,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e6edf6',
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
  completionScoreBadge: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  completionScoreText: {
    color: '#15803d',
    fontSize: 14,
    fontWeight: '800',
  },
  completionBackButton: {
    width: '100%',
    height: 54,
    marginTop: 4,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  heroHeader: {
    paddingHorizontal: 2,
    paddingTop: 4,
    paddingBottom: 4,
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.1,
  },
  heroTitle: {
    marginTop: 6,
    fontSize: 28,
    fontWeight: '900',
  },
  heroText: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 22,
  },
  optionList: {
    gap: 14,
  },
  readingCardAnimatedWrap: {
    position: 'relative',
  },
  readingHighlightHalo: {
    position: 'absolute',
    top: -4,
    right: -4,
    bottom: -4,
    left: -4,
    borderRadius: 16,
    backgroundColor: 'rgba(99, 102, 241, 0.22)',
  },
  readingOptionCard: {
    overflow: 'hidden',
  },
  readingHighlightOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 14,
    borderWidth: 2.5,
  },
  optionCard: {
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    ...createShadowStyle({
      color: '#b5c5df',
      offset: { width: 0, height: 10 },
      opacity: 0.08,
      radius: 18,
      elevation: 3,
    }),
  },
  optionAccent: {
    width: 54,
    height: 6,
    borderRadius: 999,
    marginBottom: 12,
  },
  optionContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  optionCopy: {
    flex: 1,
  },
  optionArrow: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  optionDescription: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    opacity: 0.88,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  questionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#e6edf6',
    gap: 6,
  },
  questionInstruction: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563eb',
  },
  questionPrompt: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: '#1f2937',
  },
  choiceList: {
    gap: 8,
  },
  choiceCard: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  choiceCardDefault: {
    backgroundColor: '#ffffff',
    borderColor: '#e6edf6',
  },
  choiceCardCorrect: {
    backgroundColor: '#dcfce7',
    borderColor: '#16a34a',
  },
  choiceCardWrong: {
    backgroundColor: '#fee2e2',
    borderColor: '#dc2626',
  },
  choiceCardDisabled: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    opacity: 0.72,
  },
  choiceText: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
    color: '#1f2937',
  },
  feedbackCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: '#e6edf6',
    gap: 8,
  },
  feedbackTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1f2937',
  },
  feedbackText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#64748b',
  },
  primaryButton: {
    height: 54,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  readingQuotaBadgeText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '800',
  },
});
