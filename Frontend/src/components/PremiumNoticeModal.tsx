import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/theme';
import { createShadowStyle } from '@/src/utils/platformStyles';

type PremiumNoticeModalProps = {
  visible: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  theme: AppTheme;
  onClose: () => void;
};

export function PremiumNoticeModal({
  visible,
  title = 'Premium Gerekli',
  message,
  confirmLabel = 'Tamam',
  theme,
  onClose,
}: Readonly<PremiumNoticeModalProps>) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          styles.overlay,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
        ]}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={[styles.iconWrap, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="lock-closed" size={26} color="#d97706" />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.message, { color: theme.muted }]}>{message}</Text>
          <Pressable
            style={[styles.confirmButton, { backgroundColor: theme.accent }]}
            onPress={onClose}>
            <Text style={styles.confirmButtonText}>{confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 22,
    ...createShadowStyle({
      color: '#0f172a',
      offset: { width: 0, height: 14 },
      opacity: 0.16,
      radius: 24,
      elevation: 6,
    }),
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  message: {
    marginTop: 8,
    marginBottom: 18,
    fontSize: 14,
    lineHeight: 21,
  },
  confirmButton: {
    width: '100%',
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
});
