using System;

namespace Pedestal.Api.Data.Entities;

public partial class Attendance
{
    public int Id { get; set; }

    public int EmployeeId { get; set; }

    public int StoreId { get; set; }

    public DateOnly WorkDate { get; set; }

    public DateTime? CheckIn { get; set; }

    public DateTime? CheckOut { get; set; }

    public DateTime RegistrationDate { get; set; }

    public DateTime? UpdatedAt { get; set; }

    public bool Active { get; set; }

    public virtual Employee Employee { get; set; } = null!;

    public virtual Store Store { get; set; } = null!;
}
