import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '@/src/theme';

type AuthPasswordFieldProps = Readonly<{
  label: string;
  value: string;
  placeholder: string;
  isFocused: boolean;
  isVisible: boolean;
  toggleShowLabel: string;
  toggleHideLabel: string;
  returnKeyType: 'next' | 'done';
  onChangeText: (value: string) => void;
  onToggleVisibility: () => void;
  onFocus: () => void;
  onBlur: () => void;
  onSubmitEditing?: () => void;
  footer?: ReactNode;
}>;

export function AuthPasswordField({
  label,
  value,
  placeholder,
  isFocused,
  isVisible,
  toggleShowLabel,
  toggleHideLabel,
  returnKeyType,
  onChangeText,
  onToggleVisibility,
  onFocus,
  onBlur,
  onSubmitEditing,
  footer,
}: Readonly<AuthPasswordFieldProps>) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, isFocused ? styles.fieldLabelFocused : null]}>{label}</Text>
      <View style={[styles.underlineRow, isFocused ? styles.underlineRowFocused : null]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#94a3b8"
          secureTextEntry={!isVisible}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          onFocus={onFocus}
          onBlur={onBlur}
          style={styles.textInput}
        />
        {value.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isVisible ? toggleHideLabel : toggleShowLabel}
            onPress={onToggleVisibility}
            style={styles.eyeButton}
            hitSlop={8}>
            <Ionicons
              name={isVisible ? 'eye-off-outline' : 'eye-outline'}
              size={19}
              color="#64748b"
            />
          </Pressable>
        ) : null}
      </View>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  fieldLabelFocused: {
    color: colors.accent,
  },
  underlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: colors.border,
    minHeight: 42,
  },
  underlineRowFocused: {
    borderBottomColor: colors.accent,
  },
  textInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
    paddingVertical: 8,
  },
  eyeButton: {
    paddingLeft: 10,
    paddingVertical: 6,
  },
});
