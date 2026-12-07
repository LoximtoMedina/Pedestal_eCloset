using System;
using System.Collections.Generic;

namespace Pedestal.Api.Data.Entities;

public partial class Nation
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? IsoCode { get; set; }

    public string? CurrencyCode { get; set; }

    public string? Description { get; set; }

    public DateTime RegistrationDate { get; set; }

    public DateTime? UpdatedAt { get; set; }

    public bool Active { get; set; }

    public virtual ICollection<WorkArea> WorkAreas { get; set; } = new List<WorkArea>();
}
