import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { AppTheme } from '@/src/theme';
import { ActivityRewardResponse } from '@/src/types/auth';
import { createShadowStyle } from '@/src/utils/platformStyles';

type StudyCompletionCelebrationProps = {
  theme: AppTheme;
  totalCards: number;
  knownCount: number;
  newWordsCount: number;
  reviewWordsCount: number;
  submittingResults: boolean;
  submitError: string;
  reward: ActivityRewardResponse | null;
  onRetrySubmit: () => void;
  onBack: () => void;
};

const SPARKLE_PARTICLES = [
  { angle: -Math.PI / 2, distance: 66, size: 10, color: '#2563eb' },
  { angle: -Math.PI / 4, distance: 74, size: 8, color: '#16a34a' },
  { angle: 0, distance: 68, size: 10, color: '#f59e0b' },
  { angle: Math.PI / 4, distance: 72, size: 8, color: '#ec4899' },
  { angle: Math.PI / 2, distance: 64, size: 9, color: '#60a5fa' },
  { angle: (3 * Math.PI) / 4, distance: 72, size: 8, color: '#16a34a' },
  { angle: Math.PI, distance: 68, size: 10, color: '#f59e0b' },
  { angle: (-3 * Math.PI) / 4, distance: 74, size: 8, color: '#8b5cf6' },
];

function getMotivationalHeadline(totalCards: number, knownCount: number) {
  if (totalCards > 0 && knownCount === totalCards) {
    return 'Müthiş bir seri!';
  }

  if (totalCards > 0 && knownCount >= Math.ceil(totalCards * 0.6)) {
    return 'Harika gidiyorsun!';
  }

  return 'Güzel bir çalışma!';
}

function getMotivationalSummary(newWordsCount: number, reviewWordsCount: number, totalCards: number) {
  if (newWordsCount > 0 && reviewWordsCount > 0) {
    return `Bugün ${newWordsCount} yeni kelime öğrendin ve ${reviewWordsCount} kelimeyi tekrar ettin.`;
  }

  if (newWordsCount > 0) {
    return `Bugün ${newWordsCount} yeni kelime öğrendin!`;
  }

  if (reviewWordsCount > 0) {
    return `Bugün ${reviewWordsCount} kelimeyi tekrar ettin!`;
  }

  return `Bugün ${totalCards} kelime kartını tamamladın!`;
}

type AnimatedCountNumberProps = {
  target: number;
  delayMs?: number;
  style?: StyleProp<TextStyle>;
};

function AnimatedCountNumber({ target, delayMs = 200, style }: AnimatedCountNumberProps) {
  const safeTarget = Math.max(0, Math.round(target));
  const [displayValue, setDisplayValue] = useState(safeTarget > 0 ? 1 : 0);
  const [slideY] = useState(() => new Animated.Value(safeTarget > 0 ? -10 : 0));
  const [tickOpacity] = useState(() => new Animated.Value(safeTarget > 0 ? 0.3 : 1));

  useEffect(() => {
    if (safeTarget <= 0) {
      slideY.setValue(0);
      tickOpacity.setValue(1);
      return;
    }

    let cancelled = false;
    let stepTimer: ReturnType<typeof setTimeout> | undefined;

    const animateStep = (stepDuration: number) => {
      slideY.setValue(-9);
      tickOpacity.setValue(0.3);
      Animated.parallel([
        Animated.timing(slideY, {
          toValue: 0,
          duration: Math.min(120, Math.max(45, stepDuration)),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(tickOpacity, {
          toValue: 1,
          duration: Math.min(120, Math.max(45, stepDuration)),
          useNativeDriver: true,
        }),
      ]).start();
    };

    const totalDuration = Math.min(1450, Math.max(650, safeTarget * 115));
    let current = 1;

    const scheduleNext = () => {
      if (cancelled || current >= safeTarget) {
        return;
      }

      const progress = current / safeTarget;
      const baseStep = totalDuration / safeTarget;
      const stepDelay = Math.round(baseStep * (0.65 + progress * 0.7));

      stepTimer = setTimeout(() => {
        if (cancelled) {
          return;
        }
        current += 1;
        setDisplayValue(current);
        animateStep(stepDelay);
        scheduleNext();
      }, stepDelay);
    };

    const startTimer = setTimeout(() => {
      if (cancelled) {
        return;
      }
      setDisplayValue(1);
      animateStep(90);
      scheduleNext();
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      if (stepTimer) {
        clearTimeout(stepTimer);
      }
    };
  }, [delayMs, safeTarget, slideY, tickOpacity]);

  return (
    <View style={styles.countViewport}>
      <Animated.Text
        style={[
          style,
          {
            opacity: tickOpacity,
            transform: [{ translateY: slideY }],
          },
        ]}>
        {safeTarget <= 0 ? 0 : displayValue}
      </Animated.Text>
    </View>
  );
}

export function StudyCompletionCelebration({
  theme,
  totalCards,
  knownCount,
  newWordsCount,
  reviewWordsCount,
  submittingResults,
  submitError,
  reward,
  onRetrySubmit,
  onBack,
}: StudyCompletionCelebrationProps) {
  const [badgeScale] = useState(() => new Animated.Value(0.55));
  const [badgeSlideY] = useState(() => new Animated.Value(-26));
  const [badgeOpacity] = useState(() => new Animated.Value(0));
  const [haloScale] = useState(() => new Animated.Value(1));
  const [haloOpacity] = useState(() => new Animated.Value(0.4));
  const [sparkleProgress] = useState(() => new Animated.Value(0));
  const [headerProgress] = useState(() => new Animated.Value(0));
  const [statsProgress] = useState(() => new Animated.Value(0));
  const [footerProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let secondPulseTimer: ReturnType<typeof setTimeout> | undefined;

    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      secondPulseTimer = setTimeout(() => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }, 210);
    }

    const entranceAnimation = Animated.parallel([
      Animated.timing(badgeOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(badgeSlideY, {
        toValue: 0,
        duration: 580,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(badgeScale, {
        toValue: 1,
        friction: 7,
        tension: 52,
        useNativeDriver: true,
      }),
      Animated.timing(sparkleProgress, {
        toValue: 1,
        duration: 1050,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.stagger(220, [
        Animated.timing(headerProgress, {
          toValue: 1,
          duration: 560,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(statsProgress, {
          toValue: 1,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(footerProgress, {
          toValue: 1,
          duration: 560,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 1.24,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.14,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 1,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.42,
            duration: 950,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ])
    );

    entranceAnimation.start();
    haloLoop.start();

    return () => {
      if (secondPulseTimer) {
        clearTimeout(secondPulseTimer);
      }
      entranceAnimation.stop();
      haloLoop.stop();
    };
  }, [
    badgeOpacity,
    badgeScale,
    badgeSlideY,
    footerProgress,
    haloOpacity,
    haloScale,
    headerProgress,
    sparkleProgress,
    statsProgress,
  ]);

  const headline = getMotivationalHeadline(totalCards, knownCount);
  const summaryText = getMotivationalSummary(newWordsCount, reviewWordsCount, totalCards);

  const primaryStatValue = newWordsCount > 0 ? newWordsCount : reviewWordsCount;
  const primaryStatLabel = newWordsCount > 0 ? 'Yeni kelime' : 'Tekrar edilen';
  const primaryStatIcon: keyof typeof Ionicons.glyphMap =
    newWordsCount > 0 ? 'sparkles' : 'repeat';

  const showSeparateReviewStat = newWordsCount > 0 && reviewWordsCount > 0;
  const secondaryStatValue = showSeparateReviewStat ? reviewWordsCount : knownCount;
  const secondaryStatLabel = showSeparateReviewStat ? 'Tekrar edilen' : 'Bildiğin';
  const secondaryStatIcon: keyof typeof Ionicons.glyphMap =
    showSeparateReviewStat ? 'repeat' : 'checkmark-circle';

  const headerStyle = {
    opacity: headerProgress,
    transform: [
      {
        translateY: headerProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [44, 0],
        }),
      },
    ],
  };

  const statsStyle = {
    opacity: statsProgress,
    transform: [
      {
        translateY: statsProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [52, 0],
        }),
      },
      {
        scale: statsProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.96, 1],
        }),
      },
    ],
  };

  const footerStyle = {
    opacity: footerProgress,
    transform: [
      {
        translateY: footerProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [42, 0],
        }),
      },
    ],
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      <View style={styles.heroWrap}>
        {SPARKLE_PARTICLES.map((particle, index) => {
          const translateX = sparkleProgress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, Math.cos(particle.angle) * particle.distance],
          });
          const translateY = sparkleProgress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, Math.sin(particle.angle) * particle.distance],
          });
          const scale = sparkleProgress.interpolate({
            inputRange: [0, 0.45, 1],
            outputRange: [0.2, 1.2, 0.75],
          });
          const opacity = sparkleProgress.interpolate({
            inputRange: [0, 0.25, 0.8, 1],
            outputRange: [0, 1, 0.9, 0],
          });

          return (
            <Animated.View
              key={index}
              pointerEvents="none"
              style={[
                styles.sparkleDot,
                {
                  width: particle.size,
                  height: particle.size,
                  borderRadius: particle.size / 2,
                  backgroundColor: particle.color,
                  opacity,
                  transform: [{ translateX }, { translateY }, { scale }],
                },
              ]}
            />
          );
        })}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.haloRing,
            {
              backgroundColor: theme.successSoft,
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />

        <Animated.View
          style={[
            styles.trophyBadge,
            {
              backgroundColor: theme.success,
              opacity: badgeOpacity,
              transform: [{ translateY: badgeSlideY }, { scale: badgeScale }],
            },
          ]}>
          <Ionicons name="trophy" size={42} color="#ffffff" />
        </Animated.View>
      </View>

      <Animated.View style={[styles.headerBlock, headerStyle]}>
        <Text style={[styles.headline, { color: theme.text }]}>{headline}</Text>
        <Text style={[styles.summaryText, { color: theme.textSoft }]}>{summaryText}</Text>
      </Animated.View>

      <Animated.View style={[styles.statsWrap, statsStyle]}>
        <View style={styles.statsRow}>
          <View
            style={[
              styles.statCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View style={[styles.statIconWrap, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name={primaryStatIcon} size={20} color={theme.accent} />
            </View>
            <AnimatedCountNumber
              target={primaryStatValue}
              delayMs={420}
              style={[styles.statValue, { color: theme.text }]}
            />
            <Text style={[styles.statLabel, { color: theme.muted }]}>{primaryStatLabel}</Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View style={[styles.statIconWrap, { backgroundColor: theme.successSoft }]}>
              <Ionicons name={secondaryStatIcon} size={20} color={theme.success} />
            </View>
            <AnimatedCountNumber
              target={secondaryStatValue}
              delayMs={540}
              style={[styles.statValue, { color: theme.text }]}
            />
            <Text style={[styles.statLabel, { color: theme.muted }]}>{secondaryStatLabel}</Text>
          </View>
        </View>
      </Animated.View>

      <Animated.View style={[styles.footerBlock, footerStyle]}>
        {reward ? (
          <View style={[styles.rewardBadge, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="flame" size={18} color="#ea580c" />
            <Text style={styles.rewardText}>{reward.currentStreakDays} günlük seri</Text>
          </View>
        ) : null}

        <Text
          style={[
            styles.statusText,
            { color: submitError ? theme.danger : theme.muted },
          ]}>
          {submittingResults
            ? 'İlerlemen kaydediliyor...'
            : submitError
              ? submitError
              : 'İlerlemen kaydedildi, yarın görüşmek üzere!'}
        </Text>

        {!submittingResults && submitError ? (
          <Pressable
            style={({ pressed }) => [
              styles.actionButton,
              { backgroundColor: theme.accent, opacity: pressed ? 0.86 : 1 },
            ]}
            onPress={onRetrySubmit}>
            <Text style={styles.actionButtonText}>Tekrar gönder</Text>
          </Pressable>
        ) : null}

        {!submittingResults && !submitError ? (
          <Pressable
            style={({ pressed }) => [
              styles.actionButton,
              { backgroundColor: theme.accent, opacity: pressed ? 0.86 : 1 },
            ]}
            onPress={onBack}>
            <Text style={styles.actionButtonText}>Devam et</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
    gap: 22,
  },
  heroWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleDot: {
    position: 'absolute',
  },
  haloRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  trophyBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    ...createShadowStyle({
      color: '#16a34a',
      offset: { width: 0, height: 10 },
      opacity: 0.28,
      radius: 18,
      elevation: 6,
    }),
  },
  headerBlock: {
    alignItems: 'center',
    gap: 8,
  },
  headline: {
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
  },
  summaryText: {
    fontSize: 17,
    lineHeight: 25,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 320,
  },
  statsWrap: {
    width: '100%',
    maxWidth: 360,
    gap: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 6,
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 6 },
      opacity: 0.1,
      radius: 12,
      elevation: 2,
    }),
  },
  statIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  countViewport: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 34,
  },
  statValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  footerBlock: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 12,
  },
  rewardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  rewardText: {
    color: '#c2410c',
    fontSize: 14,
    fontWeight: '800',
  },
  statusText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  actionButton: {
    marginTop: 4,
    width: '100%',
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...createShadowStyle({
      color: '#2563eb',
      offset: { width: 0, height: 6 },
      opacity: 0.22,
      radius: 12,
      elevation: 3,
    }),
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
});
