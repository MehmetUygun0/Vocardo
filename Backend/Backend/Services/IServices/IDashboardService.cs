using Backend.Models.DTOs;

namespace Backend.Services.IServices
{
    public interface IDashboardService
    {
        Task<ServiceResult<DashboardSummaryDto>> GetSummary(int userId, CancellationToken cancellationToken = default);
    }
}
