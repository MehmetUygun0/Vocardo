using Backend.Services.IServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class DashboardController : BaseController
    {
        private readonly IDashboardService _dashboardService;

        public DashboardController(IDashboardService dashboardService)
        {
            _dashboardService = dashboardService;
        }

        [Authorize]
        [HttpGet("summary")]
        public Task<IActionResult> GetSummary(CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _dashboardService.GetSummary(userId, cancellationToken));
        }
    }
}
