using System;

namespace Pedestal.Api.Data.Entities;

public partial class StoreClothe
{
    public int StoreId { get; set; }

    public int ClotheId { get; set; }

    public DateTime RegistrationDate { get; set; }

    public bool Active { get; set; }

    public virtual Clothe Clothe { get; set; } = null!;

    public virtual Store Store { get; set; } = null!;
}
