import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_BASE_URL, CONTACT_EMAIL } from '@/src/config';
import { getAppTheme } from '@/src/theme';
import { AppFontScale, FONT_SCALE_MULTIPLIERS } from '@/src/types/preferences';
import { createShadowStyle } from '@/src/utils/platformStyles';

type PrivacyPolicyModalProps = {
  visible: boolean;
  onClose: () => void;
  isDarkMode?: boolean;
  fontScale?: AppFontScale;
};

const POLICY_SECTIONS: { title: string; body: string }[] = [
  {
    title: '1. Toplanan Veriler',
    body:
      '• Hesap Bilgileri: Kullanıcı adınız, e-posta adresiniz, kriptografik özet (hash) olarak saklanan parolanız veya Google ile Giriş kullanmanız durumunda Google hesap kimliğiniz.\n' +
      '• Öğrenme ve İlerleme Verileri: Seçtiğiniz dil seviyesi (A1–C1), günlük kelime hedefiniz, kelime tekrar adımlarınız, okuma pratiği ilerlemeniz ve günlük çalışma seriniz.\n' +
      '• Cihaz İçi Tercihler: Tema, yazı tipi boyutu, cihazda saklanan hikâye geçmişi ve güvenli oturum belirteçleri.',
  },
  {
    title: '2. Verilerin Kullanım Amaçları',
    body:
      '• Hesabınızı oluşturmak, oturumunuzu güvenli biçimde yönetmek ve şifre sıfırlama işlemlerini tamamlamak.\n' +
      '• Kelime tekrar zamanlamasını, okuma seviyesini ve günlük çalışma takibini kişiselleştirmek.\n' +
      '• Uygulama güvenliğini sağlamak ve kötüye kullanımı önlemek.',
  },
  {
    title: '3. Üçüncü Taraf Hizmetler',
    body:
      '• Google ile Giriş: Google hesabınızla giriş yapmayı seçtiğinizde kimlik doğrulaması için yalnızca Google kimlik belirteci doğrulanır.\n' +
      '• Hikâye Oluşturma: Bu özellik kullanıldığında seçilen seviye ve pratik kelimeleri hikâye üretilmesi amacıyla yapay zekâ servis sağlayıcısına gönderilir; adınız, e-posta adresiniz veya parolanız paylaşılmaz.',
  },
  {
    title: '4. Veri Güvenliği ve Saklama',
    body:
      'Verileriniz şifreli bağlantılar üzerinden iletilir, parolalar tek yönlü özetlenerek saklanır ve kişisel verileriniz üçüncü taraflara satılmaz.',
  },
  {
    title: '5. Hesap ve Veri Silme Haklarınız',
    body:
      'Hesabınızı ve tüm öğrenme verilerinizi istediğiniz zaman Ayarlar > Hesap > Hesabımı sil adımlarını izleyerek kalıcı olarak silebilirsiniz.',
  },
  {
    title: '6. Çocukların Gizliliği ve İletişim',
    body: `Vocardo 13 yaşın altındaki çocuklara yönelik değildir. Gizlilik veya veri talepleriniz için ${CONTACT_EMAIL} adresinden bize ulaşabilirsiniz.`,
  },
];

/**
 * In-app Privacy Policy modal accessible from Auth and Settings screens.
 */
export function PrivacyPolicyModal({
  visible,
  onClose,
  isDarkMode = false,
  fontScale = 'normal',
}: Readonly<PrivacyPolicyModalProps>) {
  const insets = useSafeAreaInsets();
  const colors = useMemo(() => getAppTheme(isDarkMode), [isDarkMode]);
  const fontMultiplier = FONT_SCALE_MULTIPLIERS[fontScale];

  const handleOpenWebPolicy = () => {
    void Linking.openURL(`${API_BASE_URL}/privacy-policy`).catch(() => {});
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View
        style={[
          styles.overlay,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
        ]}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.headerRow}>
            <View style={[styles.iconBadge, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="shield-checkmark-outline" size={22} color={colors.accent} />
            </View>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: colors.text, fontSize: 20 * fontMultiplier }]}>
                Gizlilik Politikası
              </Text>
              <Text style={[styles.meta, { color: colors.muted, fontSize: 12 * fontMultiplier }]}>
                Vocardo · Son güncelleme: 2 Aralık 2026
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gizlilik politikasını kapat"
              style={[styles.closeIconButton, { backgroundColor: colors.surfaceSoft }]}
              onPress={onClose}>
              <Ionicons name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator>
            {POLICY_SECTIONS.map((section) => (
              <View
                key={section.title}
                style={[
                  styles.sectionBox,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: colors.accent, fontSize: 14 * fontMultiplier },
                  ]}>
                  {section.title}
                </Text>
                <Text
                  style={[
                    styles.sectionBody,
                    {
                      color: colors.textSoft,
                      fontSize: 13 * fontMultiplier,
                      lineHeight: 20 * fontMultiplier,
                    },
                  ]}>
                  {section.body}
                </Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.footerRow}>
            <Pressable
              style={[
                styles.secondaryButton,
                { backgroundColor: colors.surfaceSoft, borderColor: colors.border },
              ]}
              onPress={handleOpenWebPolicy}>
              <Ionicons name="open-outline" size={17} color={colors.accent} />
              <Text style={[styles.secondaryButtonText, { color: colors.accent }]}>
                Web&apos;de aç
              </Text>
            </Pressable>
            <Pressable
              style={[styles.primaryButton, { backgroundColor: colors.accent }]}
              onPress={onClose}>
              <Text style={styles.primaryButtonText}>Kapat</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '86%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    ...createShadowStyle({
      color: '#0f172a',
      offset: { width: 0, height: 14 },
      opacity: 0.18,
      radius: 24,
      elevation: 6,
    }),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontWeight: '900',
  },
  meta: {
    fontWeight: '600',
  },
  closeIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 4,
  },
  sectionBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    gap: 6,
  },
  sectionTitle: {
    fontWeight: '800',
  },
  sectionBody: {
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
  primaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
});
