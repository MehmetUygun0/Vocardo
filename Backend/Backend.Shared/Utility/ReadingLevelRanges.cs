using Backend.Models;

namespace Backend.Utility
{
    public readonly record struct ReadingLevelRange(LevelStep Level, int MinId, int MaxId)
    {
        public int StartSkipCount => MinId - 1;
        public int MaxInclusiveSkipCount => MaxId - 1;
        public int Count => MaxId - MinId + 1;
    }

    public static class ReadingLevelRanges
    {
        public const int TotalSentenceCount = 473_035;
        public const int DefaultDeckSize = 15;
        private const double EasierAdvanceRatio = 0.05d;
        private const double HarderRewindRatio = 0.01d;

        private static readonly ReadingLevelRange[] Ranges =
        [
            new ReadingLevelRange(LevelStep.A1, 1, 100_000),
            new ReadingLevelRange(LevelStep.A2, 100_001, 200_000),
            new ReadingLevelRange(LevelStep.B1, 200_001, 300_000),
            new ReadingLevelRange(LevelStep.B2, 300_001, 400_000),
            new ReadingLevelRange(LevelStep.C1, 400_001, TotalSentenceCount)
        ];

        public static LevelStep ParseLevel(string? level)
        {
            return Enum.TryParse<LevelStep>(level, ignoreCase: true, out var parsed)
                ? parsed
                : LevelStep.A1;
        }

        public static ReadingLevelRange GetRange(LevelStep level)
        {
            foreach (var range in Ranges)
            {
                if (range.Level == level)
                {
                    return range;
                }
            }

            return Ranges[0];
        }

        public static LevelStep GetLevelForId(int id)
        {
            int normalizedId = Math.Clamp(id, 1, TotalSentenceCount);
            foreach (var range in Ranges)
            {
                if (normalizedId >= range.MinId && normalizedId <= range.MaxId)
                {
                    return range.Level;
                }
            }

            return LevelStep.C1;
        }

        public static LevelStep GetLevelForSkipCount(int skipCount)
        {
            return GetLevelForId(skipCount + 1);
        }

        public static int EnsureSkipCountInRange(LevelStep level, int currentSkipCount)
        {
            var range = GetRange(level);
            if (currentSkipCount < range.StartSkipCount || currentSkipCount > range.MaxInclusiveSkipCount)
            {
                return range.StartSkipCount;
            }

            return currentSkipCount;
        }

        public static int AdvanceSkipCount(int currentSkipCount, int lastReadId)
        {
            int nextSkipCount = Math.Max(currentSkipCount, lastReadId);
            if (nextSkipCount >= TotalSentenceCount)
            {
                return GetRange(LevelStep.C1).StartSkipCount;
            }

            return Math.Max(0, nextSkipCount);
        }

        public static (int NewSkipCount, int Delta, LevelStep NewLevel) CalculateAdjustedSkipCount(
            int currentSkipCount,
            int currentCardId,
            bool isEasier,
            int remainingCount,
            int maxDatabaseId = TotalSentenceCount)
        {
            int effectiveMaxId = Math.Max(1, maxDatabaseId);
            int basePosition = Math.Clamp(Math.Max(currentSkipCount, currentCardId), 0, effectiveMaxId);
            var activeRange = GetRange(GetLevelForId(Math.Clamp(currentCardId > 0 ? currentCardId : basePosition + 1, 1, effectiveMaxId)));

            int stepAmount = isEasier
                ? (int)Math.Round(activeRange.Count * EasierAdvanceRatio, MidpointRounding.AwayFromZero)
                : -(int)Math.Round(activeRange.Count * HarderRewindRatio, MidpointRounding.AwayFromZero);

            int reservedTail = remainingCount > 0 ? remainingCount : DefaultDeckSize;
            int maxAllowedSkipCount = Math.Max(0, effectiveMaxId - reservedTail);
            int newSkipCount = Math.Clamp(basePosition + stepAmount, 0, maxAllowedSkipCount);
            LevelStep newLevel = GetLevelForSkipCount(newSkipCount);

            return (newSkipCount, newSkipCount - basePosition, newLevel);
        }
    }
}
