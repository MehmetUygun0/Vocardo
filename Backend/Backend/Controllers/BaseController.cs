using Backend.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace Backend.Controllers
{
    public abstract class BaseController : ControllerBase
    {
        protected int? GetUserId()
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            return int.TryParse(userIdClaim, out int userId)
                ? userId
                : null;
        }

        protected async Task<IActionResult> ExecuteAuthorizedAsync<T>(
            Func<int, Task<ServiceResult<T>>> action)
        {
            int? userId = GetUserId();
            if (userId is null)
            {
                return Unauthorized();
            }

            return ToActionResult(await action(userId.Value));
        }

        protected IActionResult ToActionResult(ServiceResult result)
        {
            if (result.Status == ServiceResultStatus.Ok)
            {
                return Ok();
            }

            return ToErrorActionResult(result);
        }

        protected IActionResult ToActionResult<T>(ServiceResult<T> result)
        {
            return result.Status switch
            {
                ServiceResultStatus.Ok => Ok(result.Data),
                ServiceResultStatus.Accepted => Accepted(string.Empty, result.Data),
                _ => ToErrorActionResult(result)
            };
        }

        private IActionResult ToErrorActionResult(ServiceResult result)
        {
            object? body = result.ErrorPayload
                ?? (result.ErrorMessage is not null ? new { message = result.ErrorMessage } : null);

            return result.Status switch
            {
                ServiceResultStatus.ValidationError => BadRequest(body),
                ServiceResultStatus.Unauthorized => body is null ? Unauthorized() : Unauthorized(body),
                ServiceResultStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, body),
                ServiceResultStatus.NotFound => NotFound(body),
                ServiceResultStatus.Conflict => Conflict(body),
                ServiceResultStatus.ServiceUnavailable => StatusCode(StatusCodes.Status503ServiceUnavailable, body),
                _ => StatusCode(StatusCodes.Status500InternalServerError, body)
            };
        }
    }
}
