export type AuthMode =
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'reset-password';

export type LoginRequest = {
  userName: string;
  password: string;
};

export type GoogleLoginResponse = TokenResponse & {
  userName: string;
  accountLinked?: boolean;
  isNewUser?: boolean;
  message?: string | null;
};

export type RegisterRequest = {
  userName: string;
  password: string;
  email: string;
};

export type ResetPasswordRequest = {
  userNameOrEmail: string;
  code: number;
  newPassword: string;
};

export type ForgotPasswordResponse = {
  message: string;
  expiresInSeconds: number;
};

export type TokenResponse = {
  accessToken: string;
  refreshToken: string;
};

export type AuthSession = {
  userName: string;
  accessToken: string;
  refreshToken: string;
};

export type ProfileLevelStat = {
  level: string;
  words: number;
};

export type ProfileResponse = {
  userName: string;
  createdAt: string;
  level: string;
  totalLearnedWords: number;
  dailyNewWords: number;
  hasCompletedDailyStudyToday: boolean;
  isDarkMode?: boolean;
  currentLevelSkipCount?: number;
  freeLevelWordLimit?: number;
  isDailyWordLimitReached?: boolean;
  levelBasedLearnedWords: ProfileLevelStat[];
};

export type DashboardActivityDay = {
  date: string;
  recalledWords: number;
};

export type DashboardRecentWord = {
  wordId: number;
  englishWord: string;
  turkishWord: string;
  stage: string;
  progressPercentage: number;
  nextReviewDate?: string | null;
  isLearned: boolean;
};

export type DashboardSummaryResponse = {
  userName: string;
  currentLevel: string;
  focusMessage: string;
  dailyNewWordGoal: number;
  dueReviewWords: number;
  learningWords: number;
  learnedWords: number;
  recalledToday: number;
  currentStreakDays: number;
  totalWordsAtLevel: number;
  learnedWordsAtLevel: number;
  levelProgressPercentage: number;
  weeklyRecallCount: number;
  currentLevelSkipCount?: number;
  freeLevelWordLimit?: number;
  isDailyWordLimitReached?: boolean;
  weeklyActivity: DashboardActivityDay[];
  recentWords: DashboardRecentWord[];
};

export type ActivityRewardResponse = {
  currentStreakDays: number;
};

export type UpdateLevelRequest = {
  level: string;
};

export type DailyWordSample = {
  id: number;
  engSamples: string;
  turSamples: string;
};

export type DailyWordCard = {
  wordId: number;
  engWordName: string;
  turWordName: string;
  wordSamples: DailyWordSample[];
};

export type WordTestResultItem = {
  wordId: number;
  isCorrect: boolean;
};

export type WordleGameResponse = {
  engWordName: string;
};

export type WordChainResponse = {
  story: string;
};

export type StoryJobStatusResponse = {
  jobId: string;
  status: string;
  story?: string | null;
  errorMessage?: string | null;
  statusCode?: number | null;
};

export type StoredWordChainStory = WordChainResponse & {
  id: string;
  createdAt: string;
};

export type PracticeMode = 'daily' | 'learning' | 'learned';

export type PracticeChoice = {
  id: string;
  text: string;
};

export type PracticeQuestion = {
  wordId: number;
  questionType: string;
  instruction: string;
  prompt: string;
  correctChoiceId: string;
  choices: PracticeChoice[];
};

export type PracticeSessionResponse = {
  mode: PracticeMode;
  title: string;
  description: string;
  questions: PracticeQuestion[];
};

export type LibraryWordItem = {
  wordId: number;
  engWordName: string;
  turWordName: string;
  currentStep: number;
  hasProgress: boolean;
  isLearned: boolean;
};

export type LibraryWordsResponse = {
  level: string;
  totalWordsInLevel: number;
  unlockedLimit: number;
  hasLockedWords: boolean;
  words: LibraryWordItem[];
};

export type ReadingSentence = {
  id: number;
  en: string;
  tr: string;
  level: string;
};

export type ReadingSessionResponse = {
  currentLevel: string;
  readingSkipCount: number;
  totalCount: number;
  deckSize: number;
  dailyLimit: number;
  dailyUsedCount: number;
  dailyRemainingCount: number;
  isDailyLimitReached: boolean;
  sentences: ReadingSentence[];
};

export type ReadingProgressResponse = {
  currentLevel: string;
  readingSkipCount: number;
  dailyLimit: number;
  dailyUsedCount: number;
  dailyRemainingCount: number;
  isDailyLimitReached: boolean;
};

export type ReadingAdjustDirection = 'easier' | 'harder';

export type ReadingAdjustResponse = {
  previousLevel: string;
  currentLevel: string;
  levelChanged: boolean;
  readingSkipCount: number;
  delta: number;
  dailyLimit: number;
  dailyUsedCount: number;
  dailyRemainingCount: number;
  isDailyLimitReached: boolean;
  message: string;
  sentences: ReadingSentence[];
};

export type ReadingLibrarySection = {
  key: string;
  title: string;
  subtitle: string;
  sentences: ReadingSentence[];
};

export type ReadingLibrarySamplesResponse = {
  totalCount: number;
  sampleSize: number;
  sections: ReadingLibrarySection[];
};
