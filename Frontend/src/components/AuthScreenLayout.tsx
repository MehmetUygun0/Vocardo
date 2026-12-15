import { Image } from 'expo-image';
import { ComponentRef, PropsWithChildren, ReactNode, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/src/theme';

const LOGO_SOURCE = require('@/assets/branding/vocardo-logo-transparent-1024.png');

type AuthShellProps = PropsWithChildren<{
  transitionKey: string;
}>;

export function AuthShell({ transitionKey, children }: Readonly<AuthShellProps>) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const prevKeyRef = useRef(transitionKey);

  const peakSize = Math.max(width * 1.05, 380);
  const peakWrapperHeight = Math.min(Math.max(Math.round(width * 0.28), 96), 136);
  const peakTopOffset = Math.round(peakSize * 0.2071 + 14);
  const slideDistance = Math.min(Math.max(Math.round(height * 0.22), 130), 220);

  useEffect(() => {
    if (prevKeyRef.current === transitionKey) {
      return;
    }

    prevKeyRef.current = transitionKey;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    translateY.stopAnimation();
    opacity.stopAnimation();
    translateY.setValue(-slideDistance);
    opacity.setValue(0.15);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 22,
        stiffness: 185,
        mass: 0.9,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, slideDistance, transitionKey, translateY]);

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}>
          <View style={[styles.heroSection, { paddingTop: insets.top + 36 }]}>
            <View style={styles.brandRow}>
              <Image
                source={LOGO_SOURCE}
                style={styles.brandLogo}
                contentFit="contain"
                cachePolicy="memory-disk"
                transition={0}
                accessibilityLabel="Vocardo logosu"
              />
              <View style={styles.brandTextWrap}>
                <Text style={styles.brandTitle}>Vocardo</Text>
                <Text style={styles.brandSubtitle}>Her gün İngilizce çalış</Text>
              </View>
            </View>

            <View style={[styles.peakWrapper, { height: peakWrapperHeight }]}>
              <View
                pointerEvents="none"
                style={[
                  styles.peakShape,
                  {
                    width: peakSize,
                    height: peakSize,
                    top: peakTopOffset,
                    transform: [{ scaleX: 1.22 }, { rotate: '45deg' }],
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.bodyClip}>
            <Animated.View
              style={[
                styles.formSection,
                {
                  opacity,
                  transform: [{ translateY }],
                },
              ]}>
              {children}
            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function AnimatedTitleChar({ char, isMasked }: Readonly<{ char: string; isMasked: boolean }>) {
  const progress = useRef(new Animated.Value(isMasked ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(progress, {
      toValue: isMasked ? 1 : 0,
      useNativeDriver: true,
      damping: 18,
      stiffness: 260,
      mass: 0.7,
    }).start();
  }, [isMasked, progress]);

  if (char === ' ') {
    return <View style={styles.titleSpaceSlot} />;
  }

  return (
    <View style={styles.titleCharSlot}>
      <Animated.Text
        style={[
          styles.titleCharText,
          {
            opacity: progress.interpolate({
              inputRange: [0, 0.7, 1],
              outputRange: [1, 0.2, 0],
            }),
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 22],
                }),
              },
            ],
          },
        ]}>
        {char}
      </Animated.Text>
      <Animated.Text
        style={[
          styles.titleCharText,
          styles.titleAsteriskText,
          {
            opacity: progress.interpolate({
              inputRange: [0, 0.3, 1],
              outputRange: [0, 0.4, 1],
            }),
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-22, 0],
                }),
              },
            ],
          },
        ]}>
        *
      </Animated.Text>
    </View>
  );
}

function AnimatedMaskedTitle({
  title,
  maskedCount,
}: Readonly<{
  title: string;
  maskedCount: number;
}>) {
  const titleChars = useMemo(
    () =>
      Array.from(title).map((char, rawIndex, chars) => ({
        char,
        key: `${rawIndex}-${char}`,
        letterIndex:
          char === ' '
            ? -1
            : chars.slice(0, rawIndex).filter((item) => item !== ' ').length,
      })),
    [title]
  );

  return (
    <View style={styles.animatedTitleRow} accessibilityRole="header" accessibilityLabel={title}>
      {titleChars.map(({ char, key, letterIndex }) => (
        <AnimatedTitleChar
          key={key}
          char={char}
          isMasked={letterIndex >= 0 && letterIndex < maskedCount}
        />
      ))}
    </View>
  );
}

type AuthFormHeaderProps = {
  title: string;
  titleNode?: ReactNode;
  maskedCount?: number;
  description?: string;
  error?: string;
  success?: string;
};

export function AuthFormHeader({
  title,
  titleNode,
  maskedCount,
  description,
  error,
  success,
}: Readonly<AuthFormHeaderProps>) {
  return (
    <>
      {titleNode ??
        (typeof maskedCount === 'number' ? (
          <AnimatedMaskedTitle title={title} maskedCount={maskedCount} />
        ) : (
          <Text style={styles.screenTitle}>{title}</Text>
        ))}
      {description ? <Text style={styles.description}>{description}</Text> : null}

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {success ? (
        <View style={styles.successBanner}>
          <Text style={styles.successText}>{success}</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f0f0c9',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#f0f0c9',
  },
  heroSection: {
    backgroundColor: '#e3e2b5',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 24,
  },
  brandLogo: {
    width: 62,
    height: 62,
  },
  brandTextWrap: {
    justifyContent: 'center',
  },
  brandTitle: {
    color: '#262415',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.6,
    lineHeight: 34,
  },
  brandSubtitle: {
    color: '#5c5942',
    fontSize: 14,
    fontWeight: '500',
    marginTop: 2,
  },
  peakWrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  peakShape: {
    position: 'absolute',
    backgroundColor: '#f0f0c9',
    borderTopLeftRadius: 34,
  },
  bodyClip: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#f0f0c9',
  },
  formSection: {
    flex: 1,
    backgroundColor: '#f0f0c9',
    paddingHorizontal: 28,
    paddingTop: 4,
  },
  screenTitle: {
    color: '#262415',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 18,
  },
  animatedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  titleCharSlot: {
    minWidth: 14,
    height: 36,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleSpaceSlot: {
    width: 10,
  },
  titleCharText: {
    color: '#262415',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 34,
  },
  titleAsteriskText: {
    position: 'absolute',
    fontSize: 22,
    lineHeight: 34,
    textAlign: 'center',
  },
  description: {
    marginTop: -6,
    marginBottom: 22,
    color: '#5c5942',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  errorBanner: {
    marginBottom: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  successBanner: {
    marginBottom: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  successText: {
    color: colors.success,
    fontSize: 13,
    fontWeight: '600',
  },
});
