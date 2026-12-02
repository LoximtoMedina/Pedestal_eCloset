using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;

namespace Pedestal.Api.Common;

/// <summary>
/// Traduce el ServiceResult de un servicio al IActionResult del controlador:
/// errores como ProblemDetails (400/401/403/404/409) y éxito con su código.
/// </summary>
public static class ControllerResultExtensions
{
    public static IActionResult ToActionResult<T>(
        this ControllerBase controller,
        ServiceResult<T> result,
        int successStatus = StatusCodes.Status200OK)
    {
        if (!result.IsSuccess)
        {
            return controller.Problem(
                statusCode: result.StatusCode,
                title: result.ErrorTitle,
                detail: result.ErrorDetail);
        }

        return controller.StatusCode(successStatus, result.Data);
    }
}
