using Backend.Data;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public class WordChainRepository : BaseRepository, IWordChainRepository
    {
        public WordChainRepository(AppDbContext context) : base(context)
        {
        }

        public async Task<List<string>> GetCandidateWordsAsync(int userId, CancellationToken cancellationToken = default)
        {
            return await _context.UserWordProgresses
                .AsNoTracking()
                .Where(progress => progress.UserId == userId && progress.Word != null)
                .Select(progress => progress.Word!.EngWordName)
                .Distinct()
                .ToListAsync(cancellationToken);
        }

        public async Task<StoryJob> CreateStoryJobAsync(StoryJob job, CancellationToken cancellationToken = default)
        {
            await _context.StoryJobs.AddAsync(job, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);
            return job;
        }

        public async Task<StoryJob?> GetStoryJobAsync(
            Guid jobId,
            int userId,
            CancellationToken cancellationToken = default)
        {
            return await _context.StoryJobs
                .AsNoTracking()
                .FirstOrDefaultAsync(job => job.Id == jobId && job.UserId == userId, cancellationToken);
        }

        public async Task UpdateStoryJobAsync(
            Guid jobId,
            StoryJobStatus status,
            string? story,
            string? errorMessage,
            int? statusCode,
            CancellationToken cancellationToken = default)
        {
            StoryJob? job = await _context.StoryJobs.FirstOrDefaultAsync(j => j.Id == jobId, cancellationToken);
            if (job is null)
            {
                return;
            }

            job.Status = status;
            job.Story = story;
            job.ErrorMessage = errorMessage;
            job.StatusCode = statusCode;
            job.CompletedAtUtc = DateTime.UtcNow;

            await _context.SaveChangesAsync(cancellationToken);
        }
    }
}
