using System;

namespace Pedestal.Api.Data.Entities;

public partial class StockTransferRequest
{
    public int Id { get; set; }

    public string RequestNumber { get; set; } = null!;

    public int ClotheVariantId { get; set; }

    public int Quantity { get; set; }

    public int FromStoreId { get; set; }

    public int ToStoreId { get; set; }

    public int? RequestedByEmployeeId { get; set; }

    public int? RespondedByEmployeeId { get; set; }

    public string Status { get; set; } = null!;

    public string? RequestNote { get; set; }

    public string? ResponseNote { get; set; }

    public DateTime RequestedAt { get; set; }

    public DateTime? RespondedAt { get; set; }

    public DateTime RegistrationDate { get; set; }

    public DateTime? UpdatedAt { get; set; }

    public bool Active { get; set; }

    public virtual ClotheVariant ClotheVariant { get; set; } = null!;

    public virtual Store FromStore { get; set; } = null!;

    public virtual Store ToStore { get; set; } = null!;
}
