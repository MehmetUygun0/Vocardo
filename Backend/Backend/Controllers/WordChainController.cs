using Backend.Services.IServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Backend.Utility;

namespace Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class WordChainController : BaseController
    {
        private readonly IWordChainService _wordChainService;

        public WordChainController(IWordChainService wordChainService)
        {
            _wordChainService = wordChainService;
        }

        [Authorize]
        [HttpGet("get-word-chain")]
        [EnableRateLimiting(RateLimitPolicies.AiGeneration)]
        public Task<IActionResult> GetWordChain(CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _wordChainService.GetWordChain(userId, cancellationToken));
        }

        [Authorize]
        [HttpGet("jobs/{jobId:guid}")]
        public Task<IActionResult> GetStoryJob(Guid jobId, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _wordChainService.GetStoryJob(userId, jobId, cancellationToken));
        }
    }
}
