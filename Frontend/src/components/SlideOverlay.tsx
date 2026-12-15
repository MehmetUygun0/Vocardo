import { PropsWithChildren, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';

type SlideOverlayProps = PropsWithChildren<{
  visible: boolean;
  backgroundColor: string;
  zIndex?: number;
}>;

export function SlideOverlay({
  visible,
  backgroundColor,
  zIndex = 20,
  children,
}: Readonly<SlideOverlayProps>) {
  const { width: screenWidth } = useWindowDimensions();
  const [shouldRender, setShouldRender] = useState(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      progress.stopAnimation();
      progress.setValue(0);
      const frame = requestAnimationFrame(() => {
        Animated.spring(progress, {
          toValue: 1,
          useNativeDriver: true,
          damping: 24,
          stiffness: 220,
          mass: 0.9,
        }).start();
      });

      return () => {
        cancelAnimationFrame(frame);
      };
    }

    if (!shouldRender) {
      return undefined;
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setShouldRender(false);
      }
    });

    return undefined;
  }, [progress, shouldRender, visible]);

  if (!shouldRender) {
    return null;
  }

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [screenWidth, 0],
  });

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          zIndex,
          backgroundColor,
          transform: [{ translateX }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

type SlideInViewProps = PropsWithChildren<{
  transitionKey: string | number;
  activeIndex?: number;
  direction?: 1 | -1;
  distanceRatio?: number;
}>;

export function SlideInView({
  transitionKey,
  activeIndex,
  direction = 1,
  distanceRatio = 0.24,
  children,
}: Readonly<SlideInViewProps>) {
  const { width: screenWidth } = useWindowDimensions();
  const translateX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const prevKeyRef = useRef(transitionKey);
  const prevIndexRef = useRef(activeIndex ?? 0);

  useEffect(() => {
    if (prevKeyRef.current === transitionKey) {
      return;
    }

    let resolvedDirection: 1 | -1 = direction;
    if (typeof activeIndex === 'number') {
      resolvedDirection = activeIndex >= prevIndexRef.current ? 1 : -1;
    }

    prevKeyRef.current = transitionKey;
    if (typeof activeIndex === 'number') {
      prevIndexRef.current = activeIndex;
    }

    translateX.stopAnimation();
    opacity.stopAnimation();
    translateX.setValue(resolvedDirection * screenWidth * distanceRatio);
    opacity.setValue(0.35);

    Animated.parallel([
      Animated.spring(translateX, {
        toValue: 0,
        useNativeDriver: true,
        damping: 24,
        stiffness: 220,
        mass: 0.85,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeIndex, direction, distanceRatio, opacity, screenWidth, transitionKey, translateX]);

  return (
    <Animated.View
      style={[
        styles.fill,
        {
          opacity,
          transform: [{ translateX }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
  },
  fill: {
    flex: 1,
  },
});
