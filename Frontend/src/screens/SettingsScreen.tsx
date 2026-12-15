import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { defaultAvatar } from '@/src/data/avatarAssets';
import { PrivacyPolicyModal } from '@/src/components/PrivacyPolicyModal';
import { SlidingTabIndicator } from '@/src/components/SlidingTabIndicator';
import { AppTheme, getAppTheme } from '@/src/theme';
import { ProfileResponse } from '@/src/types/auth';
import { AppFontScale, FONT_SCALE_MULTIPLIERS } from '@/src/types/preferences';
import { createShadowStyle } from '@/src/utils/platformStyles';

type SettingsScreenProps = {
  profile: ProfileResponse;
  isDarkMode: boolean;
  fontScale: AppFontScale;
  dailyRemindersEnabled: boolean;
  loading?: boolean;
  onToggleDarkMode: (value: boolean) => void;
  onChangeFontScale: (value: AppFontScale) => void;
  onToggleDailyReminders: (value: boolean) => void;
  onSelectLevel: (level: string) => void;
  onIncreaseDailyWords: () => void;
  onDecreaseDailyWords: () => void;
  onIncreaseDailyWordsByFive: () => void;
  onDecreaseDailyWordsByFive: () => void;
  onOpenHowItWorks: () => void;
  onStartTutorial: () => void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<void>;
  error?: string;
};

const selectableLevels = ['A1', 'A2', 'B1', 'B2', 'C1'];

const fontOptions: { value: AppFontScale; label: string; preview: string }[] = [
  { value: 'small', label: 'Küçük', preview: 'A-' },
  { value: 'normal', label: 'Normal', preview: 'A' },
  { value: 'large', label: 'Büyük', preview: 'A+' },
];

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Bilinmiyor';
  }

  return date.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function SettingsScreen({
  profile,
  isDarkMode,
  fontScale,
  dailyRemindersEnabled,
  loading = false,
  onToggleDarkMode,
  onChangeFontScale,
  onToggleDailyReminders,
  onSelectLevel,
  onIncreaseDailyWords,
  onDecreaseDailyWords,
  onIncreaseDailyWordsByFive,
  onDecreaseDailyWordsByFive,
  onOpenHowItWorks,
  onStartTutorial,
  onLogout,
  onDeleteAccount,
  error = '',
}: Readonly<SettingsScreenProps>) {
  const insets = useSafeAreaInsets();
  const [isLogoutConfirmVisible, setIsLogoutConfirmVisible] = useState(false);
  const [isPrivacyPolicyVisible, setIsPrivacyPolicyVisible] = useState(false);
  const [deleteConfirmStep, setDeleteConfirmStep] = useState<0 | 1 | 2>(0);
  const [accountActionError, setAccountActionError] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const canDecreaseDailyWords = !loading && profile.dailyNewWords > 5;
  const canIncreaseDailyWords = !loading && profile.dailyNewWords < 25;

  const colors = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);
  const controlSurface = isDarkMode ? colors.surfaceSoft : colors.surface;
  const controlBorder = colors.border;
  const controlText = colors.text;
  const controlAccent = colors.accent;
  const controlMuted = colors.muted;
  const controlDisabledSurface = colors.disabled;
  const fontMultiplier = FONT_SCALE_MULTIPLIERS[fontScale];
  const [fontBarWidth, setFontBarWidth] = useState(0);
  const [levelBarWidth, setLevelBarWidth] = useState(0);
  const activeFontIndex = Math.max(
    0,
    fontOptions.findIndex((option) => option.value === fontScale)
  );
  const activeLevelIndex = Math.max(0, selectableLevels.indexOf(profile.level as (typeof selectableLevels)[number]));
  const handleFontBarLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    setFontBarWidth((current) => (Math.abs(current - nextWidth) > 0.5 ? nextWidth : current));
  }, []);
  const handleLevelBarLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    setLevelBarWidth((current) => (Math.abs(current - nextWidth) > 0.5 ? nextWidth : current));
  }, []);

  const closeDeleteModal = () => {
    if (isDeletingAccount) {
      return;
    }

    setDeleteConfirmStep(0);
  };

  const handleDeleteAccount = async () => {
    try {
      setIsDeletingAccount(true);
      setAccountActionError('');
      await onDeleteAccount();
    } catch (deleteError) {
      setAccountActionError(
        deleteError instanceof Error ? deleteError.message : 'Hesap silinemedi.'
      );
      setDeleteConfirmStep(0);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={[styles.headerTitle, { color: colors.text, fontSize: 28 * fontMultiplier }]}>
            Ayarlar
          </Text>
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {accountActionError ? <Text style={styles.errorText}>{accountActionError}</Text> : null}

        <View style={styles.heroSection}>
          <Image source={defaultAvatar} style={styles.heroAvatar} />
          <View style={styles.heroTextWrap}>
            <Text style={[styles.userName, { color: colors.text, fontSize: 24 * fontMultiplier }]}>
              {profile.userName}
            </Text>
            <Text style={[styles.joinedText, { color: colors.muted, fontSize: 14 * fontMultiplier }]}>
              Üyelik tarihi: {formatDate(profile.createdAt)}
            </Text>
            <Text style={[styles.levelMeta, { color: colors.accent, fontSize: 14 * fontMultiplier }]}>
              Seviye {profile.level} · {profile.totalLearnedWords} kelime öğrenildi
            </Text>
          </View>
        </View>

        <View style={[styles.sectionBlock, { borderTopColor: colors.divider }]}>
          <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 21 * fontMultiplier }]}>
            Öğrenme ayarları
          </Text>

          <Text style={[styles.fieldLabel, { color: colors.text, fontSize: 15 * fontMultiplier }]}>
            Seviye
          </Text>
          <View
            onLayout={handleLevelBarLayout}
            style={[
              styles.levelPickerWrap,
              { backgroundColor: controlSurface, borderColor: controlBorder },
            ]}>
            <SlidingTabIndicator
              count={selectableLevels.length}
              activeIndex={activeLevelIndex}
              containerWidth={levelBarWidth}
              padding={4}
              borderRadius={10}
              backgroundColor={colors.accent}
            />
            {selectableLevels.map((level) => {
              const isSelected = profile.level === level;

              return (
                <Pressable
                  key={level}
                  style={styles.levelOption}
                  onPress={() => onSelectLevel(level)}
                  disabled={loading}>
                  <Text
                    style={[
                      styles.levelOptionText,
                      {
                        color: isSelected ? '#ffffff' : controlText,
                        fontSize: 15 * fontMultiplier,
                      },
                    ]}>
                    {level}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, { color: colors.text, fontSize: 15 * fontMultiplier }]}>
            Günlük yeni kelime
          </Text>
          <View style={styles.dailyControl}>
            <View style={styles.dailyValueWrap}>
              <Text style={[styles.dailyValue, { color: colors.accent, fontSize: 36 * fontMultiplier }]}>
                {profile.dailyNewWords}
              </Text>
              <Text style={[styles.dailyHint, { color: colors.muted, fontSize: 13 * fontMultiplier }]}>
                İzin verilen aralık: 5-25
              </Text>
            </View>
            <View style={styles.dailyButtonRow}>
              <StepButton
                label="-5"
                disabled={!canDecreaseDailyWords}
                colors={colors}
                surfaceColor={controlSurface}
                disabledSurfaceColor={controlDisabledSurface}
                borderColor={controlBorder}
                contentColor={controlText}
                onPress={onDecreaseDailyWordsByFive}
              />
              <StepButton
                icon="remove"
                disabled={!canDecreaseDailyWords}
                colors={colors}
                surfaceColor={controlSurface}
                disabledSurfaceColor={controlDisabledSurface}
                borderColor={controlBorder}
                contentColor={controlText}
                onPress={onDecreaseDailyWords}
              />
              <StepButton
                icon="add"
                disabled={!canIncreaseDailyWords}
                colors={colors}
                surfaceColor={controlSurface}
                disabledSurfaceColor={controlDisabledSurface}
                borderColor={controlBorder}
                contentColor={controlText}
                onPress={onIncreaseDailyWords}
              />
              <StepButton
                label="+5"
                disabled={!canIncreaseDailyWords}
                colors={colors}
                surfaceColor={controlSurface}
                disabledSurfaceColor={controlDisabledSurface}
                borderColor={controlBorder}
                contentColor={controlText}
                onPress={onIncreaseDailyWordsByFive}
              />
            </View>
          </View>

          <Pressable
            style={[styles.howItWorksButton, { backgroundColor: controlSurface, borderColor: controlBorder }]}
            onPress={onOpenHowItWorks}>
            <Ionicons name="information-circle-outline" size={22} color={controlAccent} />
            <Text style={[styles.howItWorksText, { color: controlText, fontSize: 15 * fontMultiplier }]}>
              Nasıl işliyor?
            </Text>
            <Ionicons name="chevron-forward" size={20} color={controlMuted} />
          </Pressable>
          <Pressable
            style={[styles.howItWorksButton, { backgroundColor: controlSurface, borderColor: controlBorder }]}
            onPress={onStartTutorial}>
            <Ionicons name="compass-outline" size={22} color={controlAccent} />
            <Text style={[styles.howItWorksText, { color: controlText, fontSize: 15 * fontMultiplier }]}>
              Uygulama rehberini başlat
            </Text>
            <Ionicons name="chevron-forward" size={20} color={controlMuted} />
          </Pressable>
        </View>

        <View style={[styles.sectionBlock, { borderTopColor: colors.divider }]}>
          <View style={styles.rowHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 21 * fontMultiplier }]}>
                Görünüm
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.muted, fontSize: 14 * fontMultiplier }]}>
                Tema ve punto tercihlerini buradan ayarla.
              </Text>
            </View>
            <Switch
              value={isDarkMode}
              onValueChange={onToggleDarkMode}
              trackColor={{ false: '#dbeafe', true: '#1e40af' }}
              thumbColor={isDarkMode ? '#93c5fd' : '#ffffff'}
            />
          </View>

          <View
            onLayout={handleFontBarLayout}
            style={[
              styles.segmentRow,
              { backgroundColor: controlSurface, borderColor: controlBorder },
            ]}>
            <SlidingTabIndicator
              count={fontOptions.length}
              activeIndex={activeFontIndex}
              containerWidth={fontBarWidth}
              padding={4}
              borderRadius={10}
              backgroundColor={colors.accent}
            />
            {fontOptions.map((option) => {
              const isSelected = option.value === fontScale;

              const previewFontSizeMap = { small: 13, normal: 15, large: 18 } as const;

              return (
                <Pressable
                  key={option.value}
                  style={styles.segmentButton}
                  onPress={() => onChangeFontScale(option.value)}>
                  <Text
                    style={[
                      styles.segmentPreview,
                      {
                        color: isSelected ? '#ffffff' : controlAccent,
                        fontSize: previewFontSizeMap[option.value],
                      },
                    ]}>
                    {option.preview}
                  </Text>
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: isSelected ? '#ffffff' : controlText, fontSize: 13 * fontMultiplier },
                    ]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.sectionBlock, { borderTopColor: colors.divider }]}>
          <View style={styles.rowHeader}>
            <View style={styles.rowHeaderCopy}>
              <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 21 * fontMultiplier }]}>
                Bildirimler
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.muted, fontSize: 14 * fontMultiplier }]}>
                Her gün 15:00 ve 20:00&apos;de farklı çalışma hatırlatmaları gönderir.
              </Text>
            </View>
            <Switch
              value={dailyRemindersEnabled}
              onValueChange={onToggleDailyReminders}
              trackColor={{ false: '#dbeafe', true: '#1e40af' }}
              thumbColor={dailyRemindersEnabled ? '#93c5fd' : '#ffffff'}
            />
          </View>
        </View>

        <View style={[styles.sectionBlock, { borderTopColor: colors.divider }]}>
          <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 21 * fontMultiplier }]}>
            Hesap
          </Text>
          <Pressable
            style={[styles.accountButton, { backgroundColor: controlSurface, borderColor: controlBorder }]}
            onPress={() => setIsPrivacyPolicyVisible(true)}>
            <Ionicons name="shield-checkmark-outline" size={21} color={controlAccent} />
            <Text style={[styles.accountButtonText, { color: controlText, fontSize: 15 * fontMultiplier }]}>
              Gizlilik Politikası
            </Text>
          </Pressable>
          <Pressable
            style={[styles.accountButton, { backgroundColor: controlSurface, borderColor: controlBorder }]}
            onPress={() => setIsLogoutConfirmVisible(true)}>
            <Ionicons name="log-out-outline" size={21} color={controlAccent} />
            <Text style={[styles.accountButtonText, { color: controlText, fontSize: 15 * fontMultiplier }]}>
              Çıkış yap
            </Text>
          </Pressable>
          <Pressable
            style={[styles.accountButton, styles.deleteButton]}
            onPress={() => {
              setAccountActionError('');
              setDeleteConfirmStep(1);
            }}>
            <Ionicons name="trash-outline" size={21} color="#ffffff" />
            <Text style={[styles.accountButtonText, { color: '#ffffff', fontSize: 15 * fontMultiplier }]}>
              Hesabımı sil
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={isLogoutConfirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLogoutConfirmVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Çıkış yapılsın mı?</Text>
            <Text style={[styles.modalMessage, { color: colors.muted }]}>
              Hesabından çıkış yapmak istediğine emin misin?
            </Text>
            <View style={styles.modalButtonRow}>
              <Pressable
                style={[styles.modalCancelButton, { backgroundColor: colors.surfaceSoft }]}
                onPress={() => setIsLogoutConfirmVisible(false)}>
                <Text style={[styles.modalCancelButtonText, { color: colors.text }]}>Vazgeç</Text>
              </Pressable>
              <Pressable
                style={styles.modalPrimaryButton}
                onPress={() => {
                  setIsLogoutConfirmVisible(false);
                  onLogout();
                }}>
                <Text style={styles.modalPrimaryButtonText}>Çıkış yap</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={deleteConfirmStep > 0}
        transparent
        animationType="fade"
        onRequestClose={closeDeleteModal}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {deleteConfirmStep === 1 ? 'Hesap silinsin mi?' : 'Son kez onayla'}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.muted }]}>
              {deleteConfirmStep === 1
                ? 'Bu işlem kelime ilerlemeni, ayarlarını ve hesap bilgilerini kalıcı olarak silecek.'
                : 'Bu işlem geri alınamaz. Silersen aynı kullanıcı adı ve e-posta ile yeniden hesap açabilirsin.'}
            </Text>
            <View style={styles.modalButtonRow}>
              <Pressable
                style={[styles.modalCancelButton, { backgroundColor: colors.surfaceSoft }]}
                onPress={closeDeleteModal}
                disabled={isDeletingAccount}>
                <Text style={[styles.modalCancelButtonText, { color: colors.text }]}>Vazgeç</Text>
              </Pressable>
              <Pressable
                style={styles.modalDangerButton}
                onPress={() => {
                  if (deleteConfirmStep === 1) {
                    setDeleteConfirmStep(2);
                    return;
                  }

                  void handleDeleteAccount();
                }}
                disabled={isDeletingAccount}>
                {isDeletingAccount ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.modalPrimaryButtonText}>
                    {deleteConfirmStep === 1 ? 'Devam et' : 'Kalıcı olarak sil'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <PrivacyPolicyModal
        visible={isPrivacyPolicyVisible}
        onClose={() => setIsPrivacyPolicyVisible(false)}
        isDarkMode={isDarkMode}
        fontScale={fontScale}
      />
    </View>
  );
}

type StepButtonProps = {
  label?: string;
  icon?: 'add' | 'remove';
  disabled: boolean;
  colors: AppTheme;
  surfaceColor: string;
  disabledSurfaceColor: string;
  borderColor: string;
  contentColor: string;
  onPress: () => void;
};

function StepButton({
  label,
  icon,
  disabled,
  colors,
  surfaceColor,
  disabledSurfaceColor,
  borderColor,
  contentColor,
  onPress,
}: Readonly<StepButtonProps>) {
  return (
    <Pressable
      style={[
        styles.stepButton,
        {
          backgroundColor: disabled ? disabledSurfaceColor : surfaceColor,
          borderColor,
          opacity: disabled ? 0.55 : 1,
        },
      ]}
      onPress={onPress}
      disabled={disabled}>
      {icon ? (
        <Ionicons name={icon} size={24} color={disabled ? colors.subtle : contentColor} />
      ) : (
        <Text style={[styles.stepAmountText, { color: disabled ? colors.subtle : contentColor }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 22,
    paddingBottom: 112,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontWeight: '900',
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 14,
    fontWeight: '800',
  },
  heroSection: {
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroAvatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3,
    borderColor: 'rgba(37,99,235,0.35)',
  },
  heroTextWrap: {
    flex: 1,
    gap: 6,
  },
  userName: {
    fontWeight: '900',
  },
  joinedText: {
    lineHeight: 20,
  },
  levelMeta: {
    fontWeight: '800',
  },
  sectionBlock: {
    borderTopWidth: 1,
    paddingTop: 20,
    gap: 14,
  },
  sectionTitle: {
    fontWeight: '900',
  },
  sectionSubtitle: {
    marginTop: 5,
    lineHeight: 20,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  rowHeaderCopy: {
    flex: 1,
  },
  segmentRow: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    position: 'relative',
  },
  segmentButton: {
    flex: 1,
    minHeight: 64,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  segmentPreview: {
    fontWeight: '900',
  },
  segmentLabel: {
    fontWeight: '800',
  },
  howItWorksButton: {
    minHeight: 54,
    borderRadius: 12,
    paddingHorizontal: 15,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  howItWorksText: {
    flex: 1,
    fontWeight: '900',
  },
  fieldLabel: {
    fontWeight: '900',
    marginTop: 4,
  },
  levelPickerWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    position: 'relative',
  },
  levelOption: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelOptionText: {
    fontWeight: '900',
  },
  dailyControl: {
    gap: 14,
  },
  dailyValueWrap: {
    alignItems: 'center',
  },
  dailyValue: {
    fontWeight: '900',
  },
  dailyHint: {
    marginTop: 2,
  },
  dailyButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepAmountText: {
    fontSize: 16,
    fontWeight: '900',
  },
  accountButton: {
    minHeight: 54,
    borderRadius: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deleteButton: {
    backgroundColor: '#dc2626',
    borderColor: '#dc2626',
  },
  accountButtonText: {
    fontWeight: '900',
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(15,23,42,0.48)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 370,
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    ...createShadowStyle({
      color: '#0f172a',
      offset: { width: 0, height: 14 },
      opacity: 0.16,
      radius: 24,
      elevation: 6,
    }),
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  modalMessage: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  modalButtonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  modalCancelButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelButtonText: {
    fontSize: 15,
    fontWeight: '900',
  },
  modalPrimaryButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563eb',
  },
  modalDangerButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dc2626',
  },
  modalPrimaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
});
