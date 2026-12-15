import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { saveTestResults } from '@/src/api/auth';
import { BackButton } from '@/src/components/BackButton';
import { StudyCompletionCelebration } from '@/src/components/StudyCompletionCelebration';
import { getAppTheme } from '@/src/theme';
import { ActivityRewardResponse, DailyWordCard, WordTestResultItem } from '@/src/types/auth';
import { createShadowStyle } from '@/src/utils/platformStyles';
import { speakText, stopSpeech } from '@/src/utils/speech';

type DailyWordStudyScreenProps = {
  accessToken: string;
  words: DailyWordCard[];
  dueReviewCount?: number;
  isDarkMode?: boolean;
  isTutorialMode?: boolean;
  initialCurrentIndex?: number;
  initialResults?: WordTestResultItem[];
  loading?: boolean;
  error?: string;
  onProgressChange?: (progress: {
    currentIndex: number;
    results: WordTestResultItem[];
  }) => void;
  onComplete?: () => void;
  onSkipTutorial?: () => void;
  onFinishTutorial?: (startRealStudy?: boolean) => void;
  onBack: () => void;
};

type SentenceSegment = {
  text: string;
  isTargetWord: boolean;
};

type DecisionLabel = 'BİLİYORUM' | 'BİLMİYORUM' | 'SONRAKİ' | '';

function getFitFontSize(
  charCount: number,
  baseSize: number,
  maxCharsAtBase: number,
  minSize: number
) {
  if (charCount <= maxCharsAtBase) {
    return baseSize;
  }

  return Math.max(minSize, Math.round(baseSize * (maxCharsAtBase / charCount) * 1.1));
}

function getLongestTokenLength(text: string) {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return 0;
  }

  return Math.max(...tokens.map((token) => token.length));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function getSentenceSegments(sentence: string, targetWord: string): SentenceSegment[] {
  const normalizedTarget = targetWord.trim();
  if (!sentence || !normalizedTarget) {
    return [{ text: sentence, isTargetWord: false }];
  }

  const matcher = new RegExp(
    `(^|[^A-Za-z0-9])(${escapeRegExp(normalizedTarget)})(?=$|[^A-Za-z0-9])`,
    'gi'
  );
  const segments: SentenceSegment[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = matcher.exec(sentence)) !== null) {
    const leadingBoundary = match[1] ?? '';
    const matchedWord = match[2];
    const wordStart = match.index + leadingBoundary.length;

    if (wordStart > cursor) {
      segments.push({ text: sentence.slice(cursor, wordStart), isTargetWord: false });
    }

    segments.push({ text: matchedWord, isTargetWord: true });
    cursor = wordStart + matchedWord.length;
    matcher.lastIndex = cursor;
  }

  if (cursor < sentence.length) {
    segments.push({ text: sentence.slice(cursor), isTargetWord: false });
  }

  return segments.length > 0 ? segments : [{ text: sentence, isTargetWord: false }];
}

const { width: screenWidth } = Dimensions.get('window');
const answerSwipeThreshold = screenWidth * 0.2;
const velocityThreshold = 0.28;
const cardExitDistance = screenWidth * 1.18;

function resolveDecisionLabel(
  isFlipped: boolean,
  known: boolean,
  badgeLabel?: DecisionLabel
): DecisionLabel {
  if (badgeLabel) {
    return badgeLabel;
  }
  if (isFlipped) {
    return 'SONRAKİ';
  }
  return known ? 'BİLİYORUM' : 'BİLMİYORUM';
}

function getDecisionBadgeStyle(label: DecisionLabel) {
  if (label === 'BİLİYORUM') {
    return styles.knownBadge;
  }
  return label === 'SONRAKİ' ? styles.nextBadge : styles.unknownBadge;
}

function getPreviousButtonOpacity(canGoPrevious: boolean, pressed: boolean): number {
  if (!canGoPrevious) {
    return 0.5;
  }
  return pressed ? 0.8 : 1;
}

type StudyStatusViewProps = {
  loading: boolean;
  error: string;
  isEmpty: boolean;
  theme: ReturnType<typeof getAppTheme>;
};

function StudyStatusView({ loading, error, isEmpty, theme }: Readonly<StudyStatusViewProps>) {
  if (loading) {
    return (
      <View style={styles.centerState}>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Kelimeler yükleniyor...</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
          Çalışma kartların hazırlanıyor.
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerState}>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Günlük kelimeler yüklenemedi</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>{error}</Text>
      </View>
    );
  }

  if (isEmpty) {
    return (
      <View style={styles.centerState}>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Bugün için kelime bulunamadı</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
          Daha sonra tekrar deneyebilirsin.
        </Text>
      </View>
    );
  }

  return null;
}

type TutorialCompletedCardProps = {
  theme: ReturnType<typeof getAppTheme>;
  onFinishTutorial?: (startRealStudy: boolean) => void;
};

function TutorialCompletedCard({ theme, onFinishTutorial }: Readonly<TutorialCompletedCardProps>) {
  return (
    <View style={styles.centerState}>
      <View
        style={[
          styles.tutorialCompleteCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}>
        <View style={[styles.tutorialCompleteIcon, { backgroundColor: theme.accentSoft }]}>
          <Ionicons name="checkmark-done" size={38} color={theme.accent} />
        </View>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Rehber tamamlandı!</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
          Uygulamayı ve kart kaydırma akışını öğrendin. Bu örnek kartlar gerçek ilerlemeni
          etkilemedi. Artık hazırsın!
        </Text>
        <Pressable
          style={[styles.tutorialPrimaryButton, { backgroundColor: theme.accent }]}
          onPress={() => onFinishTutorial?.(false)}>
          <Text style={styles.tutorialPrimaryButtonText}>Anasayfaya dön</Text>
        </Pressable>
        <Pressable
          style={[
            styles.tutorialSecondaryButton,
            { backgroundColor: theme.surfaceSoft, borderColor: theme.border },
          ]}
          onPress={() => onFinishTutorial?.(true)}>
          <Text style={[styles.tutorialSecondaryButtonText, { color: theme.accent }]}>
            İlk gerçek çalışmaya başla
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function getSwipeMoveDecisionLabel(dx: number, isFlipped: boolean): DecisionLabel {
  if (isFlipped) {
    return Math.abs(dx) > 20 ? 'SONRAKİ' : '';
  }
  if (dx > 20) {
    return 'BİLİYORUM';
  }
  return dx < -20 ? 'BİLMİYORUM' : '';
}

type SwipeReleaseAction =
  | { type: 'know' }
  | { type: 'flip' }
  | { type: 'advance'; direction: 1 | -1 }
  | { type: 'reset' };

function resolveSwipeReleaseAction(
  dx: number,
  vx: number,
  isFlipped: boolean
): SwipeReleaseAction {
  if (isFlipped) {
    const shouldAdvance =
      Math.abs(dx) > answerSwipeThreshold ||
      (Math.abs(dx) > 16 && Math.abs(vx) > velocityThreshold);
    return shouldAdvance ? { type: 'advance', direction: dx >= 0 ? 1 : -1 } : { type: 'reset' };
  }

  const shouldKnow = dx > answerSwipeThreshold || (dx > 16 && vx > velocityThreshold);
  if (shouldKnow) {
    return { type: 'know' };
  }

  const shouldNotKnow = dx < -answerSwipeThreshold || (dx < -16 && vx < -velocityThreshold);
  return shouldNotKnow ? { type: 'flip' } : { type: 'reset' };
}

type StudyKeyAction = 'right-know' | 'right-next' | 'left-flip' | 'left-next' | null;

function resolveStudyKeyAction(event: KeyboardEvent, isFlipped: boolean): StudyKeyAction {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
    return null;
  }
  if (event.key === 'ArrowRight') {
    return isFlipped ? 'right-next' : 'right-know';
  }
  if (event.key === 'ArrowLeft') {
    return isFlipped ? 'left-next' : 'left-flip';
  }
  return null;
}

type StudyTopHeaderProps = {
  topInset: number;
  isTutorialMode: boolean;
  isFinished: boolean;
  isDarkMode: boolean;
  theme: ReturnType<typeof getAppTheme>;
  onBack: () => void;
  onSkipTutorial?: () => void;
};

function StudyTopHeader({
  topInset,
  isTutorialMode,
  isFinished,
  isDarkMode,
  theme,
  onBack,
  onSkipTutorial,
}: Readonly<StudyTopHeaderProps>) {
  return (
    <View style={[styles.header, { paddingTop: topInset + 8, minHeight: 56 + topInset + 8 }]}>
      <View style={styles.headerSide}>
        <BackButton
          onPress={isTutorialMode && onSkipTutorial ? onSkipTutorial : onBack}
          isDarkMode={isDarkMode}
        />
      </View>
      <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
        {isTutorialMode ? 'Kart Rehberi' : 'Günlük kartlar'}
      </Text>
      <View style={[styles.headerSide, styles.headerSideRight]}>
        {isTutorialMode && !isFinished && onSkipTutorial ? (
          <Pressable
            accessibilityRole="button"
            onPress={onSkipTutorial}
            hitSlop={10}
            style={styles.headerSkipButton}>
            <Text style={[styles.headerSkipText, { color: theme.muted }]}>Atla</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

type StudyPreviousButtonProps = {
  canGoPrevious: boolean;
  theme: ReturnType<typeof getAppTheme>;
  onPress: () => void;
};

function StudyPreviousButton({ canGoPrevious, theme, onPress }: Readonly<StudyPreviousButtonProps>) {
  return (
    <View style={styles.bottomActions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Önceki karta dön"
        disabled={!canGoPrevious}
        onPress={onPress}
        style={({ pressed }) => [
          styles.previousButton,
          {
            backgroundColor: canGoPrevious ? theme.surface : theme.disabled,
            borderColor: theme.border,
            opacity: getPreviousButtonOpacity(canGoPrevious, pressed),
          },
        ]}>
        <Ionicons
          name="arrow-undo-outline"
          size={18}
          color={canGoPrevious ? theme.text : theme.subtle}
        />
        <Text
          style={[
            styles.previousButtonText,
            { color: canGoPrevious ? theme.text : theme.subtle },
          ]}>
          Önceki karta dön
        </Text>
      </Pressable>
    </View>
  );
}

function dispatchStudyKeyAction(
  action: Exclude<StudyKeyAction, null>,
  goNext: (known: boolean, exitDirection?: 1 | -1, currentX?: number, badgeLabel?: DecisionLabel) => void,
  animateFlip: () => void
) {
  if (action === 'right-know') {
    goNext(true, 1);
  } else if (action === 'right-next') {
    goNext(false, 1);
  } else if (action === 'left-flip') {
    animateFlip();
  } else {
    goNext(false, -1, 0, 'SONRAKİ');
  }
}

function dispatchSwipeReleaseAction(
  action: SwipeReleaseAction,
  dx: number,
  goNext: (known: boolean, exitDirection?: 1 | -1, currentX?: number, badgeLabel?: DecisionLabel) => void,
  animateFlip: () => void,
  springCardToCenter: () => void
) {
  if (action.type === 'know') {
    goNext(true, 1, dx);
  } else if (action.type === 'flip') {
    animateFlip();
  } else if (action.type === 'advance') {
    goNext(false, action.direction, dx, 'SONRAKİ');
  } else {
    springCardToCenter();
  }
}

type StudyCardBackScrollProps = {
  wordId: number;
  engWordName: string;
  turWordName: string;
  sampleEnglish: string;
  sampleTurkishText: string;
  sampleSentenceSegments: { text: string; isTargetWord: boolean }[];
  sampleEnglishFontSize: number;
  sampleTurkishFontSize: number;
  backEnglishFontSize: number;
  backTurkishFontSize: number;
  isSingleTurkishWord: boolean;
  theme: ReturnType<typeof getAppTheme>;
};

function StudyCardBackScroll({
  wordId,
  engWordName,
  turWordName,
  sampleEnglish,
  sampleTurkishText,
  sampleSentenceSegments,
  sampleEnglishFontSize,
  sampleTurkishFontSize,
  backEnglishFontSize,
  backTurkishFontSize,
  isSingleTurkishWord,
  theme,
}: Readonly<StudyCardBackScrollProps>) {
  return (
    <ScrollView
      style={styles.backScroll}
      contentContainerStyle={styles.backFace}
      showsVerticalScrollIndicator={false}>
      <View style={styles.backSection}>
        <View style={styles.audioRow}>
          <Pressable
            style={styles.speakerButtonSmall}
            onPress={() => speakText(sampleEnglish, 'en-US')}>
            <Ionicons name="volume-medium-outline" size={36} color={theme.accent} />
          </Pressable>
          <Text
            style={[
              styles.sampleEnglish,
              { color: theme.text, fontSize: sampleEnglishFontSize },
            ]}>
            {sampleSentenceSegments.map((segment, index) => (
              <Text
                key={`${wordId}-${index}`}
                style={segment.isTargetWord ? styles.sampleTargetWord : undefined}>
                {segment.text}
              </Text>
            ))}
          </Text>
        </View>
        <Text
          style={[
            styles.sampleTurkish,
            { color: theme.textSoft, fontSize: sampleTurkishFontSize },
          ]}>
          {sampleTurkishText}
        </Text>
      </View>

      <View style={[styles.separator, { backgroundColor: theme.divider }]} />

      <View style={styles.backSection}>
        <View style={styles.audioRow}>
          <Pressable
            style={styles.speakerButtonSmall}
            onPress={() => speakText(engWordName, 'en-US')}>
            <Ionicons name="volume-medium-outline" size={36} color={theme.accent} />
          </Pressable>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.45}
            style={[
              styles.wordEnglish,
              { color: theme.text, fontSize: backEnglishFontSize },
            ]}>
            {engWordName}
          </Text>
        </View>
        <Text
          numberOfLines={isSingleTurkishWord ? 1 : undefined}
          adjustsFontSizeToFit={isSingleTurkishWord}
          minimumFontScale={0.45}
          style={[
            styles.wordTurkish,
            { color: theme.textSoft, fontSize: backTurkishFontSize },
          ]}>
          {turWordName}
        </Text>
      </View>
    </ScrollView>
  );
}

function getWordCardMetrics(currentWord: DailyWordCard | undefined) {
  const currentSample = currentWord?.wordSamples?.[0];
  const sampleSentence = currentSample?.engSamples ?? 'Örnek cümle yok';
  const sampleTurkishText = currentSample?.turSamples ?? 'Örnek cümle henüz eklenmemiş';
  const engWordTrimmed = currentWord?.engWordName.trim() ?? '';
  const turWordTrimmed = currentWord?.turWordName.trim() ?? '';
  const isSingleTurkishWord = !turWordTrimmed.includes(' ');
  const backTurkishFontSize = isSingleTurkishWord
    ? getFitFontSize(turWordTrimmed.length, 30, 10, 16)
    : getFitFontSize(getLongestTokenLength(turWordTrimmed), 30, 10, 18);
  const sampleSentenceSegments = currentWord
    ? getSentenceSegments(sampleSentence, currentWord.engWordName)
    : [{ text: sampleSentence, isTargetWord: false }];

  return {
    currentSample,
    sampleTurkishText,
    isSingleTurkishWord,
    frontWordFontSize: getFitFontSize(engWordTrimmed.length, 42, 9, 20),
    backEnglishFontSize: getFitFontSize(engWordTrimmed.length, 32, 7, 16),
    backTurkishFontSize,
    sampleEnglishFontSize: getFitFontSize(getLongestTokenLength(sampleSentence), 26, 11, 17),
    sampleTurkishFontSize: getFitFontSize(getLongestTokenLength(sampleTurkishText), 26, 13, 17),
    sampleSentenceSegments,
  };
}

type StudyFinishedSectionProps = {
  isFinished: boolean;
  isTutorialMode: boolean;
  theme: ReturnType<typeof getAppTheme>;
  totalCards: number;
  knownCount: number;
  newWordsCount: number;
  reviewWordsCount: number;
  submittingResults: boolean;
  submitError: string;
  reward: ActivityRewardResponse | null;
  onFinishTutorial?: (startRealStudy: boolean) => void;
  onRetrySubmit: () => void;
  onBack: () => void;
};

function StudyFinishedSection({
  isFinished,
  isTutorialMode,
  theme,
  totalCards,
  knownCount,
  newWordsCount,
  reviewWordsCount,
  submittingResults,
  submitError,
  reward,
  onFinishTutorial,
  onRetrySubmit,
  onBack,
}: Readonly<StudyFinishedSectionProps>) {
  if (!isFinished) {
    return null;
  }

  if (isTutorialMode) {
    return <TutorialCompletedCard theme={theme} onFinishTutorial={onFinishTutorial} />;
  }

  return (
    <StudyCompletionCelebration
      theme={theme}
      totalCards={totalCards}
      knownCount={knownCount}
      newWordsCount={newWordsCount}
      reviewWordsCount={reviewWordsCount}
      submittingResults={submittingResults}
      submitError={submitError}
      reward={reward}
      onRetrySubmit={onRetrySubmit}
      onBack={onBack}
    />
  );
}

function getStudyProgressLabel(isTutorialMode: boolean, currentIndex: number, total: number): string {
  const prefix = isTutorialMode ? 'Örnek Kart ' : '';
  return `${prefix}${currentIndex + 1} / ${total}`;
}

function getStudyHintText(isFlipped: boolean): string {
  return isFlipped
    ? 'Cevabı inceledikten sonra kartı kaydırarak devam et.'
    : 'Sağa: biliyorum ve geç · Sola: bilmiyorum ve cevabı gör.';
}

export function DailyWordStudyScreen({
  accessToken,
  words,
  dueReviewCount = 0,
  isDarkMode = false,
  isTutorialMode = false,
  initialCurrentIndex = 0,
  initialResults = [],
  loading = false,
  error = '',
  onProgressChange,
  onComplete,
  onSkipTutorial,
  onFinishTutorial,
  onBack,
}: Readonly<DailyWordStudyScreenProps>) {
  const insets = useSafeAreaInsets();
  const theme = getAppTheme(isDarkMode);
  const [currentIndex, setCurrentIndex] = useState(initialCurrentIndex);
  const [isFlipped, setIsFlipped] = useState(false);
  const [decisionLabel, setDecisionLabel] = useState<DecisionLabel>('');
  const [testResults, setTestResults] = useState<WordTestResultItem[]>(initialResults);
  const [submittingResults, setSubmittingResults] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [reward, setReward] = useState<ActivityRewardResponse | null>(null);

  const [swipeX] = useState(() => new Animated.Value(0));
  const [flipProgress] = useState(() => new Animated.Value(0));
  const [entryProgress] = useState(() => new Animated.Value(1));
  const [isAnimating, setIsAnimating] = useState(false);
  const hasSubmittedResults = useRef(false);
  const pendingEntryRef = useRef(false);

  const currentWord = words[currentIndex];
  const {
    currentSample,
    sampleTurkishText,
    isSingleTurkishWord,
    frontWordFontSize,
    backEnglishFontSize,
    backTurkishFontSize,
    sampleEnglishFontSize,
    sampleTurkishFontSize,
    sampleSentenceSegments,
  } = getWordCardMetrics(currentWord);
  const isFinished = !loading && words.length > 0 && currentIndex >= words.length;
  const knownCount = useMemo(
    () => testResults.filter((item) => item.isCorrect).length,
    [testResults]
  );
  const reviewWordsCount = Math.min(words.length, Math.max(0, dueReviewCount));
  const newWordsCount = Math.max(0, words.length - reviewWordsCount);

  const submitFinalResults = useCallback(
    async (resultsToSubmit: WordTestResultItem[]) => {
      try {
        setSubmittingResults(true);
        setSubmitError('');
        const response = await saveTestResults(accessToken, resultsToSubmit);
        setReward(response);
        onComplete?.();
      } catch (requestError) {
        hasSubmittedResults.current = false;
        setSubmitError(
          requestError instanceof Error
            ? requestError.message
            : 'Çalışma sonuçları gönderilemedi.'
        );
      } finally {
        setSubmittingResults(false);
      }
    },
    [accessToken, onComplete]
  );

  useEffect(() => {
    if (
      isTutorialMode ||
      !isFinished ||
      hasSubmittedResults.current ||
      testResults.length !== words.length ||
      words.length === 0
    ) {
      return;
    }

    hasSubmittedResults.current = true;
    void submitFinalResults(testResults);
  }, [isFinished, isTutorialMode, submitFinalResults, testResults, words.length]);

  useEffect(() => {
    if (isTutorialMode) {
      return;
    }

    onProgressChange?.({
      currentIndex,
      results: testResults,
    });
  }, [currentIndex, isTutorialMode, onProgressChange, testResults]);

  useEffect(() => () => {
    stopSpeech();
  }, []);

  const updateDecisionLabel = useCallback((nextLabel: DecisionLabel) => {
    setDecisionLabel((current) => (current === nextLabel ? current : nextLabel));
  }, []);

  const clearDecisionLabel = useCallback(() => {
    setDecisionLabel('');
  }, []);

  const springCardToCenter = useCallback(() => {
    Animated.spring(swipeX, {
      toValue: 0,
      useNativeDriver: true,
      friction: 7,
      tension: 68,
    }).start(() => {
      clearDecisionLabel();
      setIsAnimating(false);
    });
  }, [clearDecisionLabel, swipeX]);

  const animateFlip = useCallback(
    () => {
      if (isAnimating) {
        return;
      }

      setIsAnimating(true);
      clearDecisionLabel();

      Animated.parallel([
        Animated.timing(swipeX, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(flipProgress, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setIsFlipped(true);
        setIsAnimating(false);
      });
    },
    [clearDecisionLabel, flipProgress, isAnimating, swipeX]
  );

  const animateNextCardIn = useCallback(() => {
    requestAnimationFrame(() => {
      Animated.spring(entryProgress, {
        toValue: 1,
        useNativeDriver: true,
        friction: 8,
        tension: 66,
      }).start(() => {
        setIsAnimating(false);
      });
    });
  }, [entryProgress]);

  useLayoutEffect(() => {
    if (!pendingEntryRef.current) {
      return;
    }

    pendingEntryRef.current = false;
    swipeX.setValue(0);
    flipProgress.setValue(0);

    if (currentIndex >= words.length) {
      entryProgress.setValue(1);
      setIsAnimating(false);
      return;
    }

    entryProgress.setValue(0);
    animateNextCardIn();
  }, [animateNextCardIn, currentIndex, entryProgress, flipProgress, swipeX, words.length]);

  const canGoPrevious = currentIndex > 0 && !isAnimating;

  const goPrevious = useCallback(() => {
    if (currentIndex <= 0 || isAnimating) {
      return;
    }

    stopSpeech();
    setIsAnimating(true);
    pendingEntryRef.current = true;
    setIsFlipped(false);
    clearDecisionLabel();
    setTestResults((prev) => prev.slice(0, -1));
    setCurrentIndex((value) => Math.max(0, value - 1));
  }, [clearDecisionLabel, currentIndex, isAnimating]);

  const goNext = useCallback(
    (known: boolean, exitDirection?: 1 | -1, currentX = 0, badgeLabel?: DecisionLabel) => {
      if (!currentWord || isAnimating) {
        return;
      }

      stopSpeech();
      setIsAnimating(true);
      updateDecisionLabel(resolveDecisionLabel(isFlipped, known, badgeLabel));

      const direction = exitDirection ?? (known ? 1 : -1);
      const remainingDistance = Math.max(0, Math.abs(direction * cardExitDistance - currentX));
      const duration = Math.max(150, Math.min(260, (remainingDistance / cardExitDistance) * 240));

      Animated.timing(swipeX, {
        toValue: direction * cardExitDistance,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        pendingEntryRef.current = true;
        setIsFlipped(false);
        clearDecisionLabel();
        setTestResults((prev) => [
          ...prev,
          {
            wordId: currentWord.wordId,
            isCorrect: known,
          },
        ]);
        setCurrentIndex((value) => value + 1);
      });
    },
    [
      clearDecisionLabel,
      currentWord,
      isAnimating,
      isFlipped,
      swipeX,
      updateDecisionLabel,
    ]
  );

  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      loading ||
      Boolean(error) ||
      !currentWord ||
      isFinished
    ) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = resolveStudyKeyAction(event, isFlipped);
      if (!action) {
        return;
      }

      event.preventDefault();
      dispatchStudyKeyAction(action, goNext, animateFlip);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [animateFlip, currentWord, error, goNext, isFinished, isFlipped, loading]);

  const handleMoveShouldSetPanResponder = useCallback(
    (_: unknown, gestureState: { dx: number; dy: number }) => {
      if (isAnimating) {
        return false;
      }

      return (
        Math.abs(gestureState.dx) > 8 &&
        Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 0.85
      );
    },
    [isAnimating]
  );

  const handlePanResponderMove = useCallback(
    (_: unknown, gestureState: { dx: number }) => {
      if (isAnimating) {
        return;
      }

      swipeX.setValue(gestureState.dx);
      updateDecisionLabel(getSwipeMoveDecisionLabel(gestureState.dx, isFlipped));
    },
    [isAnimating, isFlipped, swipeX, updateDecisionLabel]
  );

  const handlePanResponderRelease = useCallback(
    (_: unknown, gestureState: { dx: number; vx: number }) => {
      if (isAnimating) {
        return;
      }

      const action = resolveSwipeReleaseAction(gestureState.dx, gestureState.vx, isFlipped);
      dispatchSwipeReleaseAction(action, gestureState.dx, goNext, animateFlip, springCardToCenter);
    },
    [animateFlip, goNext, isAnimating, isFlipped, springCardToCenter]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: handleMoveShouldSetPanResponder,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: handlePanResponderMove,
        onPanResponderRelease: handlePanResponderRelease,
        onPanResponderTerminate: springCardToCenter,
      }),
    [
      handleMoveShouldSetPanResponder,
      handlePanResponderMove,
      handlePanResponderRelease,
      springCardToCenter,
    ]
  );

  const cardRotate = swipeX.interpolate({
    inputRange: [-screenWidth, 0, screenWidth],
    outputRange: ['-11deg', '0deg', '11deg'],
    extrapolate: 'clamp',
  });

  const frontRotation = flipProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  const backRotation = flipProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['180deg', '360deg'],
  });

  const frontOpacity = flipProgress.interpolate({
    inputRange: [0, 0.49, 0.5, 1],
    outputRange: [1, 1, 0, 0],
  });

  const backOpacity = flipProgress.interpolate({
    inputRange: [0, 0.5, 0.51, 1],
    outputRange: [0, 0, 1, 1],
  });

  const nextCardScale = swipeX.interpolate({
    inputRange: [-screenWidth, 0, screenWidth],
    outputRange: [1, 0.96, 1],
    extrapolate: 'clamp',
  });

  const nextCardTranslateY = swipeX.interpolate({
    inputRange: [-screenWidth, 0, screenWidth],
    outputRange: [0, 14, 0],
    extrapolate: 'clamp',
  });

  const nextCardRotate = swipeX.interpolate({
    inputRange: [-screenWidth, 0, screenWidth],
    outputRange: ['0deg', '-3deg', '0deg'],
    extrapolate: 'clamp',
  });

  const entryTranslateY = entryProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [24, 0],
  });

  const entryScale = entryProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1],
  });

  const currentCardStyle = {
    transform: [
      { translateY: entryTranslateY },
      { translateX: swipeX },
      { rotate: cardRotate },
      { scale: entryScale },
    ],
  };

  const animatedBackCardStyle = {
    transform: [
      { translateY: nextCardTranslateY },
      { rotate: nextCardRotate },
      { scale: nextCardScale },
    ],
  };

  const frontFaceStyle = {
    opacity: frontOpacity,
    transform: [{ perspective: 1400 }, { rotateY: frontRotation }],
  };

  const backFaceStyle = {
    opacity: backOpacity,
    transform: [{ perspective: 1400 }, { rotateY: backRotation }],
  };

  const tutorialGuidance = useMemo(() => {
    if (!isTutorialMode || isFinished) {
      return null;
    }

    if (currentIndex === 0 && !isFlipped) {
      return {
        badge: 'ADIM 1 / 3 · SOLA KAYDIR',
        text: 'Bilmediğin bir kelimede kartı sola kaydırarak arka yüzdeki anlamı ve örnek cümleyi aç. Hoparlöre 2 kez basarsan 0.5x yavaş okur.',
      };
    }

    if (currentIndex === 0 && isFlipped) {
      return {
        badge: 'ADIM 2 / 3 · SIRADAKİ KART',
        text: 'Harika! Örnek cümleyi ve anlamı inceledikten sonra kartı sağa veya sola kaydırarak 2. örnek karta geç.',
      };
    }

    if (!isFlipped) {
      return {
        badge: 'ADIM 3 / 3 · SAĞA KAYDIR',
        text: 'Bildiğin kelimeleri sağa kaydırarak geçebilirsin. Yanlışlıkla kaydırırsan alttaki "Önceki karta dön" butonuyla geri alabilirsin. Şimdi sağa kaydır!',
      };
    }

    return {
      badge: 'ADIM 3 / 3 · TAMAMLA',
      text: 'Şimdi kartı herhangi bir yöne kaydırarak örnek kart denemesini tamamla.',
    };
  }, [currentIndex, isFinished, isFlipped, isTutorialMode]);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <StudyTopHeader
        topInset={insets.top}
        isTutorialMode={isTutorialMode}
        isFinished={isFinished}
        isDarkMode={isDarkMode}
        theme={theme}
        onBack={onBack}
        onSkipTutorial={onSkipTutorial}
      />

      <StudyStatusView
        loading={loading}
        error={error}
        isEmpty={words.length === 0}
        theme={theme}
      />

      <StudyFinishedSection
        isFinished={isFinished}
        isTutorialMode={isTutorialMode}
        theme={theme}
        totalCards={words.length}
        knownCount={knownCount}
        newWordsCount={newWordsCount}
        reviewWordsCount={reviewWordsCount}
        submittingResults={submittingResults}
        submitError={submitError}
        reward={reward}
        onFinishTutorial={onFinishTutorial}
        onRetrySubmit={() => {
          hasSubmittedResults.current = true;
          void submitFinalResults(testResults);
        }}
        onBack={onBack}
      />

      {!loading && !error && currentWord && !isFinished ? (
        <View
          style={[
            styles.studyArea,
            { paddingBottom: Math.max(insets.bottom + 22, 32) },
          ]}>
          <Text style={[styles.progressText, { color: theme.muted }]}>
            {getStudyProgressLabel(isTutorialMode, currentIndex, words.length)}
          </Text>

          {tutorialGuidance ? (
            <View
              style={[
                styles.tutorialCoachBanner,
                { backgroundColor: theme.surface, borderColor: theme.accent },
              ]}>
              <Text style={[styles.tutorialCoachBadge, { color: theme.accent }]}>
                {tutorialGuidance.badge}
              </Text>
              <Text style={[styles.tutorialCoachText, { color: theme.text }]}>
                {tutorialGuidance.text}
              </Text>
            </View>
          ) : null}

          <View style={styles.stackWrap}>
            <View
              style={[
                styles.stackCard,
                styles.stackBackTwo,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
              ]}
            />
            <Animated.View
              style={[
                styles.stackCard,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                animatedBackCardStyle,
              ]}
            />

            <Animated.View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
                currentCardStyle,
              ]}
              {...panResponder.panHandlers}>
              {decisionLabel ? (
                <View style={[styles.decisionBadge, getDecisionBadgeStyle(decisionLabel)]}>
                  <Text style={styles.decisionBadgeText}>{decisionLabel}</Text>
                </View>
              ) : null}

              <Animated.View
                style={[
                  styles.cardFace,
                  styles.frontFace,
                  frontFaceStyle,
                  { zIndex: isFlipped ? 0 : 1 },
                ]}>
                <Pressable
                  style={styles.speakerButton}
                  onPress={() => speakText(currentWord.engWordName, 'en-US')}>
                  <Ionicons name="volume-medium-outline" size={40} color={theme.accent} />
                </Pressable>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.45}
                  style={[
                    styles.frontWord,
                    {
                      color: theme.text,
                      fontSize: frontWordFontSize,
                    },
                  ]}>
                  {currentWord.engWordName}
                </Text>
              </Animated.View>

              <Animated.View
                style={[
                  styles.cardFace,
                  backFaceStyle,
                  { zIndex: isFlipped ? 1 : 0 },
                ]}>
                <StudyCardBackScroll
                  wordId={currentWord.wordId}
                  engWordName={currentWord.engWordName}
                  turWordName={currentWord.turWordName}
                  sampleEnglish={currentSample?.engSamples ?? 'No example sentence'}
                  sampleTurkishText={sampleTurkishText}
                  sampleSentenceSegments={sampleSentenceSegments}
                  sampleEnglishFontSize={sampleEnglishFontSize}
                  sampleTurkishFontSize={sampleTurkishFontSize}
                  backEnglishFontSize={backEnglishFontSize}
                  backTurkishFontSize={backTurkishFontSize}
                  isSingleTurkishWord={isSingleTurkishWord}
                  theme={theme}
                />
              </Animated.View>
            </Animated.View>
          </View>

          <View style={styles.hintRow}>
            <Text style={[styles.hintText, { color: theme.muted }]}>
              {getStudyHintText(isFlipped)}
            </Text>
          </View>

          <StudyPreviousButton
            canGoPrevious={canGoPrevious}
            theme={theme}
            onPress={goPrevious}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f0f0c9',
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: {
    minWidth: 76,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerSideRight: {
    alignItems: 'flex-end',
  },
  headerSkipButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  headerSkipText: {
    fontSize: 14,
    fontWeight: '700',
  },
  tutorialCoachBanner: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 10,
    gap: 4,
  },
  tutorialCoachBadge: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  tutorialCoachText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  tutorialCompleteCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  tutorialCompleteIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tutorialPrimaryButton: {
    marginTop: 6,
    width: '100%',
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tutorialPrimaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  tutorialSecondaryButton: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tutorialSecondaryButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  stateTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 16,
    lineHeight: 24,
    color: '#64748b',
    textAlign: 'center',
  },
  studyArea: {
    flex: 1,
    paddingHorizontal: 18,
    paddingBottom: 22,
  },
  progressText: {
    textAlign: 'center',
    color: '#64748b',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 16,
  },
  stackWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stackCard: {
    position: 'absolute',
    width: '90%',
    height: '78%',
    borderRadius: 22,
    backgroundColor: '#fbfdff',
    borderWidth: 1,
    borderColor: '#e6edf6',
  },
  stackBackTwo: {
    transform: [{ rotate: '4deg' }, { translateY: -2 }],
    opacity: 0.92,
  },
  card: {
    width: '92%',
    height: '80%',
    borderRadius: 22,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e6edf6',
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 12 },
      opacity: 0.16,
      radius: 20,
      elevation: 5,
    }),
    overflow: 'hidden',
  },
  cardFace: {
    ...StyleSheet.absoluteFill,
    backfaceVisibility: 'hidden',
  },
  decisionBadge: {
    position: 'absolute',
    top: 26,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    zIndex: 2,
  },
  knownBadge: {
    backgroundColor: '#daf8e4',
  },
  unknownBadge: {
    backgroundColor: '#ffe2e2',
  },
  nextBadge: {
    backgroundColor: '#dbeafe',
  },
  decisionBadgeText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#243041',
  },
  frontFace: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    gap: 22,
  },
  frontWord: {
    width: '100%',
    fontSize: 42,
    fontWeight: '500',
    color: '#111827',
    textAlign: 'center',
  },
  speakerButton: {
    padding: 8,
    borderRadius: 999,
  },
  speakerButtonSmall: {
    padding: 4,
    borderRadius: 999,
  },
  backFace: {
    paddingHorizontal: 24,
    paddingVertical: 36,
    minHeight: '100%',
    justifyContent: 'center',
    gap: 30,
  },
  backScroll: {
    flex: 1,
  },
  backSection: {
    gap: 18,
  },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  sampleEnglish: {
    flex: 1,
    fontSize: 26,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  sampleTargetWord: {
    color: '#dc2626',
    fontWeight: '900',
  },
  sampleTurkish: {
    fontSize: 26,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  separator: {
    height: 1,
    backgroundColor: '#edf1f7',
  },
  wordEnglish: {
    flex: 1,
    fontSize: 32,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  wordTurkish: {
    fontSize: 30,
    fontWeight: '500',
    color: '#111827',
    textAlign: 'center',
  },
  hintRow: {
    marginTop: 8,
    paddingHorizontal: 10,
  },
  hintText: {
    textAlign: 'center',
    color: '#64748b',
    fontSize: 15,
    lineHeight: 22,
  },
  bottomActions: {
    marginTop: 14,
    alignItems: 'center',
  },
  previousButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1,
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 4 },
      opacity: 0.08,
      radius: 10,
      elevation: 2,
    }),
  },
  previousButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
