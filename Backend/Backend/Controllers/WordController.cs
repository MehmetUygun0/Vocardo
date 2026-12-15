using Backend.Models.DTOs;
using Backend.Services.IServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class WordController : BaseController
    {
        private readonly IWordService _wordService;

        public WordController(IWordService wordService)
        {
            _wordService = wordService;
        }

        [Authorize]
        [HttpGet("daily-word")]
        public Task<IActionResult> DailyWord([FromQuery] bool forceNew = false, CancellationToken cancellationToken = default)
        {
            return ExecuteAuthorizedAsync(userId => _wordService.DailyWord(userId, forceNew, cancellationToken));
        }

        [Authorize]
        [HttpPost("daily-word-result")]
        [HttpPost("test-result")]
        public Task<IActionResult> DailyWordResult([FromBody] List<WordTestResultDto> dto, CancellationToken cancellationToken)
        {
            if (!ModelState.IsValid)
            {
                return Task.FromResult<IActionResult>(BadRequest(ModelState));
            }

            return ExecuteAuthorizedAsync(userId => _wordService.DailyWordResult(userId, dto, cancellationToken));
        }

        [Authorize]
        [HttpGet("library")]
        public Task<IActionResult> GetLibraryWords([FromQuery] string level, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _wordService.GetLibraryWords(userId, level, cancellationToken));
        }
    }
}
