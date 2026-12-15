import {
  ActivityRewardResponse,
  DailyWordCard,
  DashboardSummaryResponse,
  ForgotPasswordResponse,
  GoogleLoginResponse,
  LibraryWordsResponse,
  LoginRequest,
  PracticeMode,
  PracticeSessionResponse,
  ProfileResponse,
  ReadingAdjustDirection,
  ReadingAdjustResponse,
  ReadingLibrarySamplesResponse,
  ReadingProgressResponse,
  ReadingSessionResponse,
  RegisterRequest,
  ResetPasswordRequest,
  StoryJobStatusResponse,
  TokenResponse,
  UpdateLevelRequest,
  WordChainResponse,
  WordleGameResponse,
  WordTestResultItem,
} from '@/src/types/auth';

import { apiRequest, withBearerToken } from './client';

export function login(payload: LoginRequest) {
  return apiRequest<TokenResponse>('/api/User/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginWithGoogle(idToken: string) {
  return apiRequest<GoogleLoginResponse>('/api/User/google-login', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export function register(payload: RegisterRequest) {
  return apiRequest<void>('/api/User/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function forgotPassword(usernameOrEmail: string) {
  return apiRequest<ForgotPasswordResponse>('/api/User/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ userNameOrEmail: usernameOrEmail.trim() }),
  });
}

export function resetPassword(payload: ResetPasswordRequest) {
  return apiRequest<{ message: string }>('/api/User/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getProfile(accessToken: string) {
  return apiRequest<ProfileResponse>('/api/User/profile', {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });
}

export function getDashboardSummary(accessToken: string) {
  return apiRequest<DashboardSummaryResponse>('/api/Dashboard/summary', {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });
}

export function updateDailyWords(accessToken: string, dailyNewWords: number) {
  return apiRequest<{ dailyNewWords: number }>('/api/User/profile/daily-words', {
    method: 'PUT',
    headers: withBearerToken(accessToken),
    body: JSON.stringify({ dailyNewWords }),
  });
}

export function updateLevel(accessToken: string, payload: UpdateLevelRequest) {
  return apiRequest<unknown>('/api/User/profile/users-level-update', {
    method: 'PUT',
    headers: withBearerToken(accessToken),
    body: JSON.stringify(payload),
  });
}

export function updateTheme(accessToken: string, isDarkMode: boolean) {
  return apiRequest<{ isDarkMode: boolean }>('/api/User/profile/theme', {
    method: 'PUT',
    headers: withBearerToken(accessToken),
    body: JSON.stringify({ isDarkMode }),
  });
}

export function deleteAccount(accessToken: string) {
  return apiRequest<{ message: string }>('/api/User/account', {
    method: 'DELETE',
    headers: withBearerToken(accessToken),
  });
}

type DailyWordsOptions = {
  forceNew?: boolean;
};

export function getDailyWords(accessToken: string, options?: DailyWordsOptions) {
  const query = options?.forceNew ? '?forceNew=true' : '';

  return apiRequest<DailyWordCard[]>(`/api/Word/daily-word${query}`, {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });
}

export function saveTestResults(accessToken: string, payload: WordTestResultItem[]) {
  return apiRequest<ActivityRewardResponse>('/api/Word/daily-word-result', {
    method: 'POST',
    headers: withBearerToken(accessToken),
    body: JSON.stringify(payload),
  });
}

export function getWordleNewGame(accessToken: string, wordLength: number) {
  return apiRequest<WordleGameResponse>(`/api/Wordle/new-game?length=${wordLength}`, {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });
}

const STORY_JOB_POLL_INTERVAL_MS = 1500;
const STORY_JOB_MAX_POLL_ATTEMPTS = 60;

type WordChainInitialResponse = {
  story?: string | null;
  jobId?: string | null;
  status?: string | null;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getWordChainJob(accessToken: string, jobId: string) {
  return apiRequest<StoryJobStatusResponse>(
    `/api/WordChain/jobs/${encodeURIComponent(jobId)}`,
    {
      method: 'GET',
      headers: withBearerToken(accessToken),
    }
  );
}

async function pollWordChainJob(accessToken: string, jobId: string): Promise<WordChainResponse> {
  for (let attempt = 0; attempt < STORY_JOB_MAX_POLL_ATTEMPTS; attempt += 1) {
    await delay(STORY_JOB_POLL_INTERVAL_MS);

    const job = await getWordChainJob(accessToken, jobId);
    if (job.status === 'Completed') {
      const completedStory = job.story?.trim() ?? '';
      if (!completedStory) {
        throw new Error('Hikâye metni boş döndü. Lütfen tekrar dene.');
      }
      return { story: completedStory };
    }

    if (job.status === 'Failed') {
      throw new Error(job.errorMessage || 'Hikâye oluşturulamadı.');
    }
  }

  throw new Error('Hikâye oluşturma zaman aşımına uğradı. Lütfen tekrar dene.');
}

export async function getWordChain(accessToken: string): Promise<WordChainResponse> {
  const initial = await apiRequest<WordChainInitialResponse>('/api/WordChain/get-word-chain', {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });

  if (typeof initial?.story === 'string' && initial.story.trim().length > 0) {
    return { story: initial.story };
  }

  if (typeof initial?.jobId === 'string' && initial.jobId.trim().length > 0) {
    return pollWordChainJob(accessToken, initial.jobId);
  }

  throw new Error('Hikâye yanıtı geçersiz. Lütfen tekrar dene.');
}

export function getPracticeSession(accessToken: string, mode: PracticeMode) {
  return apiRequest<PracticeSessionResponse>(`/api/Practice/session?mode=${mode}`, {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });
}

export function getLibraryWords(accessToken: string, level: string) {
  return apiRequest<LibraryWordsResponse>(
    `/api/Word/library?level=${encodeURIComponent(level)}`,
    {
      method: 'GET',
      headers: withBearerToken(accessToken),
    }
  );
}

export function savePracticeActivity(
  accessToken: string,
  payload: { attemptCount: number; correctCount: number }
) {
  return apiRequest<ActivityRewardResponse>('/api/Practice/activity', {
    method: 'POST',
    headers: withBearerToken(accessToken),
    body: JSON.stringify(payload),
  });
}

export function getReadingSession(accessToken: string) {
  return apiRequest<ReadingSessionResponse>('/api/Practice/reading/session', {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });
}

export function getReadingLibrarySamples(accessToken: string) {
  return apiRequest<ReadingLibrarySamplesResponse>('/api/Practice/reading/library-samples', {
    method: 'GET',
    headers: withBearerToken(accessToken),
  });
}

export function saveReadingProgress(accessToken: string, lastReadId: number) {
  return apiRequest<ReadingProgressResponse>('/api/Practice/reading/progress', {
    method: 'POST',
    headers: withBearerToken(accessToken),
    body: JSON.stringify({ lastReadId }),
  });
}

export function adjustReadingLevel(
  accessToken: string,
  payload: {
    currentCardId: number;
    direction: ReadingAdjustDirection;
    remainingCount: number;
  }
) {
  return apiRequest<ReadingAdjustResponse>('/api/Practice/reading/adjust', {
    method: 'POST',
    headers: withBearerToken(accessToken),
    body: JSON.stringify(payload),
  });
}
