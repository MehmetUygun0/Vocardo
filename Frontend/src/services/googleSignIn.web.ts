export function getGoogleIdToken(): Promise<string | null> {
  return Promise.reject(
    new Error('Google ile giriş şu anda Android/iOS uygulamasında kullanılabilir.')
  );
}
