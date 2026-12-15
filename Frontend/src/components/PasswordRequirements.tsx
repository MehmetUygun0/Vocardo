import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/src/theme';
import { getPasswordRequirements } from '@/src/utils/passwordPolicy';

type PasswordRequirementsProps = {
  password: string;
};

const FALLBACK_MAX_HEIGHT = 220;

export function PasswordRequirements({ password }: Readonly<PasswordRequirementsProps>) {
  const isVisible = password.length > 0;
  const requirements = getPasswordRequirements(password);
  const unmetColor = isVisible ? colors.danger : colors.textSecondary;

  const [measuredHeight, setMeasuredHeight] = useState(0);
  const progress = useRef(new Animated.Value(isVisible ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: isVisible ? 1 : 0,
      duration: isVisible ? 260 : 200,
      easing: isVisible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [isVisible, progress]);

  const handleContentLayout = (event: LayoutChangeEvent) => {
    const nextHeight = Math.ceil(event.nativeEvent.layout.height);
    if (nextHeight > 0 && nextHeight !== measuredHeight) {
      setMeasuredHeight(nextHeight);
    }
  };

  const animatedWrapperStyle = {
    maxHeight: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [0, measuredHeight > 0 ? measuredHeight : FALLBACK_MAX_HEIGHT],
    }),
    marginTop: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 12],
    }),
    opacity: progress.interpolate({
      inputRange: [0, 0.35, 1],
      outputRange: [0, 0.5, 1],
    }),
  };

  const animatedContentStyle = {
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [-8, 0],
        }),
      },
    ],
  };

  return (
    <Animated.View
      style={[styles.wrapper, animatedWrapperStyle]}
      pointerEvents={isVisible ? 'auto' : 'none'}
      accessible={isVisible}
      accessibilityRole="summary">
      <Animated.View
        style={[styles.container, animatedContentStyle]}
        onLayout={handleContentLayout}>
        <Text style={styles.title}>Şifre gereksinimleri</Text>
        <View style={styles.list}>
          {requirements.map((requirement) => (
            <View key={requirement.key} style={styles.row}>
              <Text
                style={[
                  styles.icon,
                  { color: requirement.isMet ? colors.success : unmetColor },
                ]}>
                {requirement.isMet ? '✓' : '○'}
              </Text>
              <Text
                style={[
                  styles.label,
                  { color: requirement.isMet ? colors.success : unmetColor },
                ]}>
                {requirement.label}
              </Text>
            </View>
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
  },
  container: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.background,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  list: {
    gap: 5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  icon: {
    width: 16,
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  label: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
});
