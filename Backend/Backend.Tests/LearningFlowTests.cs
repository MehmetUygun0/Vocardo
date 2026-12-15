using Backend.Contracts;
using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services;
using Backend.Worker.Consumers;
using MassTransit;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Backend.Tests;

public class LearningFlowTests
{
    [Fact]
    public async Task DailyWord_CombinesDueAndNewWords_WithoutDuplicates()
    {
        DateTime today = DateTime.UtcNow.Date;
        var settings = new UserProgressSettings
        {
            UserId = 1,
            UserLevel = LevelStep.A1.ToString(),
            NumberOfNewWords = 5,
            LastDailyWord = today.AddDays(-1),
            DailyExtraNewWordSessionDate = today,
            DailyExtraNewWordSessionCount = 0,
            SkipCountsOfUsers = new List<SkipCountsOfUsers>
            {
                new() { UserLevel = LevelStep.A1.ToString(), SkipCount = 10 }
            }
        };

        var dueWords = new List<WordDto>
        {
            new() { WordId = 1, EngWordName = "apple", TurWordName = "elma" },
            new() { WordId = 2, EngWordName = "book", TurWordName = "kitap" }
        };

        var newWords = new List<WordDto>
        {
            new() { WordId = 2, EngWordName = "book", TurWordName = "kitap" },
            new() { WordId = 3, EngWordName = "water", TurWordName = "su" }
        };

        var wordRepoMock = new Mock<IWordRepository>();
        wordRepoMock.Setup(r => r.GetDueDailyWordsAsync(1, today, It.IsAny<CancellationToken>())).ReturnsAsync(dueWords);
        wordRepoMock.Setup(r => r.GetNewDailyWordAsync(10, 5, LevelStep.A1, It.IsAny<CancellationToken>())).ReturnsAsync(newWords);

        var progressRepoMock = new Mock<IUserProgressRepository>();
        progressRepoMock.Setup(r => r.GetProgressSettingsAsync(1, false, It.IsAny<CancellationToken>())).ReturnsAsync(settings);

        var publishMock = new Mock<IPublishEndpoint>();
        var service = new WordService(wordRepoMock.Object, progressRepoMock.Object, publishMock.Object);

        var result = await service.DailyWord(userId: 1, forceNew: false);

        Assert.Equal(ServiceResultStatus.Ok, result.Status);
        Assert.NotNull(result.Data);
        Assert.Equal([1, 2, 3], result.Data.Select(w => w.WordId).ToArray());
    }

    [Fact]
    public async Task DailyWord_WhenFreeLevelLimitReached_ReturnsForbidden()
    {
        var settings = new UserProgressSettings
        {
            UserId = 1,
            UserLevel = LevelStep.A1.ToString(),
            NumberOfNewWords = 10,
            SkipCountsOfUsers = new List<SkipCountsOfUsers>
            {
                new() { UserLevel = LevelStep.A1.ToString(), SkipCount = 80 }
            }
        };

        var wordRepoMock = new Mock<IWordRepository>();
        var progressRepoMock = new Mock<IUserProgressRepository>();
        progressRepoMock.Setup(r => r.GetProgressSettingsAsync(1, false, It.IsAny<CancellationToken>())).ReturnsAsync(settings);

        var service = new WordService(
            wordRepoMock.Object,
            progressRepoMock.Object,
            new Mock<IPublishEndpoint>().Object);

        var result = await service.DailyWord(userId: 1);

        Assert.Equal(ServiceResultStatus.Forbidden, result.Status);
        Assert.NotNull(result.ErrorPayload);
    }

    [Fact]
    public async Task DailyWord_WhenForceNewAndExtraSessionLimitReached_ReturnsEmptyList()
    {
        DateTime today = DateTime.UtcNow.Date;
        var settings = new UserProgressSettings
        {
            UserId = 1,
            UserLevel = LevelStep.A1.ToString(),
            NumberOfNewWords = 10,
            DailyExtraNewWordSessionDate = today,
            DailyExtraNewWordSessionCount = 2,
            SkipCountsOfUsers = new List<SkipCountsOfUsers>
            {
                new() { UserLevel = LevelStep.A1.ToString(), SkipCount = 20 }
            }
        };

        var wordRepoMock = new Mock<IWordRepository>();
        var progressRepoMock = new Mock<IUserProgressRepository>();
        progressRepoMock.Setup(r => r.GetProgressSettingsAsync(1, false, It.IsAny<CancellationToken>())).ReturnsAsync(settings);

        var service = new WordService(
            wordRepoMock.Object,
            progressRepoMock.Object,
            new Mock<IPublishEndpoint>().Object);

        var result = await service.DailyWord(userId: 1, forceNew: true);

        Assert.Equal(ServiceResultStatus.Ok, result.Status);
        Assert.NotNull(result.Data);
        Assert.Empty(result.Data);
    }

    [Fact]
    public async Task DailyWordResult_WithDuplicateWordIds_ReturnsValidationError()
    {
        var service = new WordService(
            new Mock<IWordRepository>().Object,
            new Mock<IUserProgressRepository>().Object,
            new Mock<IPublishEndpoint>().Object);

        var result = await service.DailyWordResult(1, new List<WordTestResultDto>
        {
            new() { WordId = 5, IsCorrect = true },
            new() { WordId = 5, IsCorrect = false }
        });

        Assert.Equal(ServiceResultStatus.ValidationError, result.Status);
    }

    [Fact]
    public async Task DailyWordResult_WithValidResults_PublishesCommandAndReturnsAccepted()
    {
        var results = new List<WordTestResultDto>
        {
            new() { WordId = 10, IsCorrect = true },
            new() { WordId = 11, IsCorrect = false }
        };

        var wordRepoMock = new Mock<IWordRepository>();
        wordRepoMock.Setup(r => r.GetExistingWordIdsAsync(
                It.Is<List<int>>(ids => ids.SequenceEqual(new[] { 10, 11 })),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<int> { 10, 11 });

        var progressRepoMock = new Mock<IUserProgressRepository>();
        progressRepoMock.Setup(r => r.GetUserByIdAsync(1, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new User
            {
                Id = 1,
                UserName = "learner",
                Email = "learner@example.com",
                Password = [1, 2, 3]
            });

        var publishMock = new Mock<IPublishEndpoint>();
        publishMock.Setup(p => p.Publish(It.IsAny<SaveDailyWordResultCommand>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var service = new WordService(wordRepoMock.Object, progressRepoMock.Object, publishMock.Object);

        var result = await service.DailyWordResult(1, results);

        Assert.Equal(ServiceResultStatus.Accepted, result.Status);
        Assert.NotNull(result.Data);
        Assert.True(result.Data.Queued);
        Assert.NotEqual(Guid.Empty, result.Data.CorrelationId);
        publishMock.Verify(
            p => p.Publish(
                It.Is<SaveDailyWordResultCommand>(cmd =>
                    cmd.UserId == 1 &&
                    cmd.Results.Count == 2),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task SaveDailyWordResultConsumer_UpdatesNewAndExistingWordProgressAndStreak()
    {
        DateTime today = DateTime.UtcNow.Date;
        var user = new User
        {
            Id = 1,
            UserName = "learner",
            Email = "learner@example.com",
            Password = [1, 2, 3],
            CurrentStreakDays = 3
        };

        var settings = new UserProgressSettings
        {
            UserId = 1,
            UserLevel = LevelStep.A1.ToString(),
            LastDailyWord = today.AddDays(-1),
            TotalWordsLearned = 5,
            DailyExtraNewWordSessionDate = today,
            SkipCountsOfUsers = new List<SkipCountsOfUsers>
            {
                new() { UserLevel = LevelStep.A1.ToString(), SkipCount = 10 }
            }
        };

        var advancingWord = new UserWordProgress
        {
            UserId = 1,
            WordId = 103,
            CurrentStep = Step.Step5,
            IsLearned = false,
            ReviewCount = 5
        };

        var forgottenWord = new UserWordProgress
        {
            UserId = 1,
            WordId = 104,
            CurrentStep = Step.Step3,
            IsLearned = false,
            ReviewCount = 3,
            LastCorrectDate = today.AddDays(-7)
        };

        var command = new SaveDailyWordResultCommand(
            Guid.NewGuid(),
            UserId: 1,
            Results: new List<WordTestResultDto>
            {
                new() { WordId = 101, IsCorrect = true },   // brand new, known immediately -> Step6 / learned
                new() { WordId = 102, IsCorrect = false },  // brand new, missed -> Step.Start / next review +1d
                new() { WordId = 103, IsCorrect = true },   // existing Step5 -> Step6 / learned
                new() { WordId = 104, IsCorrect = false }   // existing Step3 -> reset to Step.Start / next review +2d
            });

        var wordRepoMock = new Mock<IWordRepository>();
        wordRepoMock.Setup(r => r.GetExistingWordIdsAsync(It.IsAny<List<int>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<int> { 101, 102, 103, 104 });

        List<UserWordProgress>? addedProgresses = null;
        UserDailyActivity? addedActivity = null;

        var progressRepoMock = new Mock<IUserProgressRepository>();
        progressRepoMock.Setup(r => r.GetUserByIdAsync(1, false, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        progressRepoMock.Setup(r => r.GetProgressSettingsAsync(1, false, It.IsAny<CancellationToken>())).ReturnsAsync(settings);
        progressRepoMock.Setup(r => r.GetUserWordProgressesByWordIdsAsync(1, It.IsAny<List<int>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<int, UserWordProgress>
            {
                [103] = advancingWord,
                [104] = forgottenWord
            });
        progressRepoMock.Setup(r => r.AddUserWordProgressesAsync(It.IsAny<List<UserWordProgress>>(), It.IsAny<CancellationToken>()))
            .Callback<List<UserWordProgress>, CancellationToken>((list, _) => addedProgresses = list)
            .Returns(Task.CompletedTask);
        progressRepoMock.Setup(r => r.UpdateSkipCountsOfUsersSettingsAsync(1, 2, LevelStep.A1.ToString(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        progressRepoMock.Setup(r => r.GetDailyActivityAsync(1, today, It.IsAny<CancellationToken>()))
            .ReturnsAsync((UserDailyActivity?)null);
        progressRepoMock.Setup(r => r.GetLatestActivityDateAsync(1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(today.AddDays(-1));
        progressRepoMock.Setup(r => r.AddDailyActivityAsync(It.IsAny<UserDailyActivity>(), It.IsAny<CancellationToken>()))
            .Callback<UserDailyActivity, CancellationToken>((activity, _) => addedActivity = activity)
            .Returns(Task.CompletedTask);
        progressRepoMock.Setup(r => r.SaveChangesAsync(It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);

        var contextMock = new Mock<ConsumeContext<SaveDailyWordResultCommand>>();
        contextMock.SetupGet(c => c.Message).Returns(command);
        contextMock.SetupGet(c => c.CancellationToken).Returns(CancellationToken.None);

        var consumer = new SaveDailyWordResultConsumer(
            wordRepoMock.Object,
            progressRepoMock.Object,
            NullLogger<SaveDailyWordResultConsumer>.Instance);

        await consumer.Consume(contextMock.Object);

        // New words assertions
        Assert.NotNull(addedProgresses);
        Assert.Equal(2, addedProgresses.Count);

        var newCorrect = Assert.Single(addedProgresses, p => p.WordId == 101);
        Assert.Equal(Step.Step6, newCorrect.CurrentStep);
        Assert.True(newCorrect.IsLearned);
        Assert.Null(newCorrect.NextReviewDate);

        var newWrong = Assert.Single(addedProgresses, p => p.WordId == 102);
        Assert.Equal(Step.Start, newWrong.CurrentStep);
        Assert.False(newWrong.IsLearned);
        Assert.Equal(today.AddDays(1), newWrong.NextReviewDate);

        // Existing words assertions
        Assert.Equal(Step.Step6, advancingWord.CurrentStep);
        Assert.True(advancingWord.IsLearned);
        Assert.Equal(6, advancingWord.ReviewCount);
        Assert.Null(advancingWord.NextReviewDate);

        Assert.Equal(Step.Start, forgottenWord.CurrentStep);
        Assert.False(forgottenWord.IsLearned);
        Assert.Null(forgottenWord.LastCorrectDate);
        Assert.Equal(today.AddDays(2), forgottenWord.NextReviewDate);

        // Totals, streak, and daily activity
        Assert.Equal(7, settings.TotalWordsLearned); // 5 + 2 newly learned (101 and 103)
        Assert.Equal(today, settings.LastDailyWord);
        Assert.Equal(4, user.CurrentStreakDays); // consecutive day increments streak
        Assert.NotNull(addedActivity);
        Assert.Equal(4, addedActivity.AttemptCount);
        Assert.Equal(2, addedActivity.CorrectRecallCount);

        progressRepoMock.Verify(r => r.UpdateSkipCountsOfUsersSettingsAsync(1, 2, LevelStep.A1.ToString(), It.IsAny<CancellationToken>()), Times.Once);
        progressRepoMock.Verify(r => r.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }
}
