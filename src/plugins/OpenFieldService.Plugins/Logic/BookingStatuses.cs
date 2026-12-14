using System;
using System.Collections.Generic;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>What a booking status means for the work order (D10).</summary>
    public sealed class BookingStatusInfo
    {
        public Guid Id;
        public int? Status;            // Proposed / Committed / Canceled
        public int? FieldServiceStatus; // Scheduled / In Progress / Completed / Canceled
        public bool CompletesWorkOrder;

        /// <summary>Canceled bookings are ignored by the status rules (BL04.5, BL06.2).</summary>
        public bool IsCanceled => FieldServiceStatus == Choices.FieldServiceStatus.Canceled || Status == Choices.BookingStatusStatus.Canceled;
        public bool IsInProgress => !IsCanceled && FieldServiceStatus == Choices.FieldServiceStatus.InProgress;
        public bool IsScheduled => !IsCanceled && FieldServiceStatus == Choices.FieldServiceStatus.Scheduled;
        /// <summary>Field Service Status Completed and Status Completes Work Order = Yes.</summary>
        public bool IsCompleting => !IsCanceled && FieldServiceStatus == Choices.FieldServiceStatus.Completed && CompletesWorkOrder;
        /// <summary>Completed or canceled in any way, including Follow-up required (BL07.4).</summary>
        public bool IsDone => IsCanceled || FieldServiceStatus == Choices.FieldServiceStatus.Completed;
    }

    /// <summary>All booking statuses, loaded once per plugin execution. The table is small.</summary>
    public sealed class BookingStatuses
    {
        private readonly Dictionary<Guid, BookingStatusInfo> _byId = new Dictionary<Guid, BookingStatusInfo>();

        public BookingStatuses(IOrganizationService service)
        {
            var query = new QueryExpression("ofs_bookingstatus")
            {
                ColumnSet = new ColumnSet("ofs_status", "ofs_fieldservicestatus", "ofs_statuscompletesworkorder"),
            };
            foreach (var e in service.RetrieveMultiple(query).Entities)
            {
                _byId[e.Id] = new BookingStatusInfo
                {
                    Id = e.Id,
                    Status = e.GetAttributeValue<OptionSetValue>("ofs_status")?.Value,
                    FieldServiceStatus = e.GetAttributeValue<OptionSetValue>("ofs_fieldservicestatus")?.Value,
                    CompletesWorkOrder = e.GetAttributeValue<bool?>("ofs_statuscompletesworkorder") ?? true,
                };
            }
        }

        /// <summary>A booking without a status counts as Scheduled, like the default committed status.</summary>
        public BookingStatusInfo Get(EntityReference status)
        {
            if (status != null && _byId.TryGetValue(status.Id, out var info)) return info;
            return new BookingStatusInfo { Status = Choices.BookingStatusStatus.Committed, FieldServiceStatus = Choices.FieldServiceStatus.Scheduled, CompletesWorkOrder = true };
        }
    }
}
