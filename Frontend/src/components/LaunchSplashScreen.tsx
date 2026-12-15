import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { colors } from '@/src/theme';

const LOGO_SOURCE = require('@/assets/branding/vocardo-logo-transparent-1024.png');
const BRAND_NAME = 'Vocardo';
const BRAND_LETTERS = BRAND_NAME.split('');

const TOTAL_DURATION_MS = 3000;
const LETTERS_START_DELAY_MS = 250;
const LETTER_STAGGER_MS = 210;
const LETTER_DURATION_MS = 540;
const EXIT_START_DELAY_MS = 2650;
const EXIT_FADE_DURATION_MS = TOTAL_DURATION_MS - EXIT_START_DELAY_MS;
const LETTER_TARGET_OPACITY = 0.62;
const IMAGE_READY_FALLBACK_MS = 500;

type LaunchSplashScreenProps = {
  onComplete: () => void;
};

type LetterAnimation = {
  opacity: Animated.Value;
  translateX: Animated.Value;
  scale: Animated.Value;
};

/**
 * Full-screen 3-second unskippable launch splash screen showing the Vocardo
 * logo immediately and softly revealing the brand name from left to right.
 */
export function LaunchSplashScreen({ onComplete }: Readonly<LaunchSplashScreenProps>) {
  const [isLogoReady, setIsLogoReady] = useState(false);
  const [overlayOpacity] = useState(() => new Animated.Value(1));
  const [letterAnimations] = useState<LetterAnimation[]>(() =>
    BRAND_LETTERS.map(() => ({
      opacity: new Animated.Value(0),
      translateX: new Animated.Value(-10),
      scale: new Animated.Value(0.94),
    }))
  );

  const onCompleteRef = useRef(onComplete);
  const hasMarkedReadyRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const markLogoReady = useCallback(() => {
    if (hasMarkedReadyRef.current) {
      return;
    }

    hasMarkedReadyRef.current = true;
    setIsLogoReady(true);
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    const fallbackReadyTimer = setTimeout(markLogoReady, IMAGE_READY_FALLBACK_MS);

    return () => {
      clearTimeout(fallbackReadyTimer);
    };
  }, [markLogoReady]);

  useEffect(() => {
    if (!isLogoReady) {
      return undefined;
    }

    let isCancelled = false;
    let remainingTimer: ReturnType<typeof setTimeout> | null = null;
    const startedAt = Date.now();

    const finishSplash = () => {
      if (isCancelled) {
        return;
      }

      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, TOTAL_DURATION_MS - elapsed);

      if (remaining === 0) {
        onCompleteRef.current();
        return;
      }

      remainingTimer = setTimeout(() => {
        if (!isCancelled) {
          onCompleteRef.current();
        }
      }, remaining);
    };

    const lettersAnimation = Animated.sequence([
      Animated.delay(LETTERS_START_DELAY_MS),
      Animated.stagger(
        LETTER_STAGGER_MS,
        letterAnimations.map(({ opacity, translateX, scale }) =>
          Animated.parallel([
            Animated.timing(opacity, {
              toValue: LETTER_TARGET_OPACITY,
              duration: LETTER_DURATION_MS,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(translateX, {
              toValue: 0,
              duration: LETTER_DURATION_MS,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(scale, {
              toValue: 1,
              duration: LETTER_DURATION_MS,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ])
        )
      ),
    ]);

    const exitAnimation = Animated.sequence([
      Animated.delay(EXIT_START_DELAY_MS),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: EXIT_FADE_DURATION_MS,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    const compositeAnimation = Animated.parallel([
      lettersAnimation,
      exitAnimation,
    ]);

    const fallbackTimer = setTimeout(finishSplash, TOTAL_DURATION_MS + 100);

    compositeAnimation.start(() => {
      clearTimeout(fallbackTimer);
      finishSplash();
    });

    return () => {
      isCancelled = true;
      clearTimeout(fallbackTimer);
      if (remainingTimer) {
        clearTimeout(remainingTimer);
      }
      compositeAnimation.stop();
    };
  }, [isLogoReady, letterAnimations, overlayOpacity]);

  return (
    <Animated.View
      style={[styles.overlay, { opacity: overlayOpacity }]}
      pointerEvents="auto"
      accessibilityViewIsModal
      importantForAccessibility="yes">
      <View style={styles.centerContent}>
        <View style={styles.logoWrap}>
          <Image
            source={LOGO_SOURCE}
            style={styles.logo}
            contentFit="contain"
            transition={0}
            loading="eager"
            priority="high"
            cachePolicy="memory-disk"
            onDisplay={markLogoReady}
            onLoadEnd={markLogoReady}
            accessibilityLabel="Vocardo logosu"
          />
        </View>

        <View
          style={styles.brandWordRow}
          accessible
          accessibilityLabel={BRAND_NAME}>
          {BRAND_LETTERS.map((letter, index) => {
            const anim = letterAnimations[index];
            return (
              <Animated.Text
                key={`${letter}-${index}`}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={[
                  styles.brandLetter,
                  {
                    opacity: anim.opacity,
                    transform: [
                      { translateX: anim.translateX },
                      { scale: anim.scale },
                    ],
                  },
                ]}>
                {letter}
              </Animated.Text>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 9999,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 196,
    height: 196,
  },
  brandWordRow: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  brandLetter: {
    color: colors.textSecondary,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '600',
    letterSpacing: 1,
  },
});
