const defaultApiBaseUrl = 'http://localhost:5284';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL ?? defaultApiBaseUrl
).replace(/\/$/, '');

export const CONTACT_EMAIL =
  process.env.EXPO_PUBLIC_CONTACT_EMAIL?.trim() || 'support@example.com';
