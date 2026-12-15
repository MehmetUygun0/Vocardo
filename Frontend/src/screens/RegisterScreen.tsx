import { useState } from 'react';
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
import { PrivacyPolicyModal } from '@/src/components/PrivacyPolicyModal';
import { AuthMode } from '@/src/types/auth';
import {
  isPasswordValid,
  PASSWORD_REQUIREMENTS_ERROR,
} from '@/src/utils/passwordPolicy';

import { login, register } from '../api/auth';

type RegisterScreenProps = {
  onNavigate: (mode: AuthMode) => void;
  onRegisterSuccess: (payload: {
    userName: string;
    accessToken: string;
    refreshToken: string;
  }) => void;
};

type RegisterField = 'userName' | 'email' | 'password' | 'confirmPassword';

function isValidEmailAddress(value: string): boolean {
  if (!value || /\s/.test(value)) {
    return false;
  }

  const parts = value.split('@');
  if (parts.length !== 2) {
    return false;
  }

  const [localPart, domainPart] = parts;
  if (!localPart || !domainPart) {
    return false;
  }

  const dotIndex = domainPart.indexOf('.');
  return dotIndex > 0 && dotIndex < domainPart.length - 1;
}

function validateRegisterForm(
  normalizedUserName: string,
  normalizedEmail: string,
  password: string,
  confirmPassword: string
): string | null {
  if (!normalizedUserName || !normalizedEmail || !password) {
    return 'Kullanıcı adı, e-posta ve şifre gerekli.';
  }
  if (normalizedUserName.length < 3 || normalizedUserName.length > 80) {
    return 'Kullanıcı adı 3 ile 80 karakter arasında olmalıdır.';
  }
  if (!isValidEmailAddress(normalizedEmail)) {
    return 'Geçerli bir e-posta adresi girin.';
  }
  if (!isPasswordValid(password)) {
    return PASSWORD_REQUIREMENTS_ERROR;
  }
  if (password !== confirmPassword) {
    return 'Şifreler birbiriyle aynı olmalıdır.';
  }
  return null;
}

type RegisterPasswordFieldProps = {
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

function RegisterPasswordField({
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
}: RegisterPasswordFieldProps) {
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

export function RegisterScreen({ onNavigate, onRegisterSuccess }: RegisterScreenProps) {
  const [userName, setUserName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<RegisterField | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [isPrivacyPolicyVisible, setIsPrivacyPolicyVisible] = useState(false);

  const handleRegister = async () => {
    const normalizedUserName = userName.trim();
    const normalizedEmail = email.trim();

    const validationError = validateRegisterForm(
      normalizedUserName,
      normalizedEmail,
      password,
      confirmPassword
    );
    if (validationError) {
      setError(validationError);
      setSuccess('');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuccess('');
      await register({ userName: normalizedUserName, email: normalizedEmail, password });
      const tokens = await login({ userName: normalizedUserName, password });
      setSuccess('Kayıt başarılı, yönlendiriliyorsunuz...');
      await new Promise((resolve) => setTimeout(resolve, 1000));
      onRegisterSuccess({
        userName: normalizedUserName,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      });
    } catch (requestError) {
      setSuccess('');
      setError(requestError instanceof Error ? requestError.message : 'Kayıt tamamlanamadı.');
    } finally {
      setLoading(false);
    }
  };

  let maskedTitleCount = showPassword ? 0 : password.length;
  if (focusedField === 'confirmPassword') {
    maskedTitleCount = showConfirmPassword ? 0 : confirmPassword.length;
  }

  return (
    <>
      <AuthFormHeader
        title="Kayıt Ol"
        maskedCount={maskedTitleCount}
        error={error}
        success={success}
      />
        <View style={styles.fieldGroup}>
          <Text
            style={[
              styles.fieldLabel,
              focusedField === 'userName' ? styles.fieldLabelFocused : null,
            ]}>
            Kullanıcı adı
          </Text>
          <View
            style={[
              styles.underlineRow,
              focusedField === 'userName' ? styles.underlineRowFocused : null,
            ]}>
            <TextInput
              value={userName}
              onChangeText={setUserName}
              placeholder="Bir kullanıcı adı seç"
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              onFocus={() => setFocusedField('userName')}
              onBlur={() =>
                setFocusedField((current) => (current === 'userName' ? null : current))
              }
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text
            style={[
              styles.fieldLabel,
              focusedField === 'email' ? styles.fieldLabelFocused : null,
            ]}>
            E-posta
          </Text>
          <View
            style={[
              styles.underlineRow,
              focusedField === 'email' ? styles.underlineRowFocused : null,
            ]}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="ornek@mail.com"
              placeholderTextColor="#94a3b8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              onFocus={() => setFocusedField('email')}
              onBlur={() =>
                setFocusedField((current) => (current === 'email' ? null : current))
              }
              style={styles.textInput}
            />
          </View>
        </View>

        <RegisterPasswordField
          label="Şifre"
          value={password}
          placeholder="Bir şifre oluştur"
          isFocused={focusedField === 'password'}
          isVisible={showPassword}
          toggleShowLabel="Şifreyi göster"
          toggleHideLabel="Şifreyi gizle"
          returnKeyType="next"
          onChangeText={setPassword}
          onToggleVisibility={() => setShowPassword((current) => !current)}
          onFocus={() => setFocusedField('password')}
          onBlur={() => setFocusedField((current) => (current === 'password' ? null : current))}
          footer={<PasswordRequirements password={password} />}
        />

        <RegisterPasswordField
          label="Şifre tekrar"
          value={confirmPassword}
          placeholder="Şifreni tekrar gir"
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
            void handleRegister();
          }}
        />

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => {
            void handleRegister();
          }}
          style={({ pressed }) => [
            styles.submitButton,
            pressed ? styles.submitButtonPressed : null,
            loading ? styles.submitButtonDisabled : null,
          ]}>
          {loading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.submitButtonText}>Kayıt Ol</Text>
          )}
        </Pressable>

        <View style={styles.loginRow}>
          <Text style={styles.loginPrompt}>Zaten hesabın var mı? </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate('login')}
            hitSlop={8}>
            <Text style={styles.loginLink}>Giriş yap</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => setIsPrivacyPolicyVisible(true)}
          style={styles.privacyLinkButton}
          hitSlop={8}>
          <Text style={styles.privacyLinkText}>Gizlilik Politikası</Text>
        </Pressable>

      <PrivacyPolicyModal
        visible={isPrivacyPolicyVisible}
        onClose={() => setIsPrivacyPolicyVisible(false)}
      />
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
  loginRow: {
    marginTop: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginPrompt: {
    color: '#5c5942',
    fontSize: 14,
    fontWeight: '500',
  },
  loginLink: {
    color: '#262415',
    fontSize: 14,
    fontWeight: '700',
  },
  privacyLinkButton: {
    marginTop: 18,
    alignSelf: 'center',
  },
  privacyLinkText: {
    color: '#7a775d',
    fontSize: 12,
    fontWeight: '500',
  },
});
