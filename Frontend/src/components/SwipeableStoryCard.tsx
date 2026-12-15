import { useCallback, useMemo, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { AppTheme } from '@/src/theme';
import { StoredWordChainStory } from '@/src/types/auth';
import { createShadowStyle } from '@/src/utils/platformStyles';

type SwipeableStoryCardProps = {
  item: StoredWordChainStory;
  formattedDate: string;
  theme: AppTheme;
  fontMultiplier: number;
  onPress: () => void;
  onSwipeDelete: () => void;
};

const SWIPE_DELETE_THRESHOLD = -90;
const SWIPE_VELOCITY_THRESHOLD = -0.45;
const MAX_SWIPE_LEFT = -140;

export function SwipeableStoryCard({
  item,
  formattedDate,
  theme,
  fontMultiplier,
  onPress,
  onSwipeDelete,
}: Readonly<SwipeableStoryCardProps>) {
  const [translateX] = useState(() => new Animated.Value(0));

  const resetPosition = useCallback(() => {
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      friction: 7,
      tension: 70,
    }).start();
  }, [translateX]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          gestureState.dx < -10 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.35,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, gestureState) => {
          const clampedDx = Math.max(MAX_SWIPE_LEFT, Math.min(0, gestureState.dx));
          translateX.setValue(clampedDx);
        },
        onPanResponderRelease: (_, gestureState) => {
          const shouldDelete =
            gestureState.dx <= SWIPE_DELETE_THRESHOLD ||
            (gestureState.dx < -45 && gestureState.vx <= SWIPE_VELOCITY_THRESHOLD);

          if (shouldDelete) {
            if (Platform.OS !== 'web') {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            }
            resetPosition();
            onSwipeDelete();
            return;
          }

          resetPosition();
        },
        onPanResponderTerminate: () => {
          resetPosition();
        },
      }),
    [onSwipeDelete, resetPosition, translateX]
  );

  const deleteActionOpacity = translateX.interpolate({
    inputRange: [-110, -28, 0],
    outputRange: [1, 0.75, 0],
    extrapolate: 'clamp',
  });

  const deleteIconScale = translateX.interpolate({
    inputRange: [-110, -55, 0],
    outputRange: [1.08, 0.92, 0.75],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.wrapper}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.deleteBackdrop,
          {
            backgroundColor: '#ef4444',
            opacity: deleteActionOpacity,
          },
        ]}>
        <Animated.View
          style={[
            styles.deleteActionContent,
            { transform: [{ scale: deleteIconScale }] },
          ]}>
          <Ionicons name="trash-outline" size={20} color="#ffffff" />
          <Text style={styles.deleteActionText}>Sil</Text>
        </Animated.View>
      </Animated.View>

      <Animated.View
        {...panResponder.panHandlers}
        style={{ transform: [{ translateX }] }}>
        <Pressable
          style={[
            styles.historyCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={onPress}>
          <View style={styles.historyCardTopRow}>
            <View style={styles.historyDateRow}>
              <View
                style={[
                  styles.historyIconBadge,
                  { backgroundColor: theme.accentSoft },
                ]}>
                <Ionicons
                  name="document-text-outline"
                  size={15}
                  color={theme.accent}
                />
              </View>
              <Text style={[styles.historyDate, { color: theme.accent }]}>
                {formattedDate}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.subtle} />
          </View>
          <Text
            style={[
              styles.historyPreview,
              {
                color: theme.textSoft,
                fontSize: 14 * fontMultiplier,
                lineHeight: 21 * fontMultiplier,
              },
            ]}
            numberOfLines={3}>
            {item.story}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    borderRadius: 14,
  },
  deleteBackdrop: {
    ...StyleSheet.absoluteFill,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 22,
  },
  deleteActionContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  deleteActionText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  historyCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    gap: 10,
    ...createShadowStyle({
      color: '#b5c5df',
      offset: { width: 0, height: 8 },
      opacity: 0.07,
      radius: 14,
      elevation: 2,
    }),
  },
  historyCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  historyDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  historyIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyDate: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  historyPreview: {
    fontSize: 14,
    lineHeight: 21,
  },
});
