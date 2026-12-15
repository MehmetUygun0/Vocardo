import { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, ViewStyle } from 'react-native';

type SlidingTabIndicatorProps = {
  count: number;
  activeIndex: number;
  containerWidth: number;
  padding?: number;
  backgroundColor: string;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
};

export function SlidingTabIndicator({
  count,
  activeIndex,
  containerWidth,
  padding = 4,
  backgroundColor,
  borderRadius = 10,
  style,
}: Readonly<SlidingTabIndicatorProps>) {
  const clampedIndex = Math.max(0, Math.min(Math.max(0, count - 1), activeIndex));
  const animIndex = useRef(new Animated.Value(clampedIndex)).current;

  useEffect(() => {
    Animated.spring(animIndex, {
      toValue: clampedIndex,
      useNativeDriver: true,
      damping: 20,
      stiffness: 220,
      mass: 0.8,
    }).start();
  }, [animIndex, clampedIndex]);

  const innerWidth = containerWidth - padding * 2;
  if (count <= 0 || innerWidth <= 0) {
    return null;
  }

  const slotWidth = innerWidth / count;
  const translateX =
    count === 1
      ? 0
      : animIndex.interpolate({
          inputRange: Array.from({ length: count }, (_, index) => index),
          outputRange: Array.from({ length: count }, (_, index) => index * slotWidth),
        });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.indicator,
        {
          left: padding,
          top: padding,
          bottom: padding,
          width: slotWidth,
          borderRadius,
          backgroundColor,
          transform: [{ translateX }],
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  indicator: {
    position: 'absolute',
  },
});
