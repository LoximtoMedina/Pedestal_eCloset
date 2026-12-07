using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Hr.Dtos;

namespace Pedestal.Api.Features.Hr;

/// <summary>Empleados: listado por alcance, contratación, cambios y despido.</summary>
[ApiController]
[Route("api/hr/employees")]
[Authorize]
public sealed class EmployeesController : ControllerBase
{
    private readonly HrService _hrService;

    public EmployeesController(HrService hrService)
    {
        _hrService = hrService;
    }

    /// <summary>Listado paginado de empleados con su asignación vigente.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.HrRead)]
    [ProducesResponseType(typeof(PagedResult<EmployeeListItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll(
        [FromQuery] int? storeId, [FromQuery] PagedQuery query, CancellationToken ct)
    {
        var result = await _hrService.GetEmployeesAsync(storeId, query, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Detalle del empleado con su historial de asignaciones.</summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = PermissionCodes.HrRead)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _hrService.GetEmployeeAsync(id, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Contrata a una persona y crea su cuenta con contraseña temporal.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.HrCreate)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Hire([FromBody] HireEmployeeDto dto, CancellationToken ct)
    {
        var result = await _hrService.HireEmployeeAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Corrige los datos personales del empleado.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.HrUpdate)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(
        [FromRoute] int id, [FromBody] UpdateEmployeeDto dto, CancellationToken ct)
    {
        var result = await _hrService.UpdateEmployeeAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Cambia cargo, tienda o salario abriendo una nueva asignación.</summary>
    [HttpPost("{id:int}/change-position")]
    [Authorize(Policy = PermissionCodes.HrUpdate)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ChangePosition(
        [FromRoute] int id, [FromBody] ChangePositionDto dto, CancellationToken ct)
    {
        var result = await _hrService.ChangePositionAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ajusta el sueldo del empleado sin cambiar su cargo (aumento o reducción).</summary>
    [HttpPut("{id:int}/salary")]
    [Authorize(Policy = PermissionCodes.HrUpdate)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> AdjustSalary(
        [FromRoute] int id, [FromBody] AdjustSalaryDto dto, CancellationToken ct)
    {
        var result = await _hrService.AdjustSalaryAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Despide al empleado y bloquea su cuenta.</summary>
    [HttpPost("{id:int}/terminate")]
    [Authorize(Policy = PermissionCodes.HrDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Terminate(
        [FromRoute] int id, [FromBody] TerminateEmployeeDto dto, CancellationToken ct)
    {
        var result = await _hrService.TerminateEmployeeAsync(id, dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
