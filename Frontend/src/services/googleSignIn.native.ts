export async function getGoogleIdToken() {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();

  if (!webClientId) {
    throw new Error('Google OAuth Web Client ID henüz uygulamaya eklenmedi.');
  }

  try {
    const {
      GoogleOneTapSignIn,
      isCancelledResponse,
      isNoSavedCredentialFoundResponse,
      isSuccessResponse,
    } = await import('react-native-nitro-google-signin');

    GoogleOneTapSignIn.configure({
      webClientId,
      iosClientId: iosClientId || null,
      offlineAccess: false,
      autoSelectOnSignIn: false,
    });

    await GoogleOneTapSignIn.checkPlayServices(true);

    let response = await GoogleOneTapSignIn.signIn();
    if (isNoSavedCredentialFoundResponse(response)) {
      response = await GoogleOneTapSignIn.createAccount();
    }
    if (isNoSavedCredentialFoundResponse(response)) {
      response = await GoogleOneTapSignIn.presentExplicitSignIn();
    }

    if (isCancelledResponse(response)) {
      return null;
    }

    if (!isSuccessResponse(response) || !response.data?.idToken) {
      throw new Error('Google hesabından kimlik doğrulama bilgisi alınamadı.');
    }

    return response.data.idToken;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Google')) {
      throw error;
    }

    throw new Error(
      'Google girişi başlatılamadı. Uygulamayı Expo Go yerine development build ile açtığınızdan emin olun.',
    );
  }
}
