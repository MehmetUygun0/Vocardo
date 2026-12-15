import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { updateDailyWords, updateLevel, updateTheme } from '@/src/api/auth';
import { BackButton } from '@/src/components/BackButton';
import { getAppTheme } from '@/src/theme';
import { getFirstName } from '@/src/utils/formatters';
import { createShadowStyle } from '@/src/utils/platformStyles';
import { useAndroidBackHandler } from '@/src/utils/useAndroidBackHandler';

type OnboardingWelcomeScreenProps = {
  accessToken: string;
  userName: string;
  onComplete: () => void;
};

const TOTAL_STEPS = 4;

const appHighlights: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  softLight: string;
  softDark: string;
  title: string;
  description: string;
}[] = [
  {
    icon: 'trending-up-outline',
    color: '#2563eb',
    softLight: '#dbeafe',
    softDark: '#172554',
    title: '6 tekrar ile kalıcı hafıza',
    description:
      'Kelimeler tam unutmaya yaklaştığında karşına çıkar; 1 günden 2 aya uzayan aralıklarla kalıcı hale gelir.',
  },
  {
    icon: 'swap-horizontal-outline',
    color: '#16a34a',
    softLight: '#dcfce7',
    softDark: '#14532d',
    title: 'Kaydırarak hızlı çalışma',
    description:
      'Günlük kartlarda biliyorsan sağa, bilmiyorsan sola kaydır; telaffuzu ve örnek cümleyi anında gör.',
  },
  {
    icon: 'sparkles-outline',
    color: '#7c3aed',
    softLight: '#f3e8ff',
    softDark: '#2e1065',
    title: 'Pratik, Wordle ve Hikâye',
    description:
      'Öğrendiklerini dört seçenekli pratiklerle, Wordle oyunuyla ve kendi kelimelerinden üretilen hikâyelerle pekiştir.',
  },
];

const levelOptions = [
  {
    code: 'A1',
    title: 'Başlangıç',
    description: 'En temel günlük kelimeler ve ifadeler',
  },
  {
    code: 'A2',
    title: 'Temel',
    description: 'Günlük konuşma ve sık kullanılan kalıplar',
  },
  {
    code: 'B1',
    title: 'Orta',
    description: 'Akıcı günlük iletişim ve iş İngilizcesi',
  },
  {
    code: 'B2',
    title: 'Orta-Üstü',
    description: 'Detaylı anlatım ve soyut kavramlar',
  },
  {
    code: 'C1',
    title: 'İleri',
    description: 'Akademik ve profesyonel kelime haznesi',
  },
] as const;

const dailyWordPresets = [
  { value: 5, label: 'Hafif' },
  { value: 10, label: 'Önerilen' },
  { value: 15, label: 'Dengeli' },
  { value: 20, label: 'Yoğun' },
] as const;

export function OnboardingWelcomeScreen({
  accessToken,
  userName,
  onComplete,
}: OnboardingWelcomeScreenProps) {
  const insets = useSafeAreaInsets();
  const { width: pageWidth } = useWindowDimensions();
  const pagerRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [step, setStep] = useState(0);
  const stepRef = useRef(0);
  const [selectedLevel, setSelectedLevel] = useState<string>('A1');
  const [dailyNewWords, setDailyNewWords] = useState<number>(10);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const theme = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  const goToStep = useCallback(
    (nextStep: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_STEPS - 1, nextStep));
      setError('');
      setStep(clamped);
      pagerRef.current?.scrollTo({ x: clamped * pageWidth, animated: true });
    },
    [pageWidth]
  );

  useEffect(() => {
    pagerRef.current?.scrollTo({ x: stepRef.current * pageWidth, animated: false });
  }, [pageWidth]);

  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pageWidth <= 0) {
        return;
      }

      const nextStep = Math.max(
        0,
        Math.min(TOTAL_STEPS - 1, Math.round(event.nativeEvent.contentOffset.x / pageWidth))
      );

      if (nextStep !== step) {
        setError('');
        setStep(nextStep);
      }
    },
    [pageWidth, step]
  );

  const handlePreviousStep = useCallback(() => {
    if (saving || step === 0) {
      return false;
    }

    goToStep(step - 1);
    return true;
  }, [goToStep, saving, step]);

  useAndroidBackHandler(handlePreviousStep, step > 0);

  const handleFinish = async () => {
    try {
      setSaving(true);
      setError('');
      await Promise.all([
        updateLevel(accessToken, { level: selectedLevel }),
        updateDailyWords(accessToken, dailyNewWords),
        updateTheme(accessToken, isDarkMode),
      ]);
      onComplete();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Tercihlerin kaydedilemedi. Lütfen tekrar dene.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePrimaryAction = () => {
    if (step < TOTAL_STEPS - 1) {
      goToStep(step + 1);
      return;
    }

    void handleFinish();
  };

  const clampDailyWords = (nextValue: number) => Math.max(5, Math.min(25, nextValue));

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <View style={styles.topBarSide}>
          {step > 0 ? (
            <BackButton
              onPress={() => {
                handlePreviousStep();
              }}
              isDarkMode={isDarkMode}
            />
          ) : null}
        </View>
        <View style={styles.progressDots}>
          {Array.from({ length: TOTAL_STEPS }, (_, index) => {
            const isCompleted = index < step;
            const dotWidth = scrollX.interpolate({
              inputRange: [
                (index - 1) * pageWidth,
                index * pageWidth,
                (index + 1) * pageWidth,
              ],
              outputRange: [8, 26, 8],
              extrapolate: 'clamp',
            });

            return (
              <Animated.View
                key={`step-${index}`}
                style={[
                  styles.progressDot,
                  {
                    width: dotWidth,
                    backgroundColor:
                      index === step || isCompleted ? theme.accent : theme.border,
                  },
                ]}
              />
            );
          })}
        </View>
        <Text style={[styles.stepCounter, { color: theme.muted }]}>
          {step + 1}/{TOTAL_STEPS}
        </Text>
      </View>

      <Animated.ScrollView
        ref={pagerRef}
        style={styles.pager}
        horizontal
        pagingEnabled
        scrollEnabled={!saving}
        showsHorizontalScrollIndicator={false}
        bounces={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false }
        )}
        onMomentumScrollEnd={handleMomentumScrollEnd}>
        <ScrollView
          style={[styles.page, { width: pageWidth }]}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.stepSection}>
            <View style={styles.welcomeHeader}>
              <Image
                source={require('../../assets/branding/vocardo-logo-transparent-1024.png')}
                style={styles.logo}
                resizeMode="contain"
                accessibilityLabel="Vocardo logosu"
              />
              <Text style={[styles.eyebrow, { color: theme.accent }]}>VOCARDO&apos;YA HOŞ GELDİN</Text>
              <Text style={[styles.title, { color: theme.text }]}>
                Merhaba, {getFirstName(userName)}!
              </Text>
              <Text style={[styles.subtitle, { color: theme.muted }]}>
                Başlamadan önce uygulamanın nasıl işlediğine kısaca göz atalım ve çalışma planını
                sana göre ayarlayalım.
              </Text>
            </View>

            <View style={styles.highlightList}>
              {appHighlights.map((item) => (
                <View key={item.title} style={styles.highlightRow}>
                  <View
                    style={[
                      styles.highlightIcon,
                      { backgroundColor: isDarkMode ? item.softDark : item.softLight },
                    ]}>
                    <Ionicons name={item.icon} size={22} color={item.color} />
                  </View>
                  <View style={styles.highlightCopy}>
                    <Text style={[styles.highlightTitle, { color: theme.text }]}>{item.title}</Text>
                    <Text style={[styles.highlightDescription, { color: theme.muted }]}>
                      {item.description}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>

        <ScrollView
          style={[styles.page, { width: pageWidth }]}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.stepSection}>
            <View style={styles.stepHeader}>
              <Text style={[styles.eyebrow, { color: theme.accent }]}>ADIM 1 · SEVİYE</Text>
              <Text style={[styles.title, { color: theme.text }]}>İngilizce seviyen hangisi?</Text>
              <Text style={[styles.subtitle, { color: theme.muted }]}>
                Günlük kelimelerini seçtiğin seviyeye göre hazırlayacağız. İstediğin zaman
                ayarlardan değiştirebilirsin.
              </Text>
            </View>

            <View style={styles.optionStack}>
              {levelOptions.map((option) => {
                const isSelected = selectedLevel === option.code;

                return (
                  <Pressable
                    key={option.code}
                    style={[
                      styles.levelCard,
                      {
                        backgroundColor: isSelected ? theme.accentSoft : theme.surface,
                        borderColor: isSelected ? theme.accent : theme.border,
                      },
                    ]}
                    onPress={() => setSelectedLevel(option.code)}>
                    <View
                      style={[
                        styles.levelCodeBadge,
                        {
                          backgroundColor: isSelected ? theme.accent : theme.surfaceSoft,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.levelCodeText,
                          { color: isSelected ? '#ffffff' : theme.accent },
                        ]}>
                        {option.code}
                      </Text>
                    </View>
                    <View style={styles.levelCopy}>
                      <Text style={[styles.levelTitle, { color: theme.text }]}>{option.title}</Text>
                      <Text style={[styles.levelDescription, { color: theme.muted }]}>
                        {option.description}
                      </Text>
                    </View>
                    <Ionicons
                      name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={24}
                      color={isSelected ? theme.accent : theme.subtle}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>

        <ScrollView
          style={[styles.page, { width: pageWidth }]}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.stepSection}>
            <View style={styles.stepHeader}>
              <Text style={[styles.eyebrow, { color: theme.accent }]}>ADIM 2 · GÜNLÜK HEDEF</Text>
              <Text style={[styles.title, { color: theme.text }]}>
                Günde kaç yeni kelime çalışmak istersin?
              </Text>
              <Text style={[styles.subtitle, { color: theme.muted }]}>
                Küçük ama düzenli bir tempo, uzun süreli hafıza için en etkili yoldur.
              </Text>
            </View>

            <View
              style={[
                styles.counterCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}>
              <Text style={[styles.counterValue, { color: theme.accent }]}>{dailyNewWords}</Text>
              <Text style={[styles.counterCaption, { color: theme.muted }]}>
                yeni kelime / gün (5–25 arası)
              </Text>

              <View style={styles.stepperRow}>
                <Pressable
                  style={[
                    styles.stepperButton,
                    {
                      backgroundColor: dailyNewWords <= 5 ? theme.disabled : theme.surfaceSoft,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() => setDailyNewWords((value) => clampDailyWords(value - 5))}
                  disabled={dailyNewWords <= 5}>
                  <Text
                    style={[
                      styles.stepperButtonText,
                      { color: dailyNewWords <= 5 ? theme.subtle : theme.accent },
                    ]}>
                    -5
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.stepperButton,
                    {
                      backgroundColor: dailyNewWords <= 5 ? theme.disabled : theme.surfaceSoft,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() => setDailyNewWords((value) => clampDailyWords(value - 1))}
                  disabled={dailyNewWords <= 5}>
                  <Ionicons
                    name="remove"
                    size={22}
                    color={dailyNewWords <= 5 ? theme.subtle : theme.accent}
                  />
                </Pressable>
                <Pressable
                  style={[
                    styles.stepperButton,
                    {
                      backgroundColor: dailyNewWords >= 25 ? theme.disabled : theme.surfaceSoft,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() => setDailyNewWords((value) => clampDailyWords(value + 1))}
                  disabled={dailyNewWords >= 25}>
                  <Ionicons
                    name="add"
                    size={22}
                    color={dailyNewWords >= 25 ? theme.subtle : theme.accent}
                  />
                </Pressable>
                <Pressable
                  style={[
                    styles.stepperButton,
                    {
                      backgroundColor: dailyNewWords >= 25 ? theme.disabled : theme.surfaceSoft,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() => setDailyNewWords((value) => clampDailyWords(value + 5))}
                  disabled={dailyNewWords >= 25}>
                  <Text
                    style={[
                      styles.stepperButtonText,
                      { color: dailyNewWords >= 25 ? theme.subtle : theme.accent },
                    ]}>
                    +5
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.presetGrid}>
              {dailyWordPresets.map((preset) => {
                const isSelected = dailyNewWords === preset.value;

                return (
                  <Pressable
                    key={preset.value}
                    style={[
                      styles.presetCard,
                      {
                        backgroundColor: isSelected ? theme.accent : theme.surface,
                        borderColor: isSelected ? theme.accent : theme.border,
                      },
                    ]}
                    onPress={() => setDailyNewWords(preset.value)}>
                    <Text
                      style={[
                        styles.presetNumber,
                        { color: isSelected ? '#ffffff' : theme.text },
                      ]}>
                      {preset.value}
                    </Text>
                    <Text
                      style={[
                        styles.presetLabel,
                        { color: isSelected ? '#dbeafe' : theme.muted },
                      ]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>

        <ScrollView
          style={[styles.page, { width: pageWidth }]}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.stepSection}>
            <View style={styles.stepHeader}>
              <Text style={[styles.eyebrow, { color: theme.accent }]}>ADIM 3 · GÖRÜNÜM</Text>
              <Text style={[styles.title, { color: theme.text }]}>Hangi temayı tercih edersin?</Text>
              <Text style={[styles.subtitle, { color: theme.muted }]}>
                Dokunduğunda görünümü canlı olarak önizleyebilirsin.
              </Text>
            </View>

            <View style={styles.themeRow}>
              <Pressable
                style={[
                  styles.themeCard,
                  {
                    backgroundColor: '#ffffff',
                    borderColor: !isDarkMode ? theme.accent : theme.border,
                    borderWidth: !isDarkMode ? 2 : 1,
                  },
                ]}
                onPress={() => setIsDarkMode(false)}>
                <View style={styles.themePreviewLight}>
                  <View style={styles.themePreviewBarLight} />
                  <View style={styles.themePreviewBlockLight} />
                </View>
                <View style={styles.themeCardFooter}>
                  <Ionicons name="sunny-outline" size={20} color="#d97706" />
                  <Text style={[styles.themeCardTitle, { color: '#0f172a' }]}>Açık tema</Text>
                  {!isDarkMode ? (
                    <Ionicons name="checkmark-circle" size={20} color="#2563eb" />
                  ) : null}
                </View>
              </Pressable>

              <Pressable
                style={[
                  styles.themeCard,
                  {
                    backgroundColor: '#111827',
                    borderColor: isDarkMode ? theme.accent : theme.border,
                    borderWidth: isDarkMode ? 2 : 1,
                  },
                ]}
                onPress={() => setIsDarkMode(true)}>
                <View style={styles.themePreviewDark}>
                  <View style={styles.themePreviewBarDark} />
                  <View style={styles.themePreviewBlockDark} />
                </View>
                <View style={styles.themeCardFooter}>
                  <Ionicons name="moon-outline" size={20} color="#60a5fa" />
                  <Text style={[styles.themeCardTitle, { color: '#f8fafc' }]}>Koyu tema</Text>
                  {isDarkMode ? (
                    <Ionicons name="checkmark-circle" size={20} color="#60a5fa" />
                  ) : null}
                </View>
              </Pressable>
            </View>

            <View
              style={[
                styles.summaryBox,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}>
              <Text style={[styles.summaryHeading, { color: theme.muted }]}>SEÇTİĞİN PLAN</Text>
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={[styles.summaryLabel, { color: theme.muted }]}>Seviye</Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>{selectedLevel}</Text>
                </View>
                <View style={[styles.summaryDivider, { backgroundColor: theme.divider }]} />
                <View style={styles.summaryItem}>
                  <Text style={[styles.summaryLabel, { color: theme.muted }]}>Günlük hedef</Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>
                    {dailyNewWords} kelime
                  </Text>
                </View>
                <View style={[styles.summaryDivider, { backgroundColor: theme.divider }]} />
                <View style={styles.summaryItem}>
                  <Text style={[styles.summaryLabel, { color: theme.muted }]}>Tema</Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>
                    {isDarkMode ? 'Koyu' : 'Açık'}
                  </Text>
                </View>
              </View>
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        </ScrollView>
      </Animated.ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(insets.bottom + 14, 24),
            backgroundColor: theme.background,
            borderTopColor: theme.divider,
          },
        ]}>
        <Pressable
          style={[styles.primaryButton, saving ? styles.primaryButtonDisabled : null]}
          onPress={handlePrimaryAction}
          disabled={saving}>
          {saving ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Text style={styles.primaryButtonText}>
                {step === 0
                  ? 'Kuruluma başla'
                  : step < TOTAL_STEPS - 1
                    ? 'Devam et'
                    : 'Başlayalım'}
              </Text>
              <Ionicons name="arrow-forward" size={20} color="#ffffff" />
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBarSide: {
    minWidth: 74,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  progressDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressDot: {
    height: 8,
    borderRadius: 999,
  },
  stepCounter: {
    minWidth: 74,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '700',
  },
  pager: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  stepSection: {
    gap: 22,
  },
  welcomeHeader: {
    alignItems: 'center',
    gap: 8,
  },
  logo: {
    width: 112,
    height: 112,
    marginBottom: 4,
  },
  stepHeader: {
    gap: 8,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 23,
  },
  highlightList: {
    gap: 18,
    marginTop: 6,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  highlightIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  highlightCopy: {
    flex: 1,
    gap: 4,
  },
  highlightTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  highlightDescription: {
    fontSize: 14,
    lineHeight: 21,
  },
  optionStack: {
    gap: 12,
  },
  levelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 15,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  levelCodeBadge: {
    width: 48,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelCodeText: {
    fontSize: 17,
    fontWeight: '900',
  },
  levelCopy: {
    flex: 1,
    gap: 2,
  },
  levelTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  levelDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  counterCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 12,
    ...createShadowStyle({
      color: '#94a3b8',
      offset: { width: 0, height: 10 },
      opacity: 0.08,
      radius: 18,
      elevation: 3,
    }),
  },
  counterValue: {
    fontSize: 52,
    lineHeight: 58,
    fontWeight: '900',
  },
  counterCaption: {
    fontSize: 14,
    fontWeight: '600',
  },
  stepperRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  stepperButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonText: {
    fontSize: 16,
    fontWeight: '900',
  },
  presetGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  presetCard: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 3,
  },
  presetNumber: {
    fontSize: 20,
    fontWeight: '900',
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  themeCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    gap: 12,
  },
  themePreviewLight: {
    height: 92,
    borderRadius: 10,
    backgroundColor: '#f0f0c9',
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e6edf6',
  },
  themePreviewBarLight: {
    width: '55%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#2563eb',
  },
  themePreviewBlockLight: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  themePreviewDark: {
    height: 92,
    borderRadius: 10,
    backgroundColor: '#0f172a',
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  themePreviewBarDark: {
    width: '55%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#60a5fa',
  },
  themePreviewBlockDark: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
  },
  themeCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  themeCardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  summaryBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  summaryHeading: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  summaryDivider: {
    width: 1,
    height: 30,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '900',
  },
  errorText: {
    color: '#dc2626',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  primaryButton: {
    height: 56,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonDisabled: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
});
