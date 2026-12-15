import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SpotlightRect } from '@/src/components/SpotlightCoachOverlay';
import { TutorialTargetId } from '@/src/data/tutorialData';
import { getAppTheme } from '@/src/theme';
import { DashboardSummaryResponse } from '@/src/types/auth';
import { AppFontScale, FONT_SCALE_MULTIPLIERS } from '@/src/types/preferences';
import { getFirstName } from '@/src/utils/formatters';
import { createShadowStyle } from '@/src/utils/platformStyles';

type DashboardHomeScreenProps = {
  userName: string;
  isDarkMode?: boolean;
  fontScale?: AppFontScale;
  summary: DashboardSummaryResponse | null;
  loading: boolean;
  error: string;
  hasPendingStudy: boolean;
  activeTutorialTargetId?: TutorialTargetId | null;
  onTutorialTargetRect?: (targetId: TutorialTargetId, rect: SpotlightRect) => void;
  onRefresh: () => void;
  onStartStudy: () => void;
  onOpenWordChain: () => void;
  onOpenPractice: () => void;
  onOpenWordle: () => void;
  onOpenLibrary: () => void;
};

const dayFormatter = new Intl.DateTimeFormat('tr-TR', { weekday: 'short' });

export function DashboardHomeScreen({
  userName,
  isDarkMode = false,
  fontScale = 'normal',
  summary,
  loading,
  error,
  hasPendingStudy,
  activeTutorialTargetId = null,
  onTutorialTargetRect,
  onRefresh,
  onStartStudy,
  onOpenWordChain,
  onOpenPractice,
  onOpenWordle,
  onOpenLibrary,
}: Readonly<DashboardHomeScreenProps>) {
  const insets = useSafeAreaInsets();
  const theme = getAppTheme(isDarkMode);
  const fontMultiplier = FONT_SCALE_MULTIPLIERS[fontScale];
  const weeklyActivity = summary?.weeklyActivity ?? [];
  const maxDailyRecall = Math.max(1, ...weeklyActivity.map((day) => day.recalledWords));
  const levelProgress = Math.max(0, Math.min(100, summary?.levelProgressPercentage ?? 0));

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const targetRefs = useRef<Partial<Record<TutorialTargetId, ComponentRef<typeof View> | null>>>({});
  const targetYRef = useRef<Partial<Record<TutorialTargetId, number>>>({});

  useEffect(() => {
    if (
      !activeTutorialTargetId ||
      !onTutorialTargetRect ||
      !activeTutorialTargetId.startsWith('home-')
    ) {
      return undefined;
    }

    const targetY = targetYRef.current[activeTutorialTargetId];
    const isTopTarget =
      activeTutorialTargetId === 'home-header' || activeTutorialTargetId === 'home-metrics';
    const fallbackScrollY = typeof targetY === 'number' ? Math.max(0, targetY - (insets.top + 88)) : 0;
    const desiredScrollY = isTopTarget ? 0 : fallbackScrollY;

    scrollRef.current?.scrollTo({ y: desiredScrollY, animated: true });

    const borderRadiusMap: Partial<Record<TutorialTargetId, number>> = {
      'home-header': 14,
      'home-metrics': 14,
      'home-weekly': 16,
      'home-level-quick': 14,
      'home-start': 12,
    };

    const measureTarget = () => {
      const node = targetRefs.current[activeTutorialTargetId];
      if (!node || typeof node.measureInWindow !== 'function') {
        return;
      }

      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          onTutorialTargetRect(activeTutorialTargetId, {
            x,
            y,
            width,
            height,
            borderRadius: borderRadiusMap[activeTutorialTargetId] ?? 14,
          });
        }
      });
    };

    const timer = setTimeout(measureTarget, 320);
    return () => {
      clearTimeout(timer);
    };
  }, [activeTutorialTargetId, insets.top, onTutorialTargetRect]);

  const defaultStartLabel = hasPendingStudy ? 'Devam et' : 'Başla';
  const startButtonLabel = summary?.isDailyWordLimitReached ? "Premium'a yükselt" : defaultStartLabel;

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.screen, { backgroundColor: theme.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, 16) + 12 },
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={onRefresh}
          tintColor={theme.accent}
          progressBackgroundColor={theme.surface}
        />
      }>
      <View
        ref={(node) => {
          targetRefs.current['home-header'] = node;
        }}
        collapsable={false}
        onLayout={(event) => {
          targetYRef.current['home-header'] = event.nativeEvent.layout.y;
        }}
        style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <View style={styles.headerStreakRow}>
            <Ionicons name="flame" size={15} color="#f97316" />
            <Text style={[styles.headerStreakText, { color: theme.muted, fontSize: 13 * fontMultiplier }]}>
              {summary?.currentStreakDays ?? 0} günlük seri
            </Text>
          </View>
          <Text style={[styles.greeting, { color: theme.text, fontSize: 27 * fontMultiplier }]}>
            Merhaba, {getFirstName(summary?.userName ?? userName)}
          </Text>
        </View>
        <View style={[styles.levelBadge, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.levelBadgeCaption, { color: theme.muted }]}>SEVİYE</Text>
          <Text style={[styles.levelBadgeValue, { color: theme.accent }]}>{summary?.currentLevel ?? 'A1'}</Text>
        </View>
      </View>

      {error ? (
        <View
          style={[
            styles.errorCard,
            { backgroundColor: theme.dangerSoft, borderColor: isDarkMode ? '#7f1d1d' : '#fecaca' },
          ]}>
          <Ionicons name="cloud-offline-outline" size={22} color="#b91c1c" />
          <View style={styles.errorCopy}>
            <Text style={styles.errorTitle}>Anasayfa verileri alınamadı</Text>
            <Text style={styles.errorText}>{error}</Text>
          </View>
          <Pressable style={[styles.retryButton, { backgroundColor: theme.surface }]} onPress={onRefresh}>
            <Ionicons name="refresh" size={18} color="#b91c1c" />
          </Pressable>
        </View>
      ) : null}

      {loading && !summary ? (
        <View style={[styles.loadingCard, { backgroundColor: theme.surface }]}>
          <ActivityIndicator color={theme.accent} />
          <Text style={[styles.loadingText, { color: theme.muted }]}>İlerlemen hazırlanıyor...</Text>
        </View>
      ) : null}

      <View
        ref={(node) => {
          targetRefs.current['home-metrics'] = node;
        }}
        collapsable={false}
        onLayout={(event) => {
          targetYRef.current['home-metrics'] = event.nativeEvent.layout.y;
        }}
        style={styles.metricsRow}>
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.metricIcon, isDarkMode ? { backgroundColor: theme.accentSoft } : styles.metricIconBlue]}>
            <Ionicons name="layers-outline" size={20} color="#2563eb" />
          </View>
          <Text style={[styles.metricValue, { color: theme.text }]}>{summary?.learningWords ?? 0}</Text>
          <Text style={[styles.metricLabel, { color: theme.muted }]}>Öğreniliyor</Text>
        </View>
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.metricIcon, isDarkMode ? { backgroundColor: theme.successSoft } : styles.metricIconGreen]}>
            <Ionicons name="checkmark-done" size={20} color="#059669" />
          </View>
          <Text style={[styles.metricValue, { color: theme.text }]}>{summary?.learnedWords ?? 0}</Text>
          <Text style={[styles.metricLabel, { color: theme.muted }]}>Öğrenildi</Text>
        </View>
      </View>

      <View
        ref={(node) => {
          targetRefs.current['home-weekly'] = node;
        }}
        collapsable={false}
        onLayout={(event) => {
          targetYRef.current['home-weekly'] = event.nativeEvent.layout.y;
        }}
        style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionEyebrow, { color: theme.accent }]}>SON 7 GÜN</Text>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Haftalık ritmin</Text>
          </View>
          <View style={styles.weeklyTotalPill}>
            <Text style={[styles.weeklyTotal, { color: theme.text }]}>{summary?.weeklyRecallCount ?? 0}</Text>
            <Text style={[styles.weeklyTotalLabel, { color: theme.muted }]}>hatırlama</Text>
          </View>
        </View>
        <View style={styles.chartRow}>
          {weeklyActivity.length > 0 ? (
            weeklyActivity.map((day) => {
              const value = day.recalledWords;
              const barHeight = value === 0 ? 6 : Math.max(14, (value / maxDailyRecall) * 68);
              const date = new Date(day.date);

              return (
                <View key={day.date} style={styles.chartColumn}>
                  <Text style={[styles.chartValue, { color: theme.muted }]}>{value || '·'}</Text>
                  <View style={[styles.chartTrack, { backgroundColor: theme.surfaceSoft }]}>
                    <View style={[styles.chartBar, { height: barHeight }]} />
                  </View>
                  <Text style={[styles.chartLabel, { color: theme.muted }]}>
                    {dayFormatter.format(date).replace('.', '').slice(0, 3)}
                  </Text>
                </View>
              );
            })
          ) : (
            <Text style={[styles.emptyText, { color: theme.muted }]}>İlk çalışmandan sonra haftalık ritmin burada görünecek.</Text>
          )}
        </View>
      </View>

      <View
        ref={(node) => {
          targetRefs.current['home-start'] = node;
        }}
        collapsable={false}
        onLayout={(event) => {
          targetYRef.current['home-start'] = event.nativeEvent.layout.y;
        }}>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.startButton,
            summary?.isDailyWordLimitReached ? styles.startButtonLimit : null,
            pressed ? styles.startButtonPressed : null,
          ]}
          onPress={onStartStudy}>
          <Text style={[styles.startButtonText, { fontSize: 16 * fontMultiplier }]}>
            {startButtonLabel}
          </Text>
          <Ionicons
            name={summary?.isDailyWordLimitReached ? 'lock-closed' : 'arrow-forward'}
            size={20}
            color="#ffffff"
          />
        </Pressable>
      </View>

      <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionEyebrow, { color: theme.accent }]}>SEVİYE YOLCULUĞU</Text>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{summary?.currentLevel ?? 'A1'} sözlüğü</Text>
          </View>
          <Text style={[styles.progressPercentage, { color: theme.accent }]}>%{levelProgress}</Text>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: theme.surfaceSoft }]}>
          <View style={[styles.progressFill, { width: `${levelProgress}%` }]} />
        </View>
        <View style={styles.progressMetaRow}>
          <Text style={[styles.progressMeta, { color: theme.muted }]}>
            {summary?.learnedWordsAtLevel ?? 0} kelime öğrenildi
          </Text>
          <Text style={[styles.progressMeta, { color: theme.muted }]}>{summary?.totalWordsAtLevel ?? 0} kelime toplam</Text>
        </View>
      </View>

      <View
        ref={(node) => {
          targetRefs.current['home-level-quick'] = node;
        }}
        collapsable={false}
        onLayout={(event) => {
          targetYRef.current['home-level-quick'] = event.nativeEvent.layout.y;
        }}
        style={styles.quickSection}>
        <View style={styles.sectionHeaderSimple}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Hızlı erişim</Text>
          <Text style={[styles.sectionHint, { color: theme.muted }]}>Ne yapmak istersin?</Text>
        </View>
        <View style={styles.quickGrid}>
          <QuickAction
            icon="book-outline"
            color="#2563eb"
            background="#eff6ff"
            title="Hikâye oluştur"
            subtitle="Kelimelerinden hikâye"
            onPress={onOpenWordChain}
            isDarkMode={isDarkMode}
          />
          <QuickAction
            icon="chatbubble-ellipses-outline"
            color="#7c3aed"
            background="#f5f3ff"
            title="Pratik"
            subtitle="Bilgini sına"
            onPress={onOpenPractice}
            isDarkMode={isDarkMode}
          />
          <QuickAction
            icon="grid-outline"
            color="#d97706"
            background="#fffbeb"
            title="Wordle"
            subtitle="Kelime oyunu"
            onPress={onOpenWordle}
            isDarkMode={isDarkMode}
          />
          <QuickAction
            icon="library-outline"
            color="#0f766e"
            background="#f0fdfa"
            title="Kütüphane"
            subtitle="Kayıtlı içerikler"
            onPress={onOpenLibrary}
            isDarkMode={isDarkMode}
          />
        </View>
      </View>

      <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.sectionHeaderSimple}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Son çalışılan kelimeler</Text>
          <Text style={[styles.sectionHint, { color: theme.muted }]}>Öğrenme sırandaki güncel durum</Text>
        </View>
        {summary?.recentWords.length ? (
          <View style={styles.wordList}>
            {summary.recentWords.map((word) => (
              <View key={word.wordId} style={[styles.wordRow, { borderBottomColor: theme.divider }]}>
                <View style={[styles.wordInitial, { backgroundColor: theme.accentSoft }]}>
                  <Text style={[styles.wordInitialText, { color: theme.accent }]}>{word.englishWord.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.wordCopy}>
                  <Text style={[styles.englishWord, { color: theme.text }]}>{word.englishWord}</Text>
                  <Text style={[styles.turkishWord, { color: theme.muted }]}>{word.turkishWord}</Text>
                </View>
                <View style={styles.wordProgressWrap}>
                  <Text style={[styles.wordStage, { color: theme.muted }]}>{word.stage}</Text>
                  <View style={[styles.wordProgressTrack, { backgroundColor: theme.surfaceSoft }]}>
                    <View
                      style={[styles.wordProgressFill, { width: `${word.progressPercentage}%` }]}
                    />
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={[styles.wordsEmptyState, { backgroundColor: theme.surfaceAlt }]}>
            <Ionicons name="book-outline" size={28} color={theme.subtle} />
            <Text style={[styles.emptyText, { color: theme.muted }]}>
              Henüz çalışılan kelime yok. İlk kartlarını açarak öğrenme yolculuğunu başlat.
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

type QuickActionProps = {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  background: string;
  title: string;
  subtitle: string;
  onPress: () => void;
  isDarkMode?: boolean;
};

function QuickAction({
  icon,
  color,
  background,
  title,
  subtitle,
  onPress,
  isDarkMode = false,
}: Readonly<QuickActionProps>) {
  const theme = getAppTheme(isDarkMode);

  return (
    <Pressable
      style={[
        styles.quickCard,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
        },
      ]}
      onPress={onPress}>
      <View style={[styles.quickIcon, { backgroundColor: isDarkMode ? theme.surfaceSoft : background }]}>
        <Ionicons name={icon} size={23} color={color} />
      </View>
      <View style={styles.quickCopy}>
        <Text style={[styles.quickTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.quickSubtitle, { color: theme.muted }]}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={theme.subtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f0f0c9',
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 108,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerCopy: {
    flex: 1,
    gap: 3,
  },
  headerStreakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerStreakText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '700',
  },
  greeting: {
    color: '#0f172a',
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '900',
  },
  levelBadge: {
    minWidth: 64,
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  levelBadgeCaption: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  levelBadgeValue: {
    marginTop: 1,
    color: '#2563eb',
    fontSize: 20,
    fontWeight: '900',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 12,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorCopy: {
    flex: 1,
    gap: 2,
  },
  errorTitle: {
    color: '#991b1b',
    fontSize: 13,
    fontWeight: '800',
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 12,
    lineHeight: 17,
  },
  retryButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  startButton: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    ...createShadowStyle({
      color: '#1d4ed8',
      offset: { width: 0, height: 8 },
      opacity: 0.2,
      radius: 16,
      elevation: 4,
    }),
  },
  startButtonLimit: {
    backgroundColor: '#d97706',
  },
  startButtonPressed: {
    opacity: 0.9,
  },
  startButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 62,
    borderRadius: 12,
    backgroundColor: '#ffffff',
  },
  loadingText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    minHeight: 134,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e6edf6',
  },
  metricIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  metricIconBlue: {
    backgroundColor: '#eff6ff',
  },
  metricIconGreen: {
    backgroundColor: '#ecfdf5',
  },
  metricValue: {
    marginTop: 11,
    color: '#0f172a',
    fontSize: 24,
    fontWeight: '900',
  },
  metricLabel: {
    marginTop: 2,
    color: '#64748b',
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
  },
  sectionCard: {
    padding: 18,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e6edf6',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionHeaderSimple: {
    gap: 3,
  },
  sectionEyebrow: {
    color: '#2563eb',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  sectionTitle: {
    marginTop: 3,
    color: '#0f172a',
    fontSize: 19,
    fontWeight: '900',
  },
  sectionHint: {
    color: '#64748b',
    fontSize: 12,
    lineHeight: 17,
  },
  weeklyTotalPill: {
    alignItems: 'flex-end',
  },
  weeklyTotal: {
    color: '#0f172a',
    fontSize: 22,
    fontWeight: '900',
  },
  weeklyTotalLabel: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
  },
  chartRow: {
    minHeight: 116,
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
  },
  chartColumn: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  chartValue: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
  },
  chartTrack: {
    height: 68,
    width: 18,
    borderRadius: 9,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: '#eff6ff',
  },
  chartBar: {
    width: '100%',
    borderRadius: 9,
    backgroundColor: '#3b82f6',
  },
  chartLabel: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  progressPercentage: {
    color: '#2563eb',
    fontSize: 24,
    fontWeight: '900',
  },
  progressTrack: {
    height: 10,
    marginTop: 20,
    overflow: 'hidden',
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
  },
  progressFill: {
    height: '100%',
    minWidth: 3,
    borderRadius: 999,
    backgroundColor: '#2563eb',
  },
  progressMetaRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressMeta: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '600',
  },
  quickSection: {
    gap: 12,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickCard: {
    width: '48%',
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e6edf6',
  },
  quickIcon: {
    width: 40,
    height: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  quickCopy: {
    flex: 1,
    gap: 2,
  },
  quickTitle: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '900',
  },
  quickSubtitle: {
    color: '#64748b',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '600',
  },
  wordList: {
    marginTop: 14,
    gap: 2,
  },
  wordRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#eef2f7',
  },
  wordInitial: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#eff6ff',
  },
  wordInitialText: {
    color: '#2563eb',
    fontSize: 17,
    fontWeight: '900',
  },
  wordCopy: {
    flex: 1,
    gap: 2,
  },
  englishWord: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '900',
  },
  turkishWord: {
    color: '#64748b',
    fontSize: 12,
  },
  wordProgressWrap: {
    width: 76,
    alignItems: 'flex-end',
    gap: 5,
  },
  wordStage: {
    color: '#475569',
    fontSize: 10,
    fontWeight: '800',
  },
  wordProgressTrack: {
    width: 64,
    height: 5,
    overflow: 'hidden',
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
  },
  wordProgressFill: {
    height: '100%',
    minWidth: 2,
    borderRadius: 999,
    backgroundColor: '#3b82f6',
  },
  wordsEmptyState: {
    minHeight: 104,
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
  },
  emptyText: {
    flex: 1,
    color: '#64748b',
    fontSize: 12,
    lineHeight: 18,
  },
});
