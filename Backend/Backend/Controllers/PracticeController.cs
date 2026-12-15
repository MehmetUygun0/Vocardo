using Backend.Services.IServices;
using Backend.Models.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class PracticeController : BaseController
    {
        private readonly IPracticeService _practiceService;

        public PracticeController(IPracticeService practiceService)
        {
            _practiceService = practiceService;
        }

        [Authorize]
        [HttpGet("session")]
        public Task<IActionResult> GetSession([FromQuery] string mode, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _practiceService.GetSession(userId, mode, cancellationToken));
        }

        [Authorize]
        [HttpPost("activity")]
        public Task<IActionResult> SaveActivity([FromBody] PracticeActivityDto dto, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _practiceService.SaveActivity(userId, dto, cancellationToken));
        }

        [Authorize]
        [HttpGet("reading/session")]
        public Task<IActionResult> GetReadingSession(CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _practiceService.GetReadingSession(userId, cancellationToken));
        }

        [Authorize]
        [HttpGet("reading/library-samples")]
        public async Task<IActionResult> GetReadingLibrarySamples(CancellationToken cancellationToken)
        {
            return ToActionResult(await _practiceService.GetReadingLibrarySamples(cancellationToken));
        }

        [Authorize]
        [HttpPost("reading/progress")]
        public Task<IActionResult> SaveReadingProgress([FromBody] ReadingProgressRequestDto dto, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _practiceService.SaveReadingProgress(userId, dto, cancellationToken));
        }

        [Authorize]
        [HttpPost("reading/adjust")]
        public Task<IActionResult> AdjustReadingLevel([FromBody] ReadingAdjustRequestDto dto, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _practiceService.AdjustReadingLevel(userId, dto, cancellationToken));
        }
    }
}
