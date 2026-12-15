import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAppTheme } from '@/src/theme';
import { createShadowStyle } from '@/src/utils/platformStyles';

export type SpotlightRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius?: number;
};

type SpotlightCoachOverlayProps = {
  visible: boolean;
  targetRect: SpotlightRect | null;
  stepIndex: number;
  totalSteps: number;
  title: string;
  description: string;
  nextLabel?: string;
  showBack?: boolean;
  allowTargetPress?: boolean;
  isDarkMode?: boolean;
  onNext: () => void;
  onBack?: () => void;
  onSkip: () => void;
  onTargetPress?: () => void;
};

const BACKDROP_COLOR = 'rgba(15, 23, 42, 0.72)';
const SPOTLIGHT_PADDING = 6;
const DEFAULT_TOOLTIP_HEIGHT = 210;

export function SpotlightCoachOverlay({
  visible,
  targetRect,
  stepIndex,
  totalSteps,
  title,
  description,
  nextLabel = 'İleri',
  showBack = false,
  allowTargetPress = false,
  isDarkMode = false,
  onNext,
  onBack,
  onSkip,
  onTargetPress,
}: Readonly<SpotlightCoachOverlayProps>) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const theme = getAppTheme(isDarkMode);

  const [shouldRender, setShouldRender] = useState(visible);
  const [tooltipHeight, setTooltipHeight] = useState(DEFAULT_TOOLTIP_HEIGHT);

  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  const animLeft = useRef(new Animated.Value(0)).current;
  const animTop = useRef(new Animated.Value(0)).current;
  const animWidth = useRef(new Animated.Value(0)).current;
  const animHeight = useRef(new Animated.Value(0)).current;
  const animRadius = useRef(new Animated.Value(16)).current;
  const animTooltipTop = useRef(
    new Animated.Value(Math.max(insets.top + 32, Math.round(screenHeight * 0.32)))
  ).current;

  const hasPositionedRectRef = useRef(false);
  const lastValidRectRef = useRef<SpotlightRect | null>(null);
  const prevStepRef = useRef(stepIndex);

  const effectiveRect = targetRect ?? lastValidRectRef.current;
  const hasValidRect =
    effectiveRect !== null &&
    effectiveRect.width > 0 &&
    effectiveRect.height > 0 &&
    Number.isFinite(effectiveRect.x) &&
    Number.isFinite(effectiveRect.y);

  if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
    lastValidRectRef.current = targetRect;
  }

  // Show / hide overlay smoothly
  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      overlayOpacity.stopAnimation();
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      return;
    }

    if (!shouldRender) {
      return;
    }

    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        setShouldRender(false);
        hasPositionedRectRef.current = false;
        lastValidRectRef.current = null;
      }
    });
  }, [overlayOpacity, shouldRender, visible]);

  // Subtle highlight ring pulse
  useEffect(() => {
    if (!shouldRender) {
      return undefined;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    );
    pulseLoop.start();

    return () => {
      pulseLoop.stop();
    };
  }, [pulseAnim, shouldRender]);

  // Smooth step content cross-fade
  useEffect(() => {
    if (!visible) {
      return;
    }

    if (prevStepRef.current === stepIndex) {
      return;
    }

    prevStepRef.current = stepIndex;
    contentAnim.stopAnimation();
    contentAnim.setValue(0);
    Animated.timing(contentAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [contentAnim, stepIndex, visible]);

  // Smoothly glide & morph spotlight cutout + tooltip position
  useEffect(() => {
    if (!visible || !hasValidRect || !effectiveRect) {
      return;
    }

    const holeLeft = Math.max(0, Math.min(screenWidth, effectiveRect.x - SPOTLIGHT_PADDING));
    const holeTop = Math.max(0, Math.min(screenHeight, effectiveRect.y - SPOTLIGHT_PADDING));
    const holeWidth = Math.max(
      0,
      Math.min(screenWidth - holeLeft, effectiveRect.width + SPOTLIGHT_PADDING * 2)
    );
    const holeHeight = Math.max(
      0,
      Math.min(screenHeight - holeTop, effectiveRect.height + SPOTLIGHT_PADDING * 2)
    );
    const holeBottom = holeTop + holeHeight;
    const holeRadius = (effectiveRect.borderRadius ?? 14) + 4;

    const minTop = insets.top + 14;
    const maxTop = Math.max(minTop, screenHeight - insets.bottom - tooltipHeight - 14);
    const spaceBelow = screenHeight - holeBottom - insets.bottom - 14;
    const spaceAbove = holeTop - insets.top - 14;
    const placeBelow = spaceBelow >= tooltipHeight + 12 || spaceBelow >= spaceAbove;
    const targetTooltipTop = placeBelow
      ? Math.min(maxTop, Math.max(minTop, holeBottom + 14))
      : Math.max(minTop, Math.min(maxTop, holeTop - tooltipHeight - 14));

    if (!hasPositionedRectRef.current) {
      hasPositionedRectRef.current = true;
      animLeft.setValue(holeLeft);
      animTop.setValue(holeTop);
      animWidth.setValue(holeWidth);
      animHeight.setValue(holeHeight);
      animRadius.setValue(holeRadius);
      animTooltipTop.setValue(targetTooltipTop);
      return;
    }

    const duration = 340;
    const easing = Easing.inOut(Easing.cubic);

    Animated.parallel([
      Animated.timing(animLeft, {
        toValue: holeLeft,
        duration,
        easing,
        useNativeDriver: false,
      }),
      Animated.timing(animTop, {
        toValue: holeTop,
        duration,
        easing,
        useNativeDriver: false,
      }),
      Animated.timing(animWidth, {
        toValue: holeWidth,
        duration,
        easing,
        useNativeDriver: false,
      }),
      Animated.timing(animHeight, {
        toValue: holeHeight,
        duration,
        easing,
        useNativeDriver: false,
      }),
      Animated.timing(animRadius, {
        toValue: holeRadius,
        duration,
        easing,
        useNativeDriver: false,
      }),
      Animated.timing(animTooltipTop, {
        toValue: targetTooltipTop,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [
    animHeight,
    animLeft,
    animRadius,
    animTooltipTop,
    animTop,
    animWidth,
    effectiveRect,
    hasValidRect,
    insets.bottom,
    insets.top,
    screenHeight,
    screenWidth,
    tooltipHeight,
    visible,
  ]);

  const handleTooltipLayout = (event: LayoutChangeEvent) => {
    const measured = Math.ceil(event.nativeEvent.layout.height);
    if (measured > 0 && Math.abs(measured - tooltipHeight) > 2) {
      setTooltipHeight(measured);
    }
  };

  if (!shouldRender) {
    return null;
  }

  const holeRight = Animated.add(animLeft, animWidth);
  const holeBottom = Animated.add(animTop, animHeight);
  const ringTop = Animated.subtract(animTop, 2);
  const ringLeft = Animated.subtract(animLeft, 2);
  const ringWidth = Animated.add(animWidth, 4);
  const ringHeight = Animated.add(animHeight, 4);
  const ringRadius = Animated.add(animRadius, 2);

  return (
    <Animated.View
      style={[styles.root, { opacity: overlayOpacity }]}
      pointerEvents={visible ? 'box-none' : 'none'}>
      {hasValidRect ? (
        <>
          <Animated.View
            style={[
              styles.backdrop,
              { top: 0, left: 0, right: 0, height: animTop },
            ]}
          />
          <Animated.View
            style={[
              styles.backdrop,
              { top: holeBottom, left: 0, right: 0, bottom: 0 },
            ]}
          />
          <Animated.View
            style={[
              styles.backdrop,
              { top: animTop, left: 0, width: animLeft, height: animHeight },
            ]}
          />
          <Animated.View
            style={[
              styles.backdrop,
              { top: animTop, left: holeRight, right: 0, height: animHeight },
            ]}
          />

          <Animated.View
            pointerEvents="none"
            style={[
              styles.highlightRing,
              {
                top: ringTop,
                left: ringLeft,
                width: ringWidth,
                height: ringHeight,
                borderRadius: ringRadius,
                borderColor: isDarkMode ? '#60a5fa' : '#3b82f6',
                opacity: pulseAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.78, 1],
                }),
              },
            ]}
          />

          {allowTargetPress && onTargetPress ? (
            <Animated.View
              style={[
                styles.targetHitArea,
                {
                  top: animTop,
                  left: animLeft,
                  width: animWidth,
                  height: animHeight,
                  borderRadius: animRadius,
                },
              ]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={nextLabel}
                onPress={onTargetPress}
                style={styles.fillPressable}
              />
            </Animated.View>
          ) : (
            <Animated.View
              style={[
                styles.targetBlocker,
                {
                  top: animTop,
                  left: animLeft,
                  width: animWidth,
                  height: animHeight,
                },
              ]}
            />
          )}
        </>
      ) : (
        <View style={[styles.backdrop, StyleSheet.absoluteFill]} />
      )}

      <Animated.View
        onLayout={handleTooltipLayout}
        style={[
          styles.tooltipWrap,
          {
            top: animTooltipTop,
          },
        ]}>
        <View
          style={[
            styles.tooltipCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}>
          <View style={styles.tooltipTopRow}>
            <View style={[styles.stepPill, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.stepPillText, { color: theme.accent }]}>
                Rehber · {stepIndex + 1} / {totalSteps}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={onSkip}
              hitSlop={10}
              style={styles.skipButton}>
              <Text style={[styles.skipText, { color: theme.muted }]}>Atla</Text>
            </Pressable>
          </View>

          <Animated.View
            style={[
              styles.contentBlock,
              {
                opacity: contentAnim,
                transform: [
                  {
                    translateY: contentAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0],
                    }),
                  },
                ],
              },
            ]}>
            <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
            <Text style={[styles.description, { color: theme.muted }]}>{description}</Text>
          </Animated.View>

          <View style={styles.actionsRow}>
            {showBack && onBack ? (
              <Pressable
                accessibilityRole="button"
                onPress={onBack}
                style={({ pressed }) => [
                  styles.backButton,
                  {
                    backgroundColor: theme.surfaceSoft,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}>
                <Ionicons name="arrow-back" size={16} color={theme.text} />
                <Text style={[styles.backButtonText, { color: theme.text }]}>Geri</Text>
              </Pressable>
            ) : (
              <View />
            )}

            <Pressable
              accessibilityRole="button"
              onPress={onNext}
              style={({ pressed }) => [
                styles.nextButton,
                {
                  backgroundColor: theme.accent,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}>
              <Text style={styles.nextButtonText}>{nextLabel}</Text>
              <Ionicons name="arrow-forward" size={16} color="#ffffff" />
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 45,
  },
  backdrop: {
    position: 'absolute',
    backgroundColor: BACKDROP_COLOR,
  },
  highlightRing: {
    position: 'absolute',
    borderWidth: 2.5,
  },
  targetHitArea: {
    position: 'absolute',
    overflow: 'hidden',
  },
  fillPressable: {
    flex: 1,
  },
  targetBlocker: {
    position: 'absolute',
  },
  tooltipWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
  tooltipCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
    ...createShadowStyle({
      color: '#020617',
      offset: { width: 0, height: 12 },
      opacity: 0.28,
      radius: 22,
      elevation: 10,
    }),
  },
  contentBlock: {
    gap: 6,
  },
  tooltipTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stepPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  skipButton: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 24,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  actionsRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  backButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },
  nextButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nextButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
