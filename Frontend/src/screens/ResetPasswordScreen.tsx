import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AuthFormHeader } from '@/src/components/AuthScreenLayout';
import { PasswordRequirements } from '@/src/components/PasswordRequirements';
import { AuthMode } from '@/src/types/auth';
import {
  isPasswordValid,
  PASSWORD_REQUIREMENTS_ERROR,
} from '@/src/utils/passwordPolicy';

import { resetPassword } from '../api/auth';

type ResetPasswordScreenProps = {
  onNavigate: (mode: AuthMode) => void;
  nameOrEmail?: string;
  resetDeadline: number | null;
};

type ResetField = 'identifier' | 'code' | 'newPassword' | 'confirmPassword';

function validateResetPasswordForm(
  trimmedIdentifier: string,
  trimmedCode: string,
  newPassword: string,
  confirmPassword: string
): string | null {
  if (!trimmedIdentifier) {
    return 'Kullanıcı adı veya e-posta gerekli.';
  }
  if (!trimmedCode || !newPassword) {
    return 'Sıfırlama kodu ve yeni şifre gerekli.';
  }
  if (!isPasswordValid(newPassword)) {
    return PASSWORD_REQUIREMENTS_ERROR;
  }
  if (newPassword !== confirmPassword) {
    return 'Şifreler birbiriyle aynı olmalıdır.';
  }
  if (!/^\d+$/.test(trimmedCode)) {
    return 'Sıfırlama kodu sayısal olmalı.';
  }
  return null;
}

type ResetTimerBoxProps = {
  hasKnownDeadline: boolean;
  secondsLeft: number;
};

function ResetTimerBox({ hasKnownDeadline, secondsLeft }: ResetTimerBoxProps) {
  if (!hasKnownDeadline) {
    return (
      <View style={styles.timerBox}>
        <Text style={styles.timerHint}>
          Kod daha önce geldiyse hesap bilgisini aynı şekilde yaz.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.timerBox}>
      <Text style={[styles.timerText, secondsLeft > 0 ? styles.timerActive : styles.timerExpired]}>
        {secondsLeft > 0 ? `${secondsLeft} sn` : 'Süre dolmuş olabilir'}
      </Text>
      <Text style={styles.timerHint}>
        {secondsLeft > 0
          ? 'Süre bitmeden kodu ve yeni şifreni gir.'
          : 'Kod kabul edilmezse yeni kod iste.'}
      </Text>
    </View>
  );
}

type ResetPasswordFieldProps = {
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
  footer?: React.ReactNode;
};

function ResetPasswordField({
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
}: ResetPasswordFieldProps) {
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

export function ResetPasswordScreen({
  onNavigate,
  nameOrEmail = '',
  resetDeadline,
}: ResetPasswordScreenProps) {
  const [identifier, setIdentifier] = useState(nameOrEmail);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<ResetField | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [nowTimestamp, setNowTimestamp] = useState(() => Date.now());
  const hasKnownDeadline = resetDeadline !== null;
  const secondsLeft = resetDeadline
    ? Math.max(0, Math.ceil((resetDeadline - nowTimestamp) / 1000))
    : 0;

  useEffect(() => {
    if (!resetDeadline) {
      return undefined;
    }

    const interval = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [resetDeadline]);

  const handleResetPassword = async () => {
    const trimmedIdentifier = identifier.trim();
    const trimmedCode = code.trim();

    const validationError = validateResetPasswordForm(
      trimmedIdentifier,
      trimmedCode,
      newPassword,
      confirmPassword
    );
    if (validationError) {
      setError(validationError);
      setSuccess('');
      return;
    }

    const parsedCode = Number(trimmedCode);

    try {
      setLoading(true);
      setError('');
      const response = await resetPassword({
        userNameOrEmail: trimmedIdentifier,
        code: parsedCode,
        newPassword,
      });
      setSuccess(response.message);
      await new Promise((resolve) => setTimeout(resolve, 700));
      onNavigate('login');
    } catch (requestError) {
      setSuccess('');
      setError(requestError instanceof Error ? requestError.message : 'Şifre sıfırlanamadı.');
    } finally {
      setLoading(false);
    }
  };

  let maskedTitleCount = showNewPassword ? 0 : newPassword.length;
  if (focusedField === 'confirmPassword') {
    maskedTitleCount = showConfirmPassword ? 0 : confirmPassword.length;
  }

  return (
    <>
      <AuthFormHeader
        title="Şifreyi Sıfırla"
        maskedCount={maskedTitleCount}
        description="Kodunu, hesabını ve yeni şifreni girerek devam et. Google ile oluşturulan hesaplarda bu işlem kullanılmaz."
        error={error}
        success={success}
      />
      <View style={styles.fieldGroup}>
        <Text
          style={[
            styles.fieldLabel,
            focusedField === 'identifier' ? styles.fieldLabelFocused : null,
          ]}>
          Kullanıcı adı veya e-posta
        </Text>
        <View
          style={[
            styles.underlineRow,
            focusedField === 'identifier' ? styles.underlineRowFocused : null,
          ]}>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="ornek@mail.com"
            placeholderTextColor="#94a3b8"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onFocus={() => setFocusedField('identifier')}
            onBlur={() =>
              setFocusedField((current) => (current === 'identifier' ? null : current))
            }
            style={styles.textInput}
          />
        </View>
      </View>

      <ResetTimerBox hasKnownDeadline={hasKnownDeadline} secondsLeft={secondsLeft} />

      <View style={styles.fieldGroup}>
        <Text
          style={[
            styles.fieldLabel,
            focusedField === 'code' ? styles.fieldLabelFocused : null,
          ]}>
          Sıfırlama kodu
        </Text>
        <View
          style={[
            styles.underlineRow,
            focusedField === 'code' ? styles.underlineRowFocused : null,
          ]}>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="123456"
            placeholderTextColor="#94a3b8"
            keyboardType="numeric"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onFocus={() => setFocusedField('code')}
            onBlur={() => setFocusedField((current) => (current === 'code' ? null : current))}
            style={styles.textInput}
          />
        </View>
      </View>

      <ResetPasswordField
        label="Yeni şifre"
        value={newPassword}
        placeholder="Yeni şifreni gir"
        isFocused={focusedField === 'newPassword'}
        isVisible={showNewPassword}
        toggleShowLabel="Şifreyi göster"
        toggleHideLabel="Şifreyi gizle"
        returnKeyType="next"
        onChangeText={setNewPassword}
        onToggleVisibility={() => setShowNewPassword((current) => !current)}
        onFocus={() => setFocusedField('newPassword')}
        onBlur={() => setFocusedField((current) => (current === 'newPassword' ? null : current))}
        footer={<PasswordRequirements password={newPassword} />}
      />

      <ResetPasswordField
        label="Yeni şifre tekrar"
        value={confirmPassword}
        placeholder="Yeni şifreni tekrar gir"
        isFocused={focusedField === 'confirmPassword'}
        isVisible={showConfirmPassword}
        toggleShowLabel="Şifre tekrarını göster"
        toggleHideLabel="Şifre tekrarını gizle"
        returnKeyType="done"
        onChangeText={setConfirmPassword}
        onToggleVisibility={() => setShowConfirmPassword((current) => !current)}
        onFocus={() => setFocusedField('confirmPassword')}
        onBlur={() =>
          setFocusedField((current) => (current === 'confirmPassword' ? null : current))
        }
        onSubmitEditing={() => {
          void handleResetPassword();
        }}
      />

      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={() => {
          void handleResetPassword();
        }}
        style={({ pressed }) => [
          styles.submitButton,
          pressed ? styles.submitButtonPressed : null,
          loading ? styles.submitButtonDisabled : null,
        ]}>
        {loading ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.submitButtonText}>Şifreyi Sıfırla</Text>
        )}
      </Pressable>

      <View style={styles.secondaryActionWrap}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onNavigate('forgot-password')}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed ? styles.secondaryButtonPressed : null,
          ]}>
          <Text style={styles.secondaryButtonText}>Yeni kod iste</Text>
        </Pressable>
      </View>

      <View style={styles.backRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onNavigate('login')}
          hitSlop={8}>
          <Text style={styles.backLink}>Giriş ekranına dön</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    marginBottom: 22,
  },
  fieldLabel: {
    color: '#5c5942',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  fieldLabelFocused: {
    color: '#262415',
  },
  underlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.25,
    borderBottomColor: '#cfcda0',
    paddingBottom: 8,
    gap: 10,
  },
  underlineRowFocused: {
    borderBottomColor: '#262415',
    borderBottomWidth: 1.5,
  },
  textInput: {
    flex: 1,
    color: '#262415',
    fontSize: 16,
    fontWeight: '500',
    paddingVertical: 4,
  },
  eyeButton: {
    padding: 4,
  },
  timerBox: {
    marginBottom: 20,
    alignItems: 'center',
    gap: 4,
  },
  timerText: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    textAlign: 'center',
  },
  timerActive: {
    color: '#16a34a',
  },
  timerExpired: {
    color: '#b91c1c',
  },
  timerHint: {
    fontSize: 13,
    lineHeight: 18,
    color: '#5c5942',
    textAlign: 'center',
  },
  submitButton: {
    marginTop: 8,
    height: 52,
    borderRadius: 8,
    backgroundColor: '#262415',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonPressed: {
    backgroundColor: '#3b3822',
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#faf9e8',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryActionWrap: {
    marginTop: 14,
  },
  secondaryButton: {
    height: 50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cfcda0',
    backgroundColor: '#e3e2b5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonPressed: {
    backgroundColor: '#d8d7a6',
  },
  secondaryButtonText: {
    color: '#262415',
    fontSize: 15,
    fontWeight: '600',
  },
  backRow: {
    marginTop: 24,
    alignItems: 'center',
  },
  backLink: {
    color: '#262415',
    fontSize: 14,
    fontWeight: '700',
  },
});
