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
import { GoogleSignInButton } from '@/src/components/GoogleSignInButton';
import { PrivacyPolicyModal } from '@/src/components/PrivacyPolicyModal';
import { AuthMode } from '@/src/types/auth';

import { login, loginWithGoogle } from '../api/auth';
import { getGoogleIdToken } from '../services/googleSignIn';

type LoginScreenProps = {
  onNavigate: (mode: AuthMode) => void;
  onLoginSuccess: (payload: {
    userName: string;
    accessToken: string;
    refreshToken: string;
    isNewUser?: boolean;
  }) => void;
};

export function LoginScreen({ onNavigate, onLoginSuccess }: Readonly<LoginScreenProps>) {
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'userName' | 'password' | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [isPrivacyPolicyVisible, setIsPrivacyPolicyVisible] = useState(false);

  const isBusy = loading || googleLoading;
  const maskedLetterCount = showPassword ? 0 : password.length;

  const handleLogin = async () => {
    if (!userName.trim() || !password.trim()) {
      setError('Kullanıcı adı ve şifre gerekli.');
      setSuccess('');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuccess('');
      const tokens = await login({ userName: userName.trim(), password });
      onLoginSuccess({
        userName: userName.trim(),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      });
    } catch (requestError) {
      setSuccess('');
      setError(requestError instanceof Error ? requestError.message : 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setGoogleLoading(true);
      setError('');
      setSuccess('');

      const idToken = await getGoogleIdToken();
      if (!idToken) {
        return;
      }

      const session = await loginWithGoogle(idToken);
      if (session.accountLinked && session.message) {
        setSuccess(session.message);
        await new Promise((resolve) => setTimeout(resolve, 1800));
      }

      onLoginSuccess({
        userName: session.userName,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        isNewUser: session.isNewUser === true,
      });
    } catch (requestError) {
      setSuccess('');
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Google ile giriş yapılamadı.',
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <>
      <AuthFormHeader
        title="Giriş Yap"
        maskedCount={maskedLetterCount}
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
              placeholder="Kullanıcı adını gir"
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
          {focusedField === 'password' || password.length > 0 ? (
            <Text
              style={[
                styles.fieldLabel,
                focusedField === 'password' ? styles.fieldLabelFocused : null,
              ]}>
              Şifre
            </Text>
          ) : null}
          <View
            style={[
              styles.underlineRow,
              focusedField === 'password' ? styles.underlineRowFocused : null,
            ]}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Şifre"
              placeholderTextColor="#94a3b8"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleLogin();
              }}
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
            <Pressable
              accessibilityRole="button"
              onPress={() => onNavigate('forgot-password')}
              hitSlop={8}>
              <Text style={styles.forgotLink}>Unuttun mu?</Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={isBusy}
          onPress={() => {
            void handleLogin();
          }}
          style={({ pressed }) => [
            styles.loginButton,
            pressed ? styles.loginButtonPressed : null,
            isBusy ? styles.loginButtonDisabled : null,
          ]}>
          {loading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.loginButtonText}>Giriş Yap</Text>
          )}
        </Pressable>

        <Text style={styles.orContinueText}>Veya şununla devam et</Text>

        <View style={styles.socialRow}>
          <GoogleSignInButton
            onPress={() => {
              void handleGoogleLogin();
            }}
            loading={googleLoading}
            disabled={loading}
          />
        </View>

        <View style={styles.createAccountRow}>
          <Text style={styles.createAccountPrompt}>Hesabın yok mu? </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate('register')}
            hitSlop={8}>
            <Text style={styles.createAccountLink}>Hemen oluştur</Text>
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
    marginBottom: 24,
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
  forgotLink: {
    color: '#262415',
    fontSize: 14,
    fontWeight: '700',
  },
  loginButton: {
    marginTop: 8,
    height: 52,
    borderRadius: 8,
    backgroundColor: '#262415',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginButtonPressed: {
    backgroundColor: '#3b3822',
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: '#faf9e8',
    fontSize: 16,
    fontWeight: '700',
  },
  orContinueText: {
    marginTop: 34,
    marginBottom: 16,
    textAlign: 'center',
    color: '#5c5942',
    fontSize: 14,
    fontWeight: '500',
  },
  socialRow: {
    width: '100%',
  },
  createAccountRow: {
    marginTop: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createAccountPrompt: {
    color: '#5c5942',
    fontSize: 14,
    fontWeight: '500',
  },
  createAccountLink: {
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
