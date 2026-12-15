import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  LayoutChangeEvent,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getLibraryWords, getReadingLibrarySamples } from '@/src/api/auth';
import { BackButton } from '@/src/components/BackButton';
import { PremiumNoticeModal } from '@/src/components/PremiumNoticeModal';
import { SlidingTabIndicator } from '@/src/components/SlidingTabIndicator';
import { SlideInView, SlideOverlay } from '@/src/components/SlideOverlay';
import { SwipeableStoryCard } from '@/src/components/SwipeableStoryCard';
import { getAppTheme } from '@/src/theme';
import {
  LibraryWordItem,
  LibraryWordsResponse,
  ReadingLibrarySamplesResponse,
  StoredWordChainStory,
} from '@/src/types/auth';
import { AppFontScale, FONT_SCALE_MULTIPLIERS } from '@/src/types/preferences';
import { createShadowStyle } from '@/src/utils/platformStyles';
import { speakText, stopSpeech } from '@/src/utils/speech';
import { useAndroidBackHandler } from '@/src/utils/useAndroidBackHandler';
import {
  readWordChainHistory,
  writeWordChainHistory,
} from '@/src/utils/wordChainStorage';

type LibraryScreenProps = {
  accessToken: string;
  userName: string;
  isDarkMode?: boolean;
  fontScale?: AppFontScale;
  focusedStoryId?: string | null;
  historyRefreshToken?: number;
  onConsumeFocusedStory?: () => void;
  onOpenReadingPractice?: () => void;
};

type LibrarySection = 'words' | 'stories' | 'sentences';

const CEFR_LEVELS: { code: string; label: string; totalWords: number }[] = [
  { code: 'A1', label: 'Başlangıç seviyesi', totalWords: 902 },
  { code: 'A2', label: 'Temel seviye', totalWords: 872 },
  { code: 'B1', label: 'Orta seviye', totalWords: 809 },
  { code: 'B2', label: 'Orta üstü seviye', totalWords: 1426 },
  { code: 'C1', label: 'İleri seviye', totalWords: 1314 },
];

const TOTAL_LEARNING_STEPS = 6;
const STEP_SEGMENTS = [1, 2, 3, 4, 5, 6];

function splitStoryIntoSentences(story: string) {
  return story
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

type AnimatedParagraphCardProps = {
  story: string;
  theme: ReturnType<typeof getAppTheme>;
  fontMultiplier: number;
};

function AnimatedParagraphCard({ story, theme, fontMultiplier }: AnimatedParagraphCardProps) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress]);

  return (
    <Animated.View
      style={[
        styles.paragraphCard,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [8, 0],
              }),
            },
          ],
        },
      ]}>
      <Text
        style={[
          styles.paragraphText,
          {
            color: theme.textSoft,
            fontSize: 19 * fontMultiplier,
            lineHeight: 31 * fontMultiplier,
          },
        ]}>
        {story.replace(/\s+/g, ' ').trim()}
      </Text>
    </Animated.View>
  );
}

type AnimatedSentenceRowProps = {
  sentence: string;
  index: number;
  isLast: boolean;
  theme: ReturnType<typeof getAppTheme>;
  fontMultiplier: number;
  onSpeak: (sentence: string) => void;
};

function AnimatedSentenceRow({
  sentence,
  index,
  isLast,
  theme,
  fontMultiplier,
  onSpeak,
}: AnimatedSentenceRowProps) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 340,
      delay: Math.min(index * 70, 560),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();

    return () => {
      animation.stop();
    };
  }, [index, progress]);

  const startOffsetY = Math.max(-42, -(index * 8 + 14));

  return (
    <Animated.View
      style={[
        styles.sentenceRow,
        !isLast ? { borderBottomWidth: 1, borderBottomColor: theme.divider } : null,
        {
          opacity: progress.interpolate({
            inputRange: [0, 0.3, 1],
            outputRange: [0, 0.75, 1],
          }),
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [startOffsetY, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.97, 1],
              }),
            },
          ],
        },
      ]}>
      <Animated.View
        style={{
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [-14, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.65, 1],
              }),
            },
          ],
        }}>
        <Pressable
          style={[styles.speakerButton, { backgroundColor: theme.accentSoft }]}
          onPress={() => onSpeak(sentence)}>
          <Ionicons name="volume-medium-outline" size={20} color={theme.accent} />
        </Pressable>
      </Animated.View>
      <Text
        style={[
          styles.sentenceText,
          {
            color: theme.textSoft,
            fontSize: 18 * fontMultiplier,
            lineHeight: 28 * fontMultiplier,
          },
        ]}>
        {sentence}
      </Text>
    </Animated.View>
  );
}

function getStepLabel(word: LibraryWordItem) {
  if (word.isLearned) {
    return `Öğrenildi · ${TOTAL_LEARNING_STEPS}/${TOTAL_LEARNING_STEPS}`;
  }

  if (!word.hasProgress) {
    return `Başlanmadı · 0/${TOTAL_LEARNING_STEPS}`;
  }

  if (word.currentStep <= 0) {
    return `Tekrar · 0/${TOTAL_LEARNING_STEPS}`;
  }

  return `Adım ${word.currentStep}/${TOTAL_LEARNING_STEPS}`;
}

export function LibraryScreen({
  accessToken,
  userName,
  isDarkMode = false,
  fontScale = 'normal',
  focusedStoryId = null,
  historyRefreshToken = 0,
  onConsumeFocusedStory,
  onOpenReadingPractice,
}: LibraryScreenProps) {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const mainScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionBodyYRef = useRef(0);
  const levelCardYRef = useRef<Record<string, number>>({});
  const sentenceCardYRef = useRef<Record<string, number>>({});
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const theme = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);
  const fontMultiplier = FONT_SCALE_MULTIPLIERS[fontScale];

  const [activeSection, setActiveSection] = useState<LibrarySection>('words');
  const [sectionTabBarWidth, setSectionTabBarWidth] = useState(0);
  const activeSectionIndex =
    activeSection === 'words' ? 0 : activeSection === 'stories' ? 1 : 2;

  const handleSectionTabBarLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    setSectionTabBarWidth((current) => (Math.abs(current - nextWidth) > 0.5 ? nextWidth : current));
  }, []);
  const [expandedLevel, setExpandedLevel] = useState<string | null>(null);
  const [levelWordsMap, setLevelWordsMap] = useState<Record<string, LibraryWordsResponse>>({});
  const [loadingLevel, setLoadingLevel] = useState<string | null>(null);
  const [levelErrors, setLevelErrors] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [isPremiumModalVisible, setIsPremiumModalVisible] = useState(false);

  const [history, setHistory] = useState<StoredWordChainStory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [selectedStory, setSelectedStory] = useState<StoredWordChainStory | null>(null);
  const [renderedStory, setRenderedStory] = useState<StoredWordChainStory | null>(null);
  const [isStorySplit, setIsStorySplit] = useState(false);
  const [pendingDeleteStoryId, setPendingDeleteStoryId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedStory) {
      setRenderedStory(selectedStory);
    }
    setIsStorySplit(false);
    stopSpeech();
  }, [selectedStory]);

  const [sentenceSamples, setSentenceSamples] = useState<ReadingLibrarySamplesResponse | null>(
    null
  );
  const [sentencesLoading, setSentencesLoading] = useState(false);
  const [sentencesError, setSentencesError] = useState('');
  const [expandedSentenceSections, setExpandedSentenceSections] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    let isActive = true;

    const loadHistory = async () => {
      try {
        const parsed = await readWordChainHistory(userName);
        if (!isActive) {
          return;
        }

        setHistory(parsed);

        if (focusedStoryId) {
          const matchedStory = parsed.find((item) => item.id === focusedStoryId);
          if (matchedStory) {
            setActiveSection('stories');
            setSelectedStory(matchedStory);
            onConsumeFocusedStory?.();
          }
        }
      } finally {
        if (isActive) {
          setHistoryLoading(false);
        }
      }
    };

    void loadHistory();

    return () => {
      isActive = false;
      stopSpeech();
    };
  }, [focusedStoryId, historyRefreshToken, onConsumeFocusedStory, userName]);

  const fetchLevelWords = useCallback(
    async (level: string) => {
      if (!accessToken) {
        return;
      }

      try {
        setLoadingLevel(level);
        setLevelErrors((current) => ({ ...current, [level]: '' }));
        const response = await getLibraryWords(accessToken, level);
        setLevelWordsMap((current) => ({ ...current, [level]: response }));
      } catch (error) {
        setLevelErrors((current) => ({
          ...current,
          [level]: error instanceof Error ? error.message : 'Kelimeler yüklenemedi.',
        }));
      } finally {
        setLoadingLevel((current) => (current === level ? null : current));
      }
    },
    [accessToken]
  );

  const fetchSentenceSamples = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    try {
      setSentencesLoading(true);
      setSentencesError('');
      const response = await getReadingLibrarySamples(accessToken);
      setSentenceSamples(response);
    } catch (error) {
      setSentencesError(
        error instanceof Error ? error.message : 'Cümle örnekleri yüklenemedi.'
      );
    } finally {
      setSentencesLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (activeSection === 'sentences' && !sentenceSamples && !sentencesLoading && !sentencesError) {
      void fetchSentenceSamples();
    }
  }, [activeSection, fetchSentenceSamples, sentenceSamples, sentencesError, sentencesLoading]);

  const scrollAccordionIntoView = useCallback(
    (cardOffsetY: number | undefined) => {
      if (typeof cardOffsetY !== 'number') {
        return;
      }

      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }

      scrollTimerRef.current = setTimeout(() => {
        const absoluteY = sectionBodyYRef.current + cardOffsetY;
        const targetY = Math.max(0, absoluteY - Math.round(screenHeight * 0.22));
        mainScrollRef.current?.scrollTo({ y: targetY, animated: true });
      }, 110);
    },
    [screenHeight]
  );

  useEffect(
    () => () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    },
    []
  );

  const handleToggleLevel = (level: string) => {
    if (expandedLevel === level) {
      setExpandedLevel(null);
      return;
    }

    setExpandedLevel(level);
    scrollAccordionIntoView(levelCardYRef.current[level]);
    if (!levelWordsMap[level]) {
      void fetchLevelWords(level).then(() => {
        scrollAccordionIntoView(levelCardYRef.current[level]);
      });
    }
  };

  const handleToggleSentenceSection = (sectionKey: string) => {
    const willExpand = !expandedSentenceSections[sectionKey];
    setExpandedSentenceSections((current) => ({
      ...current,
      [sectionKey]: !current[sectionKey],
    }));

    if (willExpand) {
      scrollAccordionIntoView(sentenceCardYRef.current[sectionKey]);
    }
  };

  const handleRefresh = async () => {
    if (activeSection === 'sentences') {
      setRefreshing(true);
      await fetchSentenceSamples();
      setRefreshing(false);
      return;
    }

    if (!expandedLevel) {
      return;
    }

    setRefreshing(true);
    await fetchLevelWords(expandedLevel);
    setRefreshing(false);
  };

  const handleCloseStory = useCallback(() => {
    setSelectedStory(null);
    return true;
  }, []);

  useAndroidBackHandler(handleCloseStory, Boolean(selectedStory));

  const requestDeleteStory = (storyId: string) => {
    setPendingDeleteStoryId(storyId);
  };

  const cancelDeleteStory = () => {
    setPendingDeleteStoryId(null);
  };

  const confirmDeleteStory = async () => {
    if (!pendingDeleteStoryId) {
      return;
    }

    const nextHistory = history.filter((item) => item.id !== pendingDeleteStoryId);
    await writeWordChainHistory(userName, nextHistory);
    setHistory(nextHistory);

    if (selectedStory?.id === pendingDeleteStoryId) {
      setSelectedStory(null);
    }

    setPendingDeleteStoryId(null);
  };

  const displayStory = selectedStory ?? renderedStory;
  const displaySentences = useMemo(
    () => (displayStory ? splitStoryIntoSentences(displayStory.story) : []),
    [displayStory]
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView
        ref={mainScrollRef}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 20 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          (activeSection === 'words' && expandedLevel) || activeSection === 'sentences' ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleRefresh()}
              tintColor={theme.accent}
              progressBackgroundColor={theme.surface}
            />
          ) : undefined
        }>
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <Text style={[styles.sectionEyebrow, { color: theme.accent }]}>Kütüphane</Text>
            <Text style={[styles.storyCardTitle, { color: theme.text }]}>
              {activeSection === 'words'
                ? 'Seviyelere göre kelimeler'
                : activeSection === 'stories'
                  ? 'Geçmiş hikâyelerim'
                  : 'Okuma cümleleri'}
            </Text>
            <View
              onLayout={handleSectionTabBarLayout}
              style={[styles.tabRow, { backgroundColor: theme.surfaceSoft, borderColor: theme.border }]}>
              <SlidingTabIndicator
                count={3}
                activeIndex={activeSectionIndex}
                containerWidth={sectionTabBarWidth}
                padding={4}
                borderRadius={10}
                backgroundColor={theme.accent}
              />
              <Pressable
                style={styles.tabButton}
                onPress={() => setActiveSection('words')}>
                <Ionicons
                  name="book-outline"
                  size={15}
                  color={activeSection === 'words' ? '#ffffff' : theme.muted}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabButtonText,
                    { color: activeSection === 'words' ? '#ffffff' : theme.muted },
                  ]}>
                  Kelimeler
                </Text>
              </Pressable>
              <Pressable
                style={styles.tabButton}
                onPress={() => setActiveSection('stories')}>
                <Ionicons
                  name="document-text-outline"
                  size={15}
                  color={activeSection === 'stories' ? '#ffffff' : theme.muted}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabButtonText,
                    { color: activeSection === 'stories' ? '#ffffff' : theme.muted },
                  ]}>
                  Hikâyeler{history.length > 0 ? ` (${history.length})` : ''}
                </Text>
              </Pressable>
              <Pressable
                style={styles.tabButton}
                onPress={() => setActiveSection('sentences')}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={15}
                  color={activeSection === 'sentences' ? '#ffffff' : theme.muted}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabButtonText,
                    { color: activeSection === 'sentences' ? '#ffffff' : theme.muted },
                  ]}>
                  Cümleler
                </Text>
              </Pressable>
            </View>
          </View>

          <View
            onLayout={(event) => {
              sectionBodyYRef.current = event.nativeEvent.layout.y;
            }}>
            <SlideInView
              transitionKey={activeSection}
              activeIndex={activeSectionIndex}
              distanceRatio={0.22}>
            {activeSection === 'words' ? (
              <View style={styles.levelList}>
                {CEFR_LEVELS.map(({ code, label, totalWords }) => {
                  const isExpanded = expandedLevel === code;
                  const levelData = levelWordsMap[code];
                  const isLoading = loadingLevel === code;
                  const levelError = levelErrors[code];
                  const lockedRemainingCount = levelData
                    ? Math.max(0, levelData.totalWordsInLevel - levelData.words.length)
                    : 0;

                  return (
                    <View
                      key={code}
                      onLayout={(event) => {
                        levelCardYRef.current[code] = event.nativeEvent.layout.y;
                      }}
                      style={[
                        styles.accordionCard,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}>
                    <Pressable
                      style={styles.accordionHeader}
                      onPress={() => handleToggleLevel(code)}>
                      <View style={[styles.levelBadge, { backgroundColor: theme.accentSoft }]}>
                        <Text style={[styles.levelBadgeText, { color: theme.accent }]}>{code}</Text>
                      </View>
                      <View style={styles.accordionHeaderCopy}>
                        <Text
                          style={[
                            styles.accordionTitle,
                            { color: theme.text, fontSize: 17 * fontMultiplier },
                          ]}>
                          {code} Kelimeleri
                        </Text>
                        <Text
                          style={[
                            styles.accordionSubtitle,
                            { color: theme.muted, fontSize: 12 * fontMultiplier },
                          ]}>
                          {`${label} · İlk 80 kelimeyi aç · Toplam ${totalWords} kelime`}
                        </Text>
                      </View>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={21}
                        color={theme.muted}
                      />
                    </Pressable>

                    {isExpanded ? (
                      <View style={[styles.accordionBody, { borderTopColor: theme.divider }]}>
                        {isLoading && !levelData ? (
                          <View style={styles.levelStateBox}>
                            <ActivityIndicator color={theme.accent} />
                            <Text style={[styles.levelStateText, { color: theme.muted }]}>
                              {code} kelimeleri yükleniyor...
                            </Text>
                          </View>
                        ) : null}

                        {!isLoading && levelError ? (
                          <View style={styles.levelStateBox}>
                            <Text style={[styles.levelErrorText, { color: theme.danger }]}>
                              {levelError}
                            </Text>
                            <Pressable
                              style={[styles.retryButton, { backgroundColor: theme.accentSoft }]}
                              onPress={() => void fetchLevelWords(code)}>
                              <Text style={[styles.retryButtonText, { color: theme.accent }]}>
                                Tekrar dene
                              </Text>
                            </Pressable>
                          </View>
                        ) : null}

                        {!levelError && levelData && levelData.words.length === 0 ? (
                          <View style={styles.levelStateBox}>
                            <Text style={[styles.levelStateText, { color: theme.muted }]}>
                              Bu seviyede henüz kelime bulunmuyor.
                            </Text>
                          </View>
                        ) : null}

                        {levelData && levelData.words.length > 0 ? (
                          <View style={styles.wordItemsList}>
                            {levelData.words.map((word, index) => {
                              const stepColor = word.isLearned ? theme.success : theme.accent;
                              const unfilledSegmentColor = isDarkMode
                                ? theme.surfaceSoft
                                : '#e2e8f0';

                              return (
                                <View
                                  key={word.wordId}
                                  style={[
                                    styles.wordCard,
                                    {
                                      backgroundColor: theme.surfaceAlt,
                                      borderColor: theme.border,
                                    },
                                  ]}>
                                  <View style={styles.wordTopRow}>
                                    <View
                                      style={[
                                        styles.wordIndexBadge,
                                        { backgroundColor: theme.accentSoft },
                                      ]}>
                                      <Text
                                        style={[
                                          styles.wordIndexText,
                                          { color: theme.accent },
                                        ]}>
                                        {index + 1}
                                      </Text>
                                    </View>
                                    <View style={styles.wordHeadingWrap}>
                                      <Text
                                        style={[
                                          styles.wordEnglish,
                                          { color: theme.text, fontSize: 16 * fontMultiplier },
                                        ]}>
                                        {word.engWordName}
                                      </Text>
                                      <Text
                                        style={[
                                          styles.wordTurkish,
                                          { color: theme.muted, fontSize: 13 * fontMultiplier },
                                        ]}>
                                        {word.turWordName}
                                      </Text>
                                    </View>
                                    <Pressable
                                      style={[
                                        styles.wordSpeakButton,
                                        { backgroundColor: theme.accentSoft },
                                      ]}
                                      onPress={() => speakText(word.engWordName)}>
                                      <Ionicons
                                        name="volume-medium-outline"
                                        size={18}
                                        color={theme.accent}
                                      />
                                    </Pressable>
                                  </View>

                                  <View style={styles.stepBarRow}>
                                    <View style={styles.stepSegmentsTrack}>
                                      {STEP_SEGMENTS.map((segment) => {
                                        const isFilled = segment <= word.currentStep;
                                        return (
                                          <View
                                            key={segment}
                                            style={[
                                              styles.stepSegment,
                                              {
                                                backgroundColor: isFilled
                                                  ? stepColor
                                                  : unfilledSegmentColor,
                                              },
                                            ]}
                                          />
                                        );
                                      })}
                                    </View>
                                    <Text
                                      style={[
                                        styles.stepStatusLabel,
                                        {
                                          color: word.isLearned
                                            ? theme.success
                                            : word.hasProgress
                                              ? theme.accent
                                              : theme.subtle,
                                        },
                                      ]}>
                                      {getStepLabel(word)}
                                    </Text>
                                  </View>
                                </View>
                              );
                            })}

                            {levelData.hasLockedWords ? (
                              <Pressable
                                style={[
                                  styles.lockCard,
                                  {
                                    backgroundColor: theme.warningSoft,
                                    borderColor: isDarkMode ? '#78350f' : '#fde68a',
                                  },
                                ]}
                                onPress={() => setIsPremiumModalVisible(true)}>
                                <View style={styles.lockIconWrap}>
                                  <Ionicons name="lock-closed" size={22} color="#d97706" />
                                </View>
                                <View style={styles.lockCopy}>
                                  <Text style={[styles.lockTitle, { color: theme.text }]}>
                                    80. kelimeden sonrası kilitli
                                  </Text>
                                  <Text style={[styles.lockDescription, { color: theme.muted }]}>
                                    Bu seviyedeki kalan {lockedRemainingCount} kelimeye erişmek için Premium&apos;a yükseltmelisiniz.
                                  </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color="#d97706" />
                              </Pressable>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : activeSection === 'stories' ? (
            <View style={styles.historyList}>
              {historyLoading ? (
                <View style={styles.historyEmptyState}>
                  <ActivityIndicator color={theme.accent} />
                  <Text style={[styles.historyInfo, { color: theme.muted }]}>
                    Hikâyeler yükleniyor...
                  </Text>
                </View>
              ) : null}
              {!historyLoading && history.length === 0 ? (
                <View style={styles.historyEmptyState}>
                  <View
                    style={[
                      styles.historyEmptyIcon,
                      { backgroundColor: theme.surfaceSoft, borderColor: theme.border },
                    ]}>
                    <Ionicons name="document-text-outline" size={24} color={theme.subtle} />
                  </View>
                  <Text style={[styles.historyInfo, { color: theme.muted }]}>
                    Henüz kaydedilmiş hikâye yok.
                  </Text>
                </View>
              ) : null}
              {!historyLoading && history.length > 0
                ? history.map((item) => {
                    const createdDate = new Date(item.createdAt);
                    const formattedDate = Number.isNaN(createdDate.getTime())
                      ? item.createdAt
                      : createdDate.toLocaleString('tr-TR', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        });

                    return (
                      <SwipeableStoryCard
                        key={item.id}
                        item={item}
                        formattedDate={formattedDate}
                        theme={theme}
                        fontMultiplier={fontMultiplier}
                        onPress={() => setSelectedStory(item)}
                        onSwipeDelete={() => requestDeleteStory(item.id)}
                      />
                    );
                  })
                : null}
            </View>
          ) : (
            <View style={styles.sentencesContainer}>
              {sentencesLoading && !sentenceSamples ? (
                <View
                  style={[
                    styles.sentencesStateCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}>
                  <ActivityIndicator color={theme.accent} />
                  <Text style={[styles.levelStateText, { color: theme.muted }]}>
                    Örnek cümleler yükleniyor...
                  </Text>
                </View>
              ) : null}

              {!sentencesLoading && sentencesError && !sentenceSamples ? (
                <View
                  style={[
                    styles.sentencesStateCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}>
                  <Text style={[styles.levelErrorText, { color: theme.danger }]}>
                    {sentencesError}
                  </Text>
                  <Pressable
                    style={[styles.retryButton, { backgroundColor: theme.accentSoft }]}
                    onPress={() => void fetchSentenceSamples()}>
                    <Text style={[styles.retryButtonText, { color: theme.accent }]}>
                      Tekrar dene
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {sentenceSamples && sentenceSamples.sections.length === 0 ? (
                <View
                  style={[
                    styles.sentencesStateCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}>
                  <Text style={[styles.levelStateText, { color: theme.muted }]}>
                    Henüz örnek cümle bulunmuyor.
                  </Text>
                </View>
              ) : null}

              {sentenceSamples && sentenceSamples.sections.length > 0 ? (
                <>
                  <Text style={[styles.sentencesTotalText, { color: theme.muted }]}>
                    Toplam {sentenceSamples.totalCount.toLocaleString('tr-TR')} örnek cümle
                  </Text>

                  {sentenceSamples.sections.map((section, sectionIndex) => {
                    const isSectionExpanded = Boolean(expandedSentenceSections[section.key]);
                    const firstSentence = section.sentences[0];
                    const lastSentence = section.sentences[section.sentences.length - 1];
                    const rangeLabel =
                      firstSentence && lastSentence
                        ? `${firstSentence.id.toLocaleString('tr-TR')}-${lastSentence.id.toLocaleString('tr-TR')}`
                        : section.title;
                    const nextSection = sentenceSamples.sections[sectionIndex + 1];

                    return (
                      <View
                        key={section.key}
                        onLayout={(event) => {
                          sentenceCardYRef.current[section.key] = event.nativeEvent.layout.y;
                        }}
                        style={styles.sentenceQuarterBlock}>
                        <View
                          style={[
                            styles.sentenceSectionCard,
                            { backgroundColor: theme.surface, borderColor: theme.border },
                          ]}>
                          <Pressable
                            style={styles.sentenceSectionHeader}
                            onPress={() => handleToggleSentenceSection(section.key)}>
                            <View style={styles.sentenceSectionHeaderCopy}>
                              <Text style={[styles.sentenceSectionTitle, { color: theme.text }]}>
                                {rangeLabel}
                              </Text>
                              <Text style={[styles.sentenceSectionSubtitle, { color: theme.muted }]}>
                                {section.subtitle}
                              </Text>
                            </View>
                            <Ionicons
                              name={isSectionExpanded ? 'chevron-up' : 'chevron-down'}
                              size={20}
                              color={theme.muted}
                            />
                          </Pressable>

                          {isSectionExpanded ? (
                            <View
                              style={[
                                styles.accordionBody,
                                { borderTopColor: theme.divider },
                              ]}>
                              <View style={styles.sentenceItemsList}>
                                {section.sentences.map((sentence) => (
                                  <View
                                    key={`${section.key}-${sentence.id}`}
                                    style={[
                                      styles.sentenceItemCard,
                                      {
                                        backgroundColor: theme.surfaceAlt,
                                        borderColor: theme.border,
                                      },
                                    ]}>
                                    <View style={styles.sentenceItemTopRow}>
                                      <View style={styles.sentenceMetaGroup}>
                                        <View
                                          style={[
                                            styles.sentenceIdBadge,
                                            { backgroundColor: theme.accentSoft },
                                          ]}>
                                          <Text
                                            style={[
                                              styles.sentenceIdText,
                                              { color: theme.accent },
                                            ]}>
                                            {sentence.id.toLocaleString('tr-TR')}
                                          </Text>
                                        </View>
                                        <View
                                          style={[
                                            styles.sentenceLevelPill,
                                            {
                                              backgroundColor: theme.surfaceSoft,
                                              borderColor: theme.border,
                                            },
                                          ]}>
                                          <Text
                                            style={[
                                              styles.sentenceLevelText,
                                              { color: theme.muted },
                                            ]}>
                                            {sentence.level}
                                          </Text>
                                        </View>
                                      </View>
                                      <Pressable
                                        style={[
                                          styles.wordSpeakButton,
                                          { backgroundColor: theme.accentSoft },
                                        ]}
                                        onPress={() => speakText(sentence.en, 'en-US')}>
                                        <Ionicons
                                          name="volume-medium-outline"
                                          size={17}
                                          color={theme.accent}
                                        />
                                      </Pressable>
                                    </View>

                                    <Text
                                      style={[
                                        styles.sentenceEnglishText,
                                        {
                                          color: theme.text,
                                          fontSize: 15 * fontMultiplier,
                                          lineHeight: 22 * fontMultiplier,
                                        },
                                      ]}>
                                      {sentence.en}
                                    </Text>
                                    <Text
                                      style={[
                                        styles.sentenceTurkishText,
                                        {
                                          color: theme.muted,
                                          fontSize: 13 * fontMultiplier,
                                          lineHeight: 19 * fontMultiplier,
                                        },
                                      ]}>
                                      {sentence.tr}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            </View>
                          ) : null}
                        </View>

                        {nextSection ? (
                          <View style={styles.quarterEllipsisWrap}>
                            <View
                              style={[
                                styles.quarterEllipsisLine,
                                { backgroundColor: theme.divider },
                              ]}
                            />
                            <Text
                              style={[
                                styles.quarterEllipsisDots,
                                { color: theme.accent },
                              ]}>
                              ....
                            </Text>
                            <View
                              style={[
                                styles.quarterEllipsisLine,
                                { backgroundColor: theme.divider },
                              ]}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}

                  <Pressable
                    style={[
                      styles.practiceCtaButton,
                      { backgroundColor: theme.accent },
                    ]}
                    onPress={onOpenReadingPractice}>
                    <Ionicons name="book-outline" size={18} color="#ffffff" />
                    <Text style={styles.practiceCtaButtonText}>Pratik yap</Text>
                    <Ionicons name="arrow-forward" size={17} color="#ffffff" />
                  </Pressable>
                </>
              ) : null}
            </View>
          )}
            </SlideInView>
          </View>
      </ScrollView>

      <SlideOverlay
        visible={Boolean(selectedStory)}
        backgroundColor={theme.background}
        zIndex={15}>
        {displayStory ? (
          <>
            <View
              style={[
                styles.detailHeader,
                {
                  paddingTop: insets.top + 8,
                  borderBottomColor: theme.divider,
                },
              ]}>
              <View style={styles.detailHeaderSide}>
                <BackButton
                  onPress={() => setSelectedStory(null)}
                  isDarkMode={isDarkMode}
                  label="Kütüphane"
                />
              </View>
              <Text style={[styles.detailHeaderTitle, { color: theme.text }]} numberOfLines={1}>
                Hikâye
              </Text>
              <View style={styles.detailHeaderSide} />
            </View>

            <ScrollView
              contentContainerStyle={styles.detailContent}
              showsVerticalScrollIndicator={false}>
              <View style={styles.storyCard}>
                <Text style={[styles.storyCardTitle, { color: theme.text }]}>Hikâye</Text>
                {isStorySplit ? (
                  <View style={styles.sentenceList}>
                    {displaySentences.map((sentence, index) => (
                      <AnimatedSentenceRow
                        key={`${displayStory.id}-${index}-${sentence}`}
                        sentence={sentence}
                        index={index}
                        isLast={index === displaySentences.length - 1}
                        theme={theme}
                        fontMultiplier={fontMultiplier}
                        onSpeak={(value) => speakText(value)}
                      />
                    ))}
                  </View>
                ) : (
                  <AnimatedParagraphCard
                    key={`paragraph-${displayStory.id}`}
                    story={displayStory.story}
                    theme={theme}
                    fontMultiplier={fontMultiplier}
                  />
                )}
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.splitStoryButton,
                  {
                    backgroundColor: isStorySplit ? theme.surfaceSoft : theme.accent,
                    borderColor: isStorySplit ? theme.border : theme.accent,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
                onPress={() => {
                  if (isStorySplit) {
                    stopSpeech();
                  }
                  setIsStorySplit((current) => !current);
                }}>
                <Ionicons
                  name={isStorySplit ? 'document-text-outline' : 'volume-medium-outline'}
                  size={20}
                  color={isStorySplit ? theme.accent : '#ffffff'}
                />
                <Text
                  style={[
                    styles.splitStoryButtonText,
                    { color: isStorySplit ? theme.accent : '#ffffff' },
                  ]}>
                  {isStorySplit ? 'Paragraf görünümüne dön' : 'Cümlelerine ayır ve dinle'}
                </Text>
              </Pressable>
            </ScrollView>
          </>
        ) : null}
      </SlideOverlay>

      <Modal
        visible={pendingDeleteStoryId !== null}
        transparent
        animationType="fade"
        onRequestClose={cancelDeleteStory}>
        <View
          style={[
            styles.modalOverlay,
            { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
          ]}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Silmek istediğinden emin misin?</Text>
            <Text style={[styles.modalSubtitle, { color: theme.muted }]}>Bu hikâye geçmişinden kalıcı olarak silinecek.</Text>
            <View style={styles.modalButtonRow}>
              <Pressable
                style={[styles.cancelButton, { backgroundColor: theme.surfaceSoft }]}
                onPress={cancelDeleteStory}>
                <Text style={[styles.cancelButtonText, { color: theme.muted }]}>Vazgeç</Text>
              </Pressable>
              <Pressable style={styles.dangerButton} onPress={() => void confirmDeleteStory()}>
                <Text style={styles.dangerButtonText}>Sil</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <PremiumNoticeModal
        visible={isPremiumModalVisible}
        message="Her seviyedeki ilk 80 kelime ücretsizdir. 80. kelimeden sonraki tüm kelimeleri görmek için Premium'a yükseltmelisiniz."
        theme={theme}
        onClose={() => setIsPremiumModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f0f0c9',
  },
  detailHeader: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailHeaderSide: {
    minWidth: 112,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  detailHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
  },
  detailContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 108,
    gap: 18,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 108,
    gap: 14,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e6edf6',
    gap: 8,
  },
  sectionEyebrow: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#2563eb',
  },
  tabRow: {
    marginTop: 6,
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    position: 'relative',
  },
  tabButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  tabButtonText: {
    fontSize: 12,
    fontWeight: '800',
  },
  levelList: {
    gap: 12,
  },
  accordionCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    ...createShadowStyle({
      color: '#b5c5df',
      offset: { width: 0, height: 8 },
      opacity: 0.07,
      radius: 14,
      elevation: 2,
    }),
  },
  accordionHeader: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  levelBadge: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelBadgeText: {
    fontSize: 16,
    fontWeight: '900',
  },
  accordionHeaderCopy: {
    flex: 1,
    gap: 2,
  },
  accordionTitle: {
    fontWeight: '800',
  },
  accordionSubtitle: {
    fontWeight: '600',
  },
  accordionBody: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  levelStateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    gap: 10,
  },
  levelStateText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  levelErrorText: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
  },
  retryButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },
  wordItemsList: {
    gap: 10,
  },
  wordCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
  },
  wordTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  wordIndexBadge: {
    minWidth: 30,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordIndexText: {
    fontSize: 12,
    fontWeight: '900',
  },
  wordHeadingWrap: {
    flex: 1,
    gap: 1,
  },
  wordEnglish: {
    fontWeight: '800',
  },
  wordTurkish: {
    fontWeight: '600',
  },
  wordSpeakButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBarRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepSegmentsTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepSegment: {
    flex: 1,
    height: 6,
    borderRadius: 999,
  },
  stepStatusLabel: {
    fontSize: 11,
    fontWeight: '800',
  },
  lockCard: {
    marginTop: 4,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lockIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: 'rgba(217, 119, 6, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockCopy: {
    flex: 1,
    gap: 3,
  },
  lockTitle: {
    fontSize: 14,
    fontWeight: '900',
  },
  lockDescription: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  historyList: {
    gap: 12,
  },
  historyEmptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 10,
  },
  historyEmptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyInfo: {
    fontSize: 15,
    lineHeight: 22,
    color: '#64748b',
    textAlign: 'center',
  },
  storyCard: {
    paddingVertical: 4,
    gap: 16,
  },
  storyCardTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1f2937',
  },
  paragraphCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  paragraphText: {
    fontSize: 16,
    lineHeight: 27,
  },
  splitStoryButton: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  splitStoryButtonText: {
    fontSize: 15,
    fontWeight: '800',
  },
  sentenceList: {
    gap: 14,
  },
  sentenceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingBottom: 14,
  },
  speakerButton: {
    marginTop: 1,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentenceText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 25,
    color: '#334155',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    padding: 22,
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
    fontWeight: '800',
    color: '#1f2937',
  },
  modalSubtitle: {
    marginTop: 8,
    marginBottom: 18,
    fontSize: 14,
    lineHeight: 21,
    color: '#64748b',
  },
  modalButtonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#eef2f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#475569',
  },
  dangerButton: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  sentencesContainer: {
    gap: 12,
  },
  sentencesStateCard: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  sentencesTotalText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 4,
  },
  sentenceQuarterBlock: {
    gap: 12,
  },
  sentenceSectionCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    ...createShadowStyle({
      color: '#b5c5df',
      offset: { width: 0, height: 8 },
      opacity: 0.07,
      radius: 14,
      elevation: 2,
    }),
  },
  sentenceSectionHeader: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sentenceSectionHeaderCopy: {
    flex: 1,
    gap: 2,
  },
  sentenceSectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sentenceSectionSubtitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  sentenceItemsList: {
    gap: 9,
  },
  sentenceItemCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    gap: 6,
  },
  sentenceItemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  sentenceMetaGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sentenceIdBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  sentenceIdText: {
    fontSize: 12,
    fontWeight: '800',
  },
  sentenceLevelPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  sentenceLevelText: {
    fontSize: 11,
    fontWeight: '800',
  },
  sentenceEnglishText: {
    fontWeight: '700',
  },
  sentenceTurkishText: {
    fontWeight: '500',
  },
  quarterEllipsisWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  quarterEllipsisLine: {
    flex: 1,
    height: 1,
  },
  quarterEllipsisDots: {
    fontSize: 22,
    lineHeight: 22,
    fontWeight: '900',
    letterSpacing: 4,
  },
  practiceCtaButton: {
    marginTop: 6,
    height: 54,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...createShadowStyle({
      color: '#2563eb',
      offset: { width: 0, height: 10 },
      opacity: 0.22,
      radius: 16,
      elevation: 4,
    }),
  },
  practiceCtaButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
});
