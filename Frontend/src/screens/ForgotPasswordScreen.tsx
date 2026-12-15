import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AuthFormHeader } from '@/src/components/AuthScreenLayout';
import { AuthMode } from '@/src/types/auth';

import { forgotPassword } from '../api/auth';

type ForgotPasswordScreenProps = {
  onNavigate: (mode: AuthMode) => void;
  onRecoveryIdentifierResolved: (value: string, expiresInSeconds: number) => void;
};

export function ForgotPasswordScreen({
  onNavigate,
  onRecoveryIdentifierResolved,
}: Readonly<ForgotPasswordScreenProps>) {
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleForgotPassword = async () => {
    if (!usernameOrEmail.trim()) {
      setError('Kullanıcı adı veya e-posta gir.');
      setSuccess('');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const trimmedValue = usernameOrEmail.trim();
      const response = await forgotPassword(trimmedValue);
      const expiresInSeconds =
        Number.isFinite(response.expiresInSeconds) && response.expiresInSeconds > 0
          ? response.expiresInSeconds
          : 60;
      onRecoveryIdentifierResolved(trimmedValue, expiresInSeconds);
      setSuccess(response.message);
      onNavigate('reset-password');
    } catch (requestError) {
      setSuccess('');
      setError(requestError instanceof Error ? requestError.message : 'Sıfırlama kodu istenemedi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AuthFormHeader
        title="Şifremi Unuttum"
        description="Kullanıcı adını veya e-postanı gir, sana şifre sıfırlama kodu gönderelim. Google ile oluşturulan hesaplarda şifre sıfırlama kullanılmaz."
        error={error}
        success={success}
      />
      <View style={styles.fieldGroup}>
        <Text style={[styles.fieldLabel, isFocused ? styles.fieldLabelFocused : null]}>
          Kullanıcı adı veya e-posta
        </Text>
        <View style={[styles.underlineRow, isFocused ? styles.underlineRowFocused : null]}>
          <TextInput
            value={usernameOrEmail}
            onChangeText={setUsernameOrEmail}
            placeholder="ornek@mail.com"
            placeholderTextColor="#94a3b8"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => {
              void handleForgotPassword();
            }}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            style={styles.textInput}
          />
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={() => {
          void handleForgotPassword();
        }}
        style={({ pressed }) => [
          styles.submitButton,
          pressed ? styles.submitButtonPressed : null,
          loading ? styles.submitButtonDisabled : null,
        ]}>
        {loading ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.submitButtonText}>Kodu Gönder</Text>
        )}
      </Pressable>

      <View style={styles.secondaryActionWrap}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onNavigate('reset-password')}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed ? styles.secondaryButtonPressed : null,
          ]}>
          <Text style={styles.secondaryButtonText}>Kodum zaten var</Text>
        </Pressable>
      </View>

      <View style={styles.backRow}>
        <Text style={styles.backPrompt}>Şifreni hatırladın mı? </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => onNavigate('login')}
          hitSlop={8}>
          <Text style={styles.backLink}>Giriş yap</Text>
        </Pressable>
      </View>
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
    marginTop: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPrompt: {
    color: '#5c5942',
    fontSize: 14,
    fontWeight: '500',
  },
  backLink: {
    color: '#262415',
    fontSize: 14,
    fontWeight: '700',
  },
});
