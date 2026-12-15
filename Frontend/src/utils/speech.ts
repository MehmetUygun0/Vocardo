import * as Speech from 'expo-speech';

const PREFERRED_VOICE_KEYWORDS = ['natural', 'neural', 'google', 'samantha', 'daniel', 'aria', 'jenny'];
const NORMAL_SPEECH_RATE = 0.95;
const SLOW_SPEECH_RATE = 0.5;

const voiceCache = new Map<string, string | null>();
let pendingVoicesRequest: Promise<Speech.Voice[]> | null = null;
let activeRequestId = 0;
let lastSpokenKey: string | null = null;
let lastSpokenWasSlow = false;

function normalizeLanguage(language: string): string {
  return language.trim().replace(/_/g, '-').toLowerCase();
}

function scoreLanguageMatch(voiceLang: string, target: string, targetBase: string): number {
  if (voiceLang === target) {
    return 100;
  }
  if (targetBase === 'en' && voiceLang === 'en-us') {
    return 80;
  }
  if (targetBase === 'en' && voiceLang === 'en-gb') {
    return 60;
  }
  return 40;
}

function scoreVoiceKeywords(label: string): number {
  let score = 0;
  for (const keyword of PREFERRED_VOICE_KEYWORDS) {
    if (label.includes(keyword)) {
      score += keyword === 'natural' || keyword === 'neural' ? 25 : 15;
    }
  }
  // Prefer local Android TTS voices over network-only ones when quality is equal
  // to avoid playback delay or offline failures.
  if (label.includes('-local')) {
    score += 5;
  } else if (label.includes('-network')) {
    score -= 5;
  }
  return score;
}

function scoreVoice(voice: Speech.Voice, targetLanguage: string): number {
  const voiceLang = normalizeLanguage(voice.language);
  const target = normalizeLanguage(targetLanguage);
  const targetBase = target.split('-')[0];

  if (!voiceLang || (voiceLang !== targetBase && !voiceLang.startsWith(`${targetBase}-`))) {
    return -1;
  }

  let score = scoreLanguageMatch(voiceLang, target, targetBase);
  if (voice.quality === Speech.VoiceQuality.Enhanced) {
    score += 50;
  }

  const label = `${voice.name} ${voice.identifier}`.toLowerCase();
  return score + scoreVoiceKeywords(label);
}

async function fetchAvailableVoices(): Promise<Speech.Voice[]> {
  if (!pendingVoicesRequest) {
    pendingVoicesRequest = Speech.getAvailableVoicesAsync()
      .catch(() => [] as Speech.Voice[])
      .finally(() => {
        pendingVoicesRequest = null;
      });
  }

  return pendingVoicesRequest;
}

async function resolveBestVoice(language: string): Promise<string | undefined> {
  const normalized = normalizeLanguage(language);
  if (voiceCache.has(normalized)) {
    return voiceCache.get(normalized) ?? undefined;
  }

  const voices = await fetchAvailableVoices();
  if (voices.length === 0) {
    return undefined;
  }

  let bestVoice: Speech.Voice | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const score = scoreVoice(voice, language);
    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  const identifier = bestVoice?.identifier ?? null;
  voiceCache.set(normalized, identifier);
  return identifier ?? undefined;
}

function startSpeaking(text: string, language: string, rate: number, voice?: string) {
  Speech.speak(text, {
    language,
    ...(voice ? { voice } : {}),
    rate,
    pitch: 1,
  });
}

export function speakText(text: string, language = 'en-US') {
  const value = text.trim();

  if (!value) {
    return;
  }

  const normalized = normalizeLanguage(language);
  const speechKey = `${normalized}:${value.toLowerCase()}`;
  const useSlowRate = lastSpokenKey === speechKey && !lastSpokenWasSlow;
  lastSpokenKey = speechKey;
  lastSpokenWasSlow = useSlowRate;
  const rate = useSlowRate ? SLOW_SPEECH_RATE : NORMAL_SPEECH_RATE;

  const requestId = ++activeRequestId;
  void Speech.stop();

  if (voiceCache.has(normalized)) {
    startSpeaking(value, language, rate, voiceCache.get(normalized) ?? undefined);
    return;
  }

  void resolveBestVoice(language).then((voice) => {
    if (requestId !== activeRequestId) {
      return;
    }
    startSpeaking(value, language, rate, voice);
  });
}

export function stopSpeech() {
  activeRequestId += 1;
  lastSpokenKey = null;
  lastSpokenWasSlow = false;
  void Speech.stop();
}
