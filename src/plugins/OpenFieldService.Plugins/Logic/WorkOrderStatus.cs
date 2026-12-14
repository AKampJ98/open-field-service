using System;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>BL06: the work order's System Status follows its bookings.</summary>
    public sealed class WorkOrderStatus
    {
        private readonly IOrganizationService _service;

        public WorkOrderStatus(IOrganizationService service, bool tagged = false) { _service = service; _tagged = tagged; }

        private readonly bool _tagged;

        /// <summary>
        /// BL06.2: ignore canceled bookings, then the first match wins: any In Progress → In Progress;
        /// a completing booking and a Scheduled one → In Progress; any completing → Completed;
        /// any Scheduled → Scheduled; otherwise Unscheduled. Reproduces Microsoft's table.
        /// </summary>
        public static int Calculate(System.Collections.Generic.IList<BookingStatusInfo> statuses)
        {
            var live = statuses.Where(s => !s.IsCanceled).ToList();
            if (live.Any(s => s.IsInProgress)) return Choices.SystemStatus.InProgress;
            if (live.Any(s => s.IsCompleting) && live.Any(s => s.IsScheduled)) return Choices.SystemStatus.InProgress;
            if (live.Any(s => s.IsCompleting)) return Choices.SystemStatus.Completed;
            if (live.Any(s => s.IsScheduled)) return Choices.SystemStatus.Scheduled;
            return Choices.SystemStatus.Unscheduled;
        }

        /// <summary>
        /// BL06.1–BL06.3, BL06.5: recalculate from all the work order's bookings, so the final
        /// state is right however many bookings change. Canceled (BL07.3) and Posted (BL14.5)
        /// work orders are left alone.
        /// </summary>
        public void Recalculate(Guid workOrderId, BookingStatuses statuses)
        {
            var workOrder = _service.Retrieve("ofs_workorder", workOrderId, new ColumnSet("ofs_systemstatus"));
            var current = workOrder.GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value;
            if (current == Choices.SystemStatus.Canceled || current == Choices.SystemStatus.Posted) return;

            var query = new QueryExpression("ofs_bookableresourcebooking") { ColumnSet = new ColumnSet("ofs_bookingstatus", "ofs_actualendtime") };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            var bookings = _service.RetrieveMultiple(query).Entities;
            var infos = bookings.Select(b => statuses.Get(b.GetAttributeValue<EntityReference>("ofs_bookingstatus"))).ToList();

            var next = Calculate(infos);
            if (current == next) return;

            var update = new Entity("ofs_workorder", workOrderId) { ["ofs_systemstatus"] = new OptionSetValue(next) };
            if (next == Choices.SystemStatus.Completed)
            {
                // BL06.3: the latest Actual End Time among the completing bookings, otherwise now.
                var latest = bookings
                    .Where(b => statuses.Get(b.GetAttributeValue<EntityReference>("ofs_bookingstatus")).IsCompleting)
                    .Select(b => b.GetAttributeValue<DateTime?>("ofs_actualendtime"))
                    .Where(d => d.HasValue).DefaultIfEmpty(null).Max();
                update["ofs_completedon"] = latest ?? DateTime.UtcNow;
            }
            _service.UpdateDerived(update, _tagged);
        }
    }
}
