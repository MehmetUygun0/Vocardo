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

    if (!normalizedUserName || !normalizedEmail || !password) {
      setError('Kullanıcı adı, e-posta ve şifre gerekli.');
      setSuccess('');
      return;
    }

    if (normalizedUserName.length < 3 || normalizedUserName.length > 80) {
      setError('Kullanıcı adı 3 ile 80 karakter arasında olmalıdır.');
      setSuccess('');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Geçerli bir e-posta adresi girin.');
      setSuccess('');
      return;
    }

    if (!isPasswordValid(password)) {
      setError(PASSWORD_REQUIREMENTS_ERROR);
      setSuccess('');
      return;
    }

    if (password !== confirmPassword) {
      setError('Şifreler birbiriyle aynı olmalıdır.');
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

  const maskedTitleCount =
    focusedField === 'confirmPassword'
      ? showConfirmPassword
        ? 0
        : confirmPassword.length
      : showPassword
        ? 0
        : password.length;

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

        <View style={styles.fieldGroup}>
          <Text
            style={[
              styles.fieldLabel,
              focusedField === 'password' ? styles.fieldLabelFocused : null,
            ]}>
            Şifre
          </Text>
          <View
            style={[
              styles.underlineRow,
              focusedField === 'password' ? styles.underlineRowFocused : null,
            ]}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Bir şifre oluştur"
              placeholderTextColor="#94a3b8"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              onFocus={() => setFocusedField('password')}
              onBlur={() =>
                setFocusedField((current) => (current === 'password' ? null : current))
              }
              style={styles.textInput}
            />
            {password.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                onPress={() => setShowPassword((current) => !current)}
                style={styles.eyeButton}
                hitSlop={8}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color="#64748b"
                />
              </Pressable>
            ) : null}
          </View>
          <PasswordRequirements password={password} />
        </View>

        <View style={styles.fieldGroup}>
          <Text
            style={[
              styles.fieldLabel,
              focusedField === 'confirmPassword' ? styles.fieldLabelFocused : null,
            ]}>
            Şifre tekrar
          </Text>
          <View
            style={[
              styles.underlineRow,
              focusedField === 'confirmPassword' ? styles.underlineRowFocused : null,
            ]}>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Şifreni tekrar gir"
              placeholderTextColor="#94a3b8"
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleRegister();
              }}
              onFocus={() => setFocusedField('confirmPassword')}
              onBlur={() =>
                setFocusedField((current) => (current === 'confirmPassword' ? null : current))
              }
              style={styles.textInput}
            />
            {confirmPassword.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showConfirmPassword ? 'Şifre tekrarını gizle' : 'Şifre tekrarını göster'
                }
                onPress={() => setShowConfirmPassword((current) => !current)}
                style={styles.eyeButton}
                hitSlop={8}>
                <Ionicons
                  name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color="#64748b"
                />
              </Pressable>
            ) : null}
          </View>
        </View>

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
