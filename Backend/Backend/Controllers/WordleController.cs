using Backend.Services.IServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;

namespace Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class WordleController : BaseController
    {
        private readonly IWordleService _wordleService;

        public WordleController(IWordleService wordleService)
        {
            _wordleService = wordleService;
        }

        [Authorize]
        [HttpGet("new-game")]
        public Task<IActionResult> NewGame([FromQuery, Range(3, 12)] int length, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _wordleService.NewGame(userId, length, cancellationToken));
        }
    }
}
