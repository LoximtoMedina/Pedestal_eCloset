using System;

namespace Pedestal.Api.Data.Entities;

public partial class StoreSupplier
{
    public int StoreId { get; set; }

    public int SupplierId { get; set; }

    public DateOnly AssignedDate { get; set; }

    public int? AssignedByEmployeeId { get; set; }

    public DateTime RegistrationDate { get; set; }

    public bool Active { get; set; }

    public virtual Employee? AssignedByEmployee { get; set; }

    public virtual Store Store { get; set; } = null!;

    public virtual Supplier Supplier { get; set; } = null!;
}
