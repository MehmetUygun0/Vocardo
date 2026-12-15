import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthShell } from '@/src/components/AuthScreenLayout';
import { getGuidedTutorialPendingKey } from '@/src/data/tutorialData';
import { ForgotPasswordScreen } from '@/src/screens/ForgotPasswordScreen';
import { HomeDashboardScreen } from '@/src/screens/HomeDashboardScreen';
import { LoginScreen } from '@/src/screens/LoginScreen';
import { OnboardingWelcomeScreen } from '@/src/screens/OnboardingWelcomeScreen';
import { RegisterScreen } from '@/src/screens/RegisterScreen';
import { ResetPasswordScreen } from '@/src/screens/ResetPasswordScreen';
import { colors } from '@/src/theme';
import { AuthMode } from '@/src/types/auth';
import {
  clearAuthSession,
  getAuthSession,
  refreshStoredSession,
  saveAuthSession,
  subscribeToAuthSessionCleared,
  subscribeToAuthSessionUpdated,
} from '@/src/utils/authSession';
import { getUserStorageKey } from '@/src/utils/formatters';
import { useAndroidBackHandler } from '@/src/utils/useAndroidBackHandler';

const ONBOARDING_PENDING_KEY_PREFIX = 'onboarding_pending_v1';

function getOnboardingPendingKey(userName: string) {
  return getUserStorageKey(ONBOARDING_PENDING_KEY_PREFIX, userName);
}

export default function AuthHomeScreen() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [resetDeadline, setResetDeadline] = useState<number | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [profileUserName, setProfileUserName] = useState('Vocardo Öğrencisi');
  const [accessToken, setAccessToken] = useState('');
  const [isBootstrappingSession, setIsBootstrappingSession] = useState(true);

  useEffect(() => {
    const unsubscribeCleared = subscribeToAuthSessionCleared(() => {
      setIsLoggedIn(false);
      setNeedsOnboarding(false);
      setAccessToken('');
      setProfileUserName('Vocardo Öğrencisi');
      setMode('login');
      setIsBootstrappingSession(false);
    });

    const unsubscribeUpdated = subscribeToAuthSessionUpdated((session) => {
      setProfileUserName(session.userName);
      setAccessToken(session.accessToken);
    });

    const bootstrapSession = async () => {
      try {
        const savedSession = await getAuthSession();

        if (!savedSession) {
          return;
        }

        const refreshedSession = await refreshStoredSession();
        if (!refreshedSession) {
          return;
        }

        const pendingFlag = await AsyncStorage.getItem(
          getOnboardingPendingKey(refreshedSession.userName)
        );
        setProfileUserName(refreshedSession.userName);
        setAccessToken(refreshedSession.accessToken);
        setNeedsOnboarding(pendingFlag === 'true');
        setIsLoggedIn(true);
      } finally {
        setIsBootstrappingSession(false);
      }
    };

    void bootstrapSession();

    return () => {
      unsubscribeCleared();
      unsubscribeUpdated();
    };
  }, []);

  const handleAuthBackPress = useCallback(() => {
    if (mode === 'reset-password') {
      setMode('forgot-password');
      return true;
    }

    setRecoveryIdentifier('');
    setResetDeadline(null);
    setMode('login');
    return true;
  }, [mode]);

  useAndroidBackHandler(
    handleAuthBackPress,
    !isLoggedIn && !isBootstrappingSession && mode !== 'login'
  );

  const handleAuthenticated = async (
    payload: {
      userName: string;
      accessToken: string;
      refreshToken: string;
      isNewUser?: boolean;
    },
    options?: { requiresOnboarding?: boolean }
  ) => {
    const shouldShowOnboarding =
      options?.requiresOnboarding === true || payload.isNewUser === true;

    await saveAuthSession({
      userName: payload.userName,
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
    });

    if (shouldShowOnboarding) {
      await AsyncStorage.multiSet([
        [getOnboardingPendingKey(payload.userName), 'true'],
        [getGuidedTutorialPendingKey(payload.userName), 'true'],
      ]);
      setNeedsOnboarding(true);
    } else {
      const pendingFlag = await AsyncStorage.getItem(
        getOnboardingPendingKey(payload.userName)
      );
      setNeedsOnboarding(pendingFlag === 'true');
    }

    setProfileUserName(payload.userName);
    setAccessToken(payload.accessToken);
    setIsLoggedIn(true);
  };

  const handleOnboardingComplete = async () => {
    await AsyncStorage.removeItem(getOnboardingPendingKey(profileUserName));
    setNeedsOnboarding(false);
  };

  const handleLogout = async () => {
    await clearAuthSession();
    setIsLoggedIn(false);
    setNeedsOnboarding(false);
    setAccessToken('');
    setProfileUserName('Vocardo Öğrencisi');
    setMode('login');
  };

  const handleNavigate = (nextMode: AuthMode) => {
    if (nextMode === 'login') {
      setRecoveryIdentifier('');
      setResetDeadline(null);
    }

    if (nextMode === 'forgot-password') {
      setResetDeadline(null);
    }

    setMode(nextMode);
  };

  if (isBootstrappingSession) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
        <View style={styles.bootSplash}>
          <Image
            source={require('../../assets/branding/vocardo-logo-transparent-1024.png')}
            style={styles.bootLogo}
            resizeMode="contain"
            fadeDuration={0}
            accessibilityLabel="Vocardo logosu"
          />
          <ActivityIndicator style={styles.bootIndicator} size="small" color={colors.accent} />
          <Text style={styles.bootText}>Oturum kontrol ediliyor...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isLoggedIn) {
    if (needsOnboarding) {
      return (
        <OnboardingWelcomeScreen
          accessToken={accessToken}
          userName={profileUserName}
          onComplete={() => {
            void handleOnboardingComplete();
          }}
        />
      );
    }

    return (
      <HomeDashboardScreen
        accessToken={accessToken}
        userName={profileUserName}
        onLogout={() => {
          void handleLogout();
        }}
      />
    );
  }

  const renderAuthContent = () => {
    if (mode === 'register') {
      return (
        <RegisterScreen
          onNavigate={handleNavigate}
          onRegisterSuccess={(payload) => {
            void handleAuthenticated(payload, { requiresOnboarding: true });
          }}
        />
      );
    }

    if (mode === 'forgot-password') {
      return (
        <ForgotPasswordScreen
          onNavigate={handleNavigate}
          onRecoveryIdentifierResolved={(value, expiresInSeconds) => {
            setRecoveryIdentifier(value);
            setResetDeadline(Date.now() + expiresInSeconds * 1000);
          }}
        />
      );
    }

    if (mode === 'reset-password') {
      return (
        <ResetPasswordScreen
          onNavigate={handleNavigate}
          nameOrEmail={recoveryIdentifier}
          resetDeadline={resetDeadline}
        />
      );
    }

    return (
      <LoginScreen
        onNavigate={handleNavigate}
        onLoginSuccess={(payload) => {
          void handleAuthenticated(payload);
        }}
      />
    );
  };

  return <AuthShell transitionKey={mode}>{renderAuthContent()}</AuthShell>;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  bootSplash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  bootLogo: {
    width: 210,
    height: 210,
  },
  bootIndicator: {
    marginTop: 24,
  },
  bootText: {
    marginTop: 10,
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
});
