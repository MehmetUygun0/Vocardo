export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function getUserStorageKey(prefix: string, userName: string): string {
  const normalizedUserName = userName.trim().toLocaleLowerCase('tr-TR');
  return `${prefix}:${normalizedUserName || 'anonymous'}`;
}

export function getFirstName(userName: string): string {
  return userName.trim().split(/\s+/)[0] || 'öğrenci';
}
