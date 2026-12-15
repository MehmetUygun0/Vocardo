import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';

import { getAppTheme } from '@/src/theme';

type BackButtonProps = {
  onPress: () => void;
  isDarkMode?: boolean;
  label?: string;
  tintColor?: string;
};

export function BackButton({
  onPress,
  isDarkMode = false,
  label = 'Geri',
  tintColor,
}: Readonly<BackButtonProps>) {
  const theme = getAppTheme(isDarkMode);
  const color = tintColor ?? theme.accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}>
      <Ionicons name="chevron-back" size={26} color={color} style={styles.icon} />
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingRight: 8,
  },
  pressed: {
    opacity: 0.45,
  },
  icon: {
    marginLeft: -6,
  },
  label: {
    fontSize: 17,
    fontWeight: '500',
    marginLeft: -2,
    letterSpacing: -0.2,
  },
});
