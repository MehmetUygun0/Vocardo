import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/src/components/BackButton';
import { getAppTheme } from '@/src/theme';
import { createShadowStyle } from '@/src/utils/platformStyles';
import {
  readWordChainUsageInfo,
  WORD_CHAIN_DAILY_LIMIT,
} from '@/src/utils/wordChainStorage';

type WordChainScreenProps = {
  accessToken: string;
  userName: string;
  isDarkMode?: boolean;
  isGenerating: boolean;
  generationError?: string;
  onBack: () => void;
  onCreateInBackground: () => void;
  onGoToHistory?: (storyId?: string) => void;
};

const USAGE_SEGMENTS = Array.from({ length: WORD_CHAIN_DAILY_LIMIT }, (_, idx) => idx + 1);

function getWordChainButtonLabel(isGenerating: boolean, isLimitReached: boolean): string {
  if (isGenerating) {
    return 'Hazırlanıyor...';
  }
  return isLimitReached ? 'Bugünkü hak doldu' : 'Yeni hikâye hazırla';
}

type WordChainUsageCardProps = {
  usedCount: number;
  remainingCount: number;
  isLimitReached: boolean;
  theme: ReturnType<typeof getAppTheme>;
};

function WordChainUsageCard({
  usedCount,
  remainingCount,
  isLimitReached,
  theme,
}: Readonly<WordChainUsageCardProps>) {
  const accentColor = isLimitReached ? theme.warning : theme.accent;
  const accentSoftBg = isLimitReached ? theme.warningSoft : theme.accentSoft;

  return (
    <View
      style={[
        styles.usageCard,
        {
          backgroundColor: theme.surfaceAlt,
          borderColor: isLimitReached ? theme.warning : theme.border,
        },
      ]}>
      <View style={styles.usageHeaderRow}>
        <View style={styles.usageLabelRow}>
          <View style={[styles.usageIconBadge, { backgroundColor: accentSoftBg }]}>
            <Ionicons
              name={isLimitReached ? 'lock-closed' : 'sparkles'}
              size={15}
              color={accentColor}
            />
          </View>
          <Text style={[styles.usageLabel, { color: theme.text }]}>Günlük hikâye hakkı</Text>
        </View>

        <View style={[styles.usageBadge, { backgroundColor: accentSoftBg }]}>
          <Text style={[styles.usageBadgeText, { color: accentColor }]}>
            {isLimitReached ? 'Limit doldu' : `${remainingCount} hak kaldı`}
          </Text>
        </View>
      </View>

      <View style={styles.usageBarRow}>
        {USAGE_SEGMENTS.map((segment) => {
          const isUsedSegment = segment <= usedCount;
          return (
            <View
              key={`usage-segment-${segment}`}
              style={[
                styles.usageSegment,
                { backgroundColor: isUsedSegment ? accentColor : theme.border },
              ]}
            />
          );
        })}
      </View>

      <Text style={[styles.usageCaption, { color: theme.muted }]}>
        Bugün {usedCount} / {WORD_CHAIN_DAILY_LIMIT} kullanım
      </Text>
    </View>
  );
}

type WordChainReadyCardProps = {
  isDarkMode: boolean;
  theme: ReturnType<typeof getAppTheme>;
  usedCount: number;
  remainingCount: number;
  isLimitReached: boolean;
  isGenerating: boolean;
  visibleError: string;
  onCreatePress: () => void;
  onGoToHistory?: (storyId?: string) => void;
};

function WordChainReadyCard({
  isDarkMode,
  theme,
  usedCount,
  remainingCount,
  isLimitReached,
  isGenerating,
  visibleError,
  onCreatePress,
  onGoToHistory,
}: Readonly<WordChainReadyCardProps>) {
  const isActionDisabled = isGenerating || isLimitReached;

  return (
    <>
      <View style={[styles.storyIcon, { backgroundColor: isDarkMode ? '#2e1065' : '#f5f3ff' }]}>
        <Ionicons name="book" size={30} color={isDarkMode ? '#c4b5fd' : '#7c3aed'} />
        <View style={styles.storyIconSparkle}>
          <Ionicons name="sparkles" size={13} color="#ffffff" />
        </View>
      </View>
      <Text style={[styles.stateTitle, { color: theme.text }]}>Yeni hikâye oluştur</Text>
      <Text style={[styles.stateSubtitle, { color: theme.muted }]}>
        Öğrendiğin kelimelerden sana özel kısa bir İngilizce hikâye oluşturur.
      </Text>

      <WordChainUsageCard
        usedCount={usedCount}
        remainingCount={remainingCount}
        isLimitReached={isLimitReached}
        theme={theme}
      />

      {isGenerating ? (
        <>
          <View style={[styles.generatingBanner, { backgroundColor: theme.accentSoft }]}>
            <Ionicons name="time-outline" size={16} color={theme.accent} />
            <Text style={[styles.generatingBannerText, { color: theme.accent }]}>
              Hikâyen hazırlanıyor, hazır olduğunda bildirim alacaksın.
            </Text>
          </View>
          <Pressable
            style={[
              styles.secondaryButton,
              { backgroundColor: theme.surface, borderColor: theme.accent },
            ]}
            onPress={() => onGoToHistory?.()}>
            <Text style={[styles.secondaryButtonText, { color: theme.accent }]}>
              Geçmiş hikâyelere dön
            </Text>
          </Pressable>
        </>
      ) : null}
      {visibleError ? <Text style={styles.inlineError}>{visibleError}</Text> : null}

      <Pressable
        style={[
          styles.primaryButton,
          isActionDisabled ? styles.disabledButton : null,
          isActionDisabled
            ? { backgroundColor: theme.disabled, borderColor: theme.border }
            : null,
        ]}
        onPress={onCreatePress}
        disabled={isActionDisabled}>
        <Ionicons
          name={isGenerating ? 'hourglass-outline' : 'sparkles'}
          size={18}
          color={isActionDisabled ? theme.subtle : '#ffffff'}
        />
        <Text
          style={[
            styles.primaryButtonText,
            isActionDisabled ? styles.disabledButtonText : null,
          ]}>
          {getWordChainButtonLabel(isGenerating, isLimitReached)}
        </Text>
      </Pressable>
    </>
  );
}

export function WordChainScreen({
  accessToken,
  userName,
  isDarkMode = false,
  isGenerating,
  generationError = '',
  onBack,
  onCreateInBackground,
  onGoToHistory,
}: Readonly<WordChainScreenProps>) {
  const insets = useSafeAreaInsets();
  const theme = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);
  const [usedCount, setUsedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!accessToken || isGenerating) {
      return undefined;
    }

    let isActive = true;

    const loadUsage = async () => {
      try {
        const usageInfo = await readWordChainUsageInfo(userName);
        if (isActive) {
          setUsedCount(usageInfo.count);
          setLocalError('');
        }
      } catch {
        if (isActive) {
          setLocalError('Hikâye Oluştur bilgileri yüklenemedi.');
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    void loadUsage();

    return () => {
      isActive = false;
    };
  }, [accessToken, isGenerating, userName]);

  const handleCreatePress = () => {
    if (isGenerating) {
      return;
    }

    if (usedCount >= WORD_CHAIN_DAILY_LIMIT) {
      setLocalError('Bugünkü 3 hikâye oluşturma hakkını kullandın. Hikâyelerine Kütüphane sayfasından bakabilirsin.');
      return;
    }

    setLocalError('');
    onCreateInBackground();
  };

  const visibleError = generationError || localError;
  const remainingCount = Math.max(0, WORD_CHAIN_DAILY_LIMIT - usedCount);
  const isLimitReached = usedCount >= WORD_CHAIN_DAILY_LIMIT;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8, minHeight: 56 + insets.top + 8 }]}>
        <View style={styles.headerSideLeft}>
          <BackButton onPress={onBack} isDarkMode={isDarkMode} />
        </View>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          Hikâye Oluştur
        </Text>
        <View style={styles.headerSideRight}>
          <View style={[styles.counterPill, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.counterText, { color: theme.accent }]}>
              {usedCount}/{WORD_CHAIN_DAILY_LIMIT}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.centerState}>
        <View style={[styles.stateCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {loading ? (
            <>
              <Text style={[styles.stateTitle, { color: theme.text }]}>Hikâye Oluştur hazırlanıyor...</Text>
              <Text style={[styles.stateSubtitle, { color: theme.muted }]}>Kullanım bilgileri kontrol ediliyor.</Text>
            </>
          ) : (
            <WordChainReadyCard
              isDarkMode={isDarkMode}
              theme={theme}
              usedCount={usedCount}
              remainingCount={remainingCount}
              isLimitReached={isLimitReached}
              isGenerating={isGenerating}
              visibleError={visibleError}
              onCreatePress={handleCreatePress}
              onGoToHistory={onGoToHistory}
            />
          )}
        </View>
      </View>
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
  headerSideLeft: {
    minWidth: 76,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerSideRight: {
    minWidth: 76,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  counterPill: {
    minWidth: 62,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '900',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  stateCard: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
    gap: 14,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e6edf6',
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 10 },
      opacity: 0.12,
      radius: 18,
      elevation: 4,
    }),
  },
  storyIcon: {
    width: 58,
    height: 58,
    borderRadius: 14,
    backgroundColor: '#f5f3ff',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  storyIconSparkle: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  stateTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: '#64748b',
    textAlign: 'center',
  },
  usageCard: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
    marginTop: 2,
  },
  usageHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  usageLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  usageIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  usageLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  usageBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  usageBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  usageBarRow: {
    flexDirection: 'row',
    gap: 8,
  },
  usageSegment: {
    flex: 1,
    height: 7,
    borderRadius: 999,
  },
  usageCaption: {
    fontSize: 12,
    fontWeight: '600',
  },
  generatingBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  generatingBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  inlineError: {
    color: '#b91c1c',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    fontWeight: '700',
  },
  primaryButton: {
    width: '100%',
    height: 54,
    paddingHorizontal: 24,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  disabledButton: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  disabledButtonText: {
    color: '#94a3b8',
  },
  secondaryButton: {
    width: '100%',
    height: 54,
    paddingHorizontal: 24,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#2563eb',
    fontSize: 15,
    fontWeight: '800',
  },
});
