import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getWordleNewGame } from '@/src/api/auth';
import { BackButton } from '@/src/components/BackButton';
import { AppTheme, getAppTheme } from '@/src/theme';
import { createShadowStyle } from '@/src/utils/platformStyles';

type WordleGameScreenProps = {
  accessToken: string;
  isDarkMode?: boolean;
  onBack: () => void;
};

type LetterState = 'correct' | 'present' | 'absent';

type EvaluatedLetter = {
  letter: string;
  state: LetterState;
};

type BoardCell = {
  letter: string;
  state?: LetterState;
};

const MAX_ATTEMPTS = 6;
const WORD_LENGTH_OPTIONS = Array.from({ length: 10 }, (_, index) => index + 3);
const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
] as const;

const statePriority: Record<LetterState, number> = {
  absent: 1,
  present: 2,
  correct: 3,
};

function toAsciiUpper(value: string): string {
  return value
    .trim()
    .replaceAll('\u0130', 'I')
    .replaceAll('\u0131', 'I')
    .replaceAll('\u0307', '')
    .replaceAll('i', 'I')
    .toUpperCase();
}

function evaluateGuess(guess: string, answer: string): EvaluatedLetter[] {
  const guessChars = Array.from(toAsciiUpper(guess));
  const answerChars = Array.from(toAsciiUpper(answer));
  const length = answerChars.length;

  const states: LetterState[] = new Array<LetterState>(length).fill('absent');
  const remainingCounts: Record<string, number> = {};

  // 1. Geçiş: Doğru konumdaki (yeşil / correct) harfleri işaretle, kalan harfleri say
  for (let i = 0; i < length; i += 1) {
    const answerLetter = answerChars[i];
    const guessLetter = guessChars[i];

    if (guessLetter === answerLetter) {
      states[i] = 'correct';
    } else {
      remainingCounts[answerLetter] = (remainingCounts[answerLetter] ?? 0) + 1;
    }
  }

  // 2. Geçiş: Kelimede var olan ancak yanlış konumdaki (sarı / present) harfleri işaretle
  for (let i = 0; i < length; i += 1) {
    if (states[i] === 'correct') {
      continue;
    }

    const guessLetter = guessChars[i];
    const availableCount = remainingCounts[guessLetter] ?? 0;

    if (availableCount > 0) {
      states[i] = 'present';
      remainingCounts[guessLetter] = availableCount - 1;
    }
  }

  return guessChars.slice(0, length).map((letter, index) => ({
    letter,
    state: states[index],
  }));
}

function normalizeWordleAnswer(value: string, expectedLength?: number): string {
  const normalizedValue = toAsciiUpper(value);

  if (!/^[A-Z]+$/.test(normalizedValue)) {
    throw new Error('Wordle kelimesi yalnızca A-Z harflerinden oluşmalı.');
  }

  if (expectedLength && normalizedValue.length !== expectedLength) {
    throw new Error(`Beklenen kelime uzunluğu (${expectedLength}) ile gelen kelime eşleşmedi.`);
  }

  return normalizedValue;
}

function getCellVisuals(
  state: LetterState | undefined,
  hasLetter: boolean,
  isActiveCursor: boolean,
  theme: AppTheme
) {
  if (state === 'correct') {
    return {
      backgroundColor: '#22c55e',
      borderColor: '#16a34a',
      textColor: '#ffffff',
    };
  }

  if (state === 'present') {
    return {
      backgroundColor: '#eab308',
      borderColor: '#ca8a04',
      textColor: '#ffffff',
    };
  }

  if (state === 'absent') {
    return {
      backgroundColor: '#64748b',
      borderColor: '#475569',
      textColor: '#ffffff',
    };
  }

  if (hasLetter) {
    return {
      backgroundColor: theme.surfaceAlt,
      borderColor: theme.accent,
      textColor: theme.text,
    };
  }

  return {
    backgroundColor: theme.surface,
    borderColor: isActiveCursor ? theme.accent : theme.border,
    textColor: theme.text,
  };
}

function resolveKeyboardEventKey(event: KeyboardEvent): string | null {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  if (event.key === 'Enter') {
    return 'ENTER';
  }
  if (event.key === 'Backspace') {
    return 'BACK';
  }
  if (event.code === 'KeyI') {
    return 'I';
  }
  const normalizedKey = toAsciiUpper(event.key);
  return /^[A-Z]$/.test(normalizedKey) ? normalizedKey : null;
}

function getKeyboardKeyBackgroundStyle(
  key: string,
  isRowReadyToSubmit: boolean,
  letterState: LetterState | undefined
) {
  if (key === 'ENTER' && isRowReadyToSubmit) {
    return styles.keyEnterReady;
  }
  if (letterState === 'correct') {
    return styles.keyCorrect;
  }
  if (letterState === 'present') {
    return styles.keyPresent;
  }
  if (letterState === 'absent') {
    return styles.keyAbsent;
  }
  return styles.keyDefault;
}

type WordleKeyboardProps = {
  keyboardLetterStates: Map<string, LetterState>;
  isRowReadyToSubmit: boolean;
  onKeyPress: (key: string) => void;
};

function WordleKeyboard({
  keyboardLetterStates,
  isRowReadyToSubmit,
  onKeyPress,
}: Readonly<WordleKeyboardProps>) {
  return (
    <View style={styles.keyboardWrap}>
      {KEYBOARD_ROWS.map((row, rowIndex) => (
        <View key={`keyboard-row-${rowIndex}`} style={styles.keyboardRow}>
          {row.map((key) => {
            const isActionKey = key === 'ENTER' || key === 'BACK';
            const letterState = isActionKey ? undefined : keyboardLetterStates.get(key);
            const keyBackgroundStyle = getKeyboardKeyBackgroundStyle(
              key,
              isRowReadyToSubmit,
              letterState
            );

            return (
              <Pressable
                key={`${key}-${letterState ?? 'default'}`}
                style={[
                  styles.keyButton,
                  isActionKey ? styles.keyWide : null,
                  keyBackgroundStyle,
                ]}
                onPress={() => onKeyPress(key)}>
                {key === 'BACK' ? (
                  <Ionicons name="backspace-outline" size={20} color="#ffffff" />
                ) : (
                  <Text style={styles.keyText}>{key}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

type BoardRow = {
  id: string;
  cells: BoardCell[];
};

function buildWordleRows(
  wordLength: number,
  evaluations: EvaluatedLetter[][],
  guessesCount: number,
  currentGuess: string
): BoardRow[] {
  if (!wordLength) {
    return [];
  }

  return Array.from({ length: MAX_ATTEMPTS }, (_, rowIndex) => {
    const id = `attempt-row-${rowIndex + 1}`;
    const evaluatedRow = evaluations[rowIndex];
    if (evaluatedRow?.length === wordLength) {
      return {
        id,
        cells: evaluatedRow.map((item) => ({ letter: item.letter, state: item.state })),
      };
    }

    if (rowIndex === guessesCount) {
      const activeLetters = Array.from(currentGuess);
      return {
        id,
        cells: Array.from({ length: wordLength }, (_, colIndex) => ({
          letter: activeLetters[colIndex] ?? '',
          state: undefined,
        })),
      };
    }

    return {
      id,
      cells: Array.from({ length: wordLength }, () => ({ letter: '', state: undefined })),
    };
  });
}

type WordleGameOverOverlayProps = {
  isDarkMode: boolean;
  isWon: boolean;
  answer: string;
  guessesCount: number;
  theme: AppTheme;
  onPlayAgain: () => void;
  onChangeLength: () => void;
  onBack: () => void;
};

function WordleGameOverOverlay({
  isDarkMode,
  isWon,
  answer,
  guessesCount,
  theme,
  onPlayAgain,
  onChangeLength,
  onBack,
}: Readonly<WordleGameOverOverlayProps>) {
  return (
    <View style={styles.overlayWrap}>
      <BlurView intensity={32} tint={isDarkMode ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <View
        style={[
          styles.overlayTint,
          { backgroundColor: isDarkMode ? 'rgba(2, 6, 23, 0.58)' : 'rgba(238, 244, 255, 0.22)' },
        ]}
      />
      <View style={[styles.gameOverWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.gameOverTitle, { color: theme.text }]}>
          {isWon ? 'Tebrikler, doğru bildin!' : 'Hakların bitti'}
        </Text>
        <Text style={[styles.gameOverAnswer, { color: theme.muted }]}>
          Kelime: <Text style={styles.gameOverAnswerStrong}>{answer}</Text>
        </Text>
        {isWon ? (
          <Text style={[styles.gameOverStats, { color: theme.accent }]}>
            {guessesCount} / {MAX_ATTEMPTS} denemede buldun
          </Text>
        ) : null}
        <View style={styles.gameOverButtonRow}>
          <Pressable style={styles.playAgainButton} onPress={onPlayAgain}>
            <Text style={styles.playAgainButtonText}>Tekrar oyna</Text>
          </Pressable>
          <Pressable
            style={[styles.backHomeButton, { backgroundColor: theme.surfaceSoft }]}
            onPress={onChangeLength}>
            <Text style={[styles.backHomeButtonText, { color: theme.text }]}>
              Harf sayısını değiştir
            </Text>
          </Pressable>
          <Pressable
            style={[styles.backHomeButton, { backgroundColor: theme.surfaceSoft }]}
            onPress={onBack}>
            <Text style={[styles.backHomeButtonText, { color: theme.muted }]}>
              Ana sayfaya dön
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

type WordleStatusViewProps = {
  loading: boolean;
  error: string;
  theme: AppTheme;
  onRetry: () => void;
  onChangeLength: () => void;
};

function WordleStatusView({
  loading,
  error,
  theme,
  onRetry,
  onChangeLength,
}: Readonly<WordleStatusViewProps>) {
  if (loading) {
    return (
      <View style={styles.centerState}>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Oyun hazırlanıyor...</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>Yeni kelime seçiliyor.</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerState}>
        <Text style={[styles.stateTitle, { color: theme.text }]}>Oyun başlatılamadı</Text>
        <Text style={[styles.stateSubtitle, { color: theme.muted }]}>{error}</Text>
        <Pressable style={styles.retryButton} onPress={onRetry}>
          <Text style={styles.retryButtonText}>Tekrar dene</Text>
        </Pressable>
        <Pressable
          style={[styles.changeLengthButton, { borderColor: theme.border }]}
          onPress={onChangeLength}>
          <Text style={[styles.changeLengthButtonText, { color: theme.muted }]}>
            Harf sayısını değiştir
          </Text>
        </Pressable>
      </View>
    );
  }

  return null;
}

export function WordleGameScreen({ accessToken, isDarkMode = false, onBack }: Readonly<WordleGameScreenProps>) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const theme = getAppTheme(isDarkMode);
  const [answer, setAnswer] = useState('');
  const [guesses, setGuesses] = useState<string[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluatedLetter[][]>([]);
  const [currentGuess, setCurrentGuess] = useState('');
  const [selectedWordLength, setSelectedWordLength] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const wordLength = answer.length;
  const isWon = useMemo(
    () => Boolean(answer) && guesses.some((guess) => toAsciiUpper(guess) === answer),
    [answer, guesses]
  );
  const isLost = Boolean(answer) && !isWon && guesses.length >= MAX_ATTEMPTS;
  const isGameOver = isWon || isLost;
  const isRowReadyToSubmit = wordLength > 0 && currentGuess.length === wordLength;

  const keyboardLetterStates = useMemo(() => {
    const nextState = new Map<string, LetterState>();

    evaluations.forEach((row) => {
      row.forEach(({ letter, state }) => {
        const currentState = nextState.get(letter);
        if (!currentState || statePriority[state] > statePriority[currentState]) {
          nextState.set(letter, state);
        }
      });
    });

    return nextState;
  }, [evaluations]);

  const boardLayout = useMemo(() => {
    if (!wordLength) {
      return {
        cellGap: 8,
        cellFontSize: 24,
        cellSize: 44,
      };
    }

    const horizontalPadding = 32;
    const cellGap = wordLength > 8 ? 4 : 7;
    const totalGap = Math.max(wordLength - 1, 0) * cellGap;
    const availableWidth = width - horizontalPadding - totalGap;
    const dynamicSize = Math.floor(availableWidth / wordLength);
    const cellSize = Math.max(22, Math.min(dynamicSize, 52));

    return {
      cellGap,
      cellFontSize: Math.max(12, Math.min(24, Math.floor(cellSize * 0.52))),
      cellSize,
    };
  }, [width, wordLength]);

  const loadNewGame = useCallback(
    async (nextWordLength: number) => {
      try {
        setSelectedWordLength(nextWordLength);
        setLoading(true);
        setError('');
        setFeedback('');
        setCurrentGuess('');
        setGuesses([]);
        setEvaluations([]);

        const response = await getWordleNewGame(accessToken, nextWordLength);
        setAnswer(normalizeWordleAnswer(response.engWordName, nextWordLength));
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Oyun başlatılamadı.');
        setAnswer('');
      } finally {
        setLoading(false);
      }
    },
    [accessToken]
  );

  const openLengthSelector = useCallback(() => {
    setAnswer('');
    setGuesses([]);
    setEvaluations([]);
    setCurrentGuess('');
    setFeedback('');
    setError('');
    setSelectedWordLength(null);
  }, []);

  const handleKeyPress = useCallback(
    (rawKey: string) => {
      if (loading || error || !answer || isGameOver) {
        return;
      }

      const key = toAsciiUpper(rawKey);
      setFeedback('');

      if (key === 'BACK' || key === 'BACKSPACE') {
        setCurrentGuess((value) => value.slice(0, -1));
        return;
      }

      if (key === 'ENTER') {
        if (currentGuess.length !== wordLength) {
          setFeedback(`Tahmini göndermek için ${wordLength} harf girmelisin.`);
          return;
        }

        const nextGuess = toAsciiUpper(currentGuess);
        if (guesses.includes(nextGuess)) {
          setFeedback('Bu tahmini zaten denedin.');
          return;
        }

        const nextEvaluation = evaluateGuess(nextGuess, answer);

        setGuesses((value) => [...value, nextGuess]);
        setEvaluations((value) => [...value, nextEvaluation]);
        setCurrentGuess('');
        return;
      }

      if (!/^[A-Z]$/.test(key)) {
        return;
      }

      if (currentGuess.length >= wordLength) {
        return;
      }

      setCurrentGuess((value) => `${value}${key}`);
    },
    [answer, currentGuess, error, guesses, isGameOver, loading, wordLength]
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || !answer || isGameOver || loading || Boolean(error)) {
      return;
    }

    const handleWindowKeyDown = (event: KeyboardEvent) => {
      const mappedKey = resolveKeyboardEventKey(event);
      if (mappedKey) {
        event.preventDefault();
        handleKeyPress(mappedKey);
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown);
    };
  }, [answer, error, handleKeyPress, isGameOver, loading]);

  const rows: BoardRow[] = useMemo(
    () => buildWordleRows(wordLength, evaluations, guesses.length, currentGuess),
    [currentGuess, evaluations, guesses.length, wordLength]
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8, minHeight: 56 + insets.top + 8 }]}>
        <View style={styles.headerSideLeft}>
          <BackButton onPress={onBack} isDarkMode={isDarkMode} />
        </View>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          Wordle
        </Text>
        <View style={styles.headerSideRight}>
          {answer && !loading ? (
            <Pressable
              style={[styles.lengthSwitchChip, { backgroundColor: theme.surface, borderColor: theme.border }]}
              onPress={openLengthSelector}>
              <Ionicons name="options-outline" size={16} color={theme.accent} />
              <Text style={[styles.lengthSwitchChipText, { color: theme.accent }]}>{wordLength} Harf</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <WordleStatusView
        loading={loading}
        error={error}
        theme={theme}
        onRetry={() => {
          if (selectedWordLength) {
            void loadNewGame(selectedWordLength);
          }
        }}
        onChangeLength={openLengthSelector}
      />

      {!loading && !error && !answer ? (
        <View style={styles.lengthSelectorWrap}>
          <View style={[styles.lengthSelectorCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.lengthSelectorIcon, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="grid-outline" size={30} color={theme.accent} />
            </View>
            <Text style={[styles.stateTitle, { color: theme.text }]}>Kaç harfli oynayalım?</Text>
            <Text style={[styles.stateSubtitle, { color: theme.muted }]}>3 ile 12 arasında bir uzunluk seç.</Text>
            <View style={styles.lengthOptions}>
              {WORD_LENGTH_OPTIONS.map((length) => (
                <Pressable
                  key={length}
                  style={[styles.lengthButton, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
                  onPress={() => void loadNewGame(length)}>
                  <Text style={[styles.lengthButtonText, { color: theme.text }]}>{length}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {!loading && !error && answer ? (
        <>
          <View style={[styles.infoWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.infoTopRow}>
              <View>
                <Text style={[styles.infoTitle, { color: theme.text }]}>{wordLength} harfli kelimeyi bul</Text>
                <Text style={[styles.infoSubtitle, { color: theme.muted }]}>
                  Hak: {guesses.length} / {MAX_ATTEMPTS}
                </Text>
              </View>
              <Pressable
                style={[styles.newWordButton, { backgroundColor: theme.accentSoft }]}
                onPress={() => selectedWordLength && void loadNewGame(selectedWordLength)}>
                <Ionicons name="refresh" size={18} color={theme.accent} />
                <Text style={[styles.newWordButtonText, { color: theme.accent }]}>Yeni kelime</Text>
              </Pressable>
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#22c55e' }]} />
                <Text style={[styles.legendText, { color: theme.muted }]}>Doğru yer</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#eab308' }]} />
                <Text style={[styles.legendText, { color: theme.muted }]}>Yanlış yer</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#64748b' }]} />
                <Text style={[styles.legendText, { color: theme.muted }]}>Harf yok</Text>
              </View>
            </View>
          </View>

          <ScrollView
            style={styles.boardScroll}
            contentContainerStyle={styles.boardWrap}
            showsVerticalScrollIndicator={false}>
            {rows.map((row, rowIndex) => (
              <View key={row.id} style={[styles.boardRow, { gap: boardLayout.cellGap }]}>
                {row.cells.map((cell, cellIndex) => {
                  const hasLetter = cell.letter.length > 0;
                  const isActiveCursor =
                    !isGameOver &&
                    rowIndex === guesses.length &&
                    cellIndex === currentGuess.length;
                  const visuals = getCellVisuals(cell.state, hasLetter, isActiveCursor, theme);

                  return (
                    <View
                      key={`cell-${rowIndex}-${cellIndex}-${cell.state ?? 'input'}`}
                      style={[
                        styles.cell,
                        {
                          width: boardLayout.cellSize,
                          height: boardLayout.cellSize + 8,
                          backgroundColor: visuals.backgroundColor,
                          borderColor: visuals.borderColor,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.cellText,
                          {
                            fontSize: boardLayout.cellFontSize,
                            color: visuals.textColor,
                          },
                        ]}>
                        {cell.letter}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </ScrollView>

          <View style={[styles.footerArea, { paddingBottom: Math.max(insets.bottom + 18, 32) }]}>
            {feedback ? <Text style={styles.feedbackText}>{feedback}</Text> : null}
            {!feedback && isRowReadyToSubmit && !isGameOver ? (
              <Text style={[styles.readyHintText, { color: theme.accent }]}>
                Kontrol etmek için ENTER tuşuna bas
              </Text>
            ) : null}

            <WordleKeyboard
              keyboardLetterStates={keyboardLetterStates}
              isRowReadyToSubmit={isRowReadyToSubmit}
              onKeyPress={handleKeyPress}
            />
          </View>

          {isGameOver ? (
            <WordleGameOverOverlay
              isDarkMode={isDarkMode}
              isWon={isWon}
              answer={answer}
              guessesCount={guesses.length}
              theme={theme}
              onPlayAgain={() => {
                if (selectedWordLength) {
                  void loadNewGame(selectedWordLength);
                }
              }}
              onChangeLength={openLengthSelector}
              onBack={onBack}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f0f0c9',
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSideLeft: {
    minWidth: 84,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerSideRight: {
    minWidth: 84,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  lengthSwitchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  lengthSwitchChipText: {
    fontSize: 13,
    fontWeight: '800',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  stateTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#1f2937',
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 16,
    lineHeight: 24,
    color: '#64748b',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 8,
    backgroundColor: '#2563eb',
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  changeLengthButton: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  changeLengthButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
  lengthSelectorWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingBottom: 48,
  },
  lengthSelectorCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 28,
    borderRadius: 16,
    borderWidth: 1,
  },
  lengthSelectorIcon: {
    width: 58,
    height: 58,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  lengthOptions: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
  },
  lengthButton: {
    width: 58,
    height: 52,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lengthButtonText: {
    fontSize: 18,
    fontWeight: '900',
  },
  infoWrap: {
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e6edf6',
  },
  infoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  infoTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1f2937',
  },
  infoSubtitle: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
  },
  newWordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  newWordButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '700',
  },
  boardScroll: {
    flex: 1,
  },
  boardWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 8,
  },
  boardRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  cell: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  cellText: {
    fontSize: 24,
    fontWeight: '900',
  },
  footerArea: {
    paddingHorizontal: 12,
    marginTop: 6,
    gap: 10,
  },
  overlayWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  overlayTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(238, 244, 255, 0.22)',
  },
  feedbackText: {
    textAlign: 'center',
    color: '#c2410c',
    fontSize: 14,
    fontWeight: '800',
  },
  readyHintText: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '800',
  },
  gameOverWrap: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e6edf6',
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 18,
    ...createShadowStyle({
      color: '#b5c5df',
      offset: { width: 0, height: 8 },
      opacity: 0.1,
      radius: 16,
      elevation: 3,
    }),
  },
  gameOverTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1f2937',
    textAlign: 'center',
  },
  gameOverAnswer: {
    fontSize: 15,
    fontWeight: '700',
    color: '#64748b',
  },
  gameOverAnswerStrong: {
    fontWeight: '900',
    color: '#22c55e',
  },
  gameOverStats: {
    fontSize: 13,
    fontWeight: '800',
  },
  gameOverButtonRow: {
    width: '100%',
    marginTop: 6,
    gap: 10,
  },
  backHomeButton: {
    width: '100%',
    backgroundColor: '#eef2f7',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  backHomeButtonText: {
    color: '#475569',
    fontSize: 15,
    fontWeight: '800',
  },
  playAgainButton: {
    backgroundColor: '#2563eb',
    width: '100%',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  playAgainButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  keyboardWrap: {
    gap: 8,
  },
  keyboardRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  keyButton: {
    minWidth: 28,
    height: 48,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  keyWide: {
    flex: 1.6,
  },
  keyDefault: {
    backgroundColor: '#94a3b8',
  },
  keyEnterReady: {
    backgroundColor: '#2563eb',
  },
  keyCorrect: {
    backgroundColor: '#22c55e',
  },
  keyPresent: {
    backgroundColor: '#eab308',
  },
  keyAbsent: {
    backgroundColor: '#475569',
  },
  keyText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
});
