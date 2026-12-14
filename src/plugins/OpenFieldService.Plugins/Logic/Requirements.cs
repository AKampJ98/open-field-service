using System;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>The work order's resource requirements (BL04).</summary>
    public sealed class Requirements
    {
        private readonly IOrganizationService _service;
        private readonly Lazy<SchedulingSettings> _settings;

        public Requirements(IOrganizationService service, Lazy<SchedulingSettings> settings, bool tagged = false)
        {
            _service = service;
            _settings = settings;
            _tagged = tagged;
        }

        private readonly bool _tagged;

        public Entity FindPrimary(Guid workOrderId, params string[] columns)
        {
            var query = new QueryExpression("ofs_resourcerequirement") { ColumnSet = new ColumnSet(columns), TopCount = 1 };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("ofs_isprimary", ConditionOperator.Equal, true);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.AddOrder("createdon", OrderType.Ascending);
            return _service.RetrieveMultiple(query).Entities.FirstOrDefault();
        }

        /// <summary>
        /// BL04.1: one primary requirement per work order. A retry finds the existing one.
        /// </summary>
        public Guid EnsurePrimary(Entity workOrder)
        {
            var existing = FindPrimary(workOrder.Id);
            if (existing != null) return existing.Id;

            var requirement = new Entity("ofs_resourcerequirement")
            {
                ["ofs_isprimary"] = true,
                ["ofs_name"] = workOrder.GetAttributeValue<string>("ofs_name"),
                ["ofs_workorder"] = workOrder.ToEntityReference(),
                ["ofs_worklocation"] = new OptionSetValue(Choices.WorkLocation.Onsite),
                ["ofs_status"] = _settings.Value.RequirementActiveStatus,
                ["ofs_priority"] = workOrder.GetAttributeValue<EntityReference>("ofs_priority"),
                ["ofs_territory"] = workOrder.GetAttributeValue<EntityReference>("ofs_serviceterritory"), // BL18.3
                ["ofs_duration"] = CalculateDuration(workOrder.Id),
            };
            var owner = workOrder.GetAttributeValue<EntityReference>("ownerid");
            if (owner != null) requirement["ownerid"] = owner;
            return _service.Create(requirement);
        }

        /// <summary>
        /// BL04.3: incident estimated durations plus the Estimate Duration of the work order's
        /// services. With none, the Default Booking Duration from Booking Setup Metadata.
        /// </summary>
        public int? CalculateDuration(Guid workOrderId)
        {
            int total = 0, counted = 0;
            foreach (var source in new[] { new[] { "ofs_workorderincident", "ofs_estimatedduration" }, new[] { "ofs_workorderservice", "ofs_estimateduration" } })
            {
                string table = source[0], column = source[1];
                var query = new QueryExpression(table) { ColumnSet = new ColumnSet(column) };
                query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
                query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
                query.Criteria.AddCondition(column, ConditionOperator.NotNull);
                foreach (var row in _service.RetrieveMultiple(query).Entities)
                {
                    total += row.GetAttributeValue<int>(column);
                    counted++;
                }
            }
            return counted > 0 ? total : _settings.Value.DefaultBookingDuration;
        }

        /// <summary>BL04.2: keep the primary requirement's duration in step.</summary>
        public void RecalculateDuration(Guid workOrderId)
        {
            var primary = FindPrimary(workOrderId, "ofs_duration");
            if (primary == null) return;
            var duration = CalculateDuration(workOrderId);
            if (primary.GetAttributeValue<int?>("ofs_duration") == duration) return;
            _service.UpdateDerived(new Entity(primary.LogicalName, primary.Id) { ["ofs_duration"] = duration }, _tagged);
        }

        /// <summary>BL04.2, BL01.8: the primary requirement takes the work order's priority.</summary>
        public void SetPriority(Guid workOrderId, EntityReference priority)
        {
            var primary = FindPrimary(workOrderId, "ofs_priority");
            if (primary == null || RecordState.SameValue(primary.GetAttributeValue<EntityReference>("ofs_priority"), priority)) return;
            _service.UpdateDerived(new Entity(primary.LogicalName, primary.Id) { ["ofs_priority"] = priority }, _tagged);
        }

        /// <summary>BL18.3: the primary requirement takes the work order's Service Territory.</summary>
        public void SetTerritory(Guid workOrderId, EntityReference territory)
        {
            var primary = FindPrimary(workOrderId, "ofs_territory");
            if (primary == null || RecordState.SameValue(primary.GetAttributeValue<EntityReference>("ofs_territory"), territory)) return;
            _service.UpdateDerived(new Entity(primary.LogicalName, primary.Id) { ["ofs_territory"] = territory }, _tagged);
        }

        /// <summary>BL04.6, BL04.7, BL04.10: set the status of the work order's active requirements.</summary>
        public void SetStatusForWorkOrder(Guid workOrderId, EntityReference status)
        {
            var query = new QueryExpression("ofs_resourcerequirement") { ColumnSet = new ColumnSet("ofs_status") };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            foreach (var r in _service.RetrieveMultiple(query).Entities) SetStatus(r, status);
        }

        /// <summary>
        /// BL04.5: while the work order is open, the requirement is Completed when it has at
        /// least one non-canceled booking and all of them complete the work order; otherwise Active.
        /// </summary>
        public void RecalculateFromBookings(Guid requirementId, BookingStatuses statuses)
        {
            var requirement = _service.Retrieve("ofs_resourcerequirement", requirementId, new ColumnSet("ofs_status", "ofs_workorder", "statecode"));
            if (requirement.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) return;

            var workOrderRef = requirement.GetAttributeValue<EntityReference>("ofs_workorder");
            if (workOrderRef != null)
            {
                var status = _service.Retrieve("ofs_workorder", workOrderRef.Id, new ColumnSet("ofs_systemstatus")).GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value;
                if (status == Choices.SystemStatus.Completed || status == Choices.SystemStatus.Canceled || status == Choices.SystemStatus.Posted) return;
            }

            var query = new QueryExpression("ofs_bookableresourcebooking") { ColumnSet = new ColumnSet("ofs_bookingstatus") };
            query.Criteria.AddCondition("ofs_resourcerequirement", ConditionOperator.Equal, requirementId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            var live = _service.RetrieveMultiple(query).Entities
                .Select(b => statuses.Get(b.GetAttributeValue<EntityReference>("ofs_bookingstatus")))
                .Where(s => !s.IsCanceled).ToList();

            var target = live.Count > 0 && live.All(s => s.IsCompleting)
                ? _settings.Value.RequirementCompletedStatus
                : _settings.Value.RequirementActiveStatus;
            SetStatus(requirement, target);
        }

        private void SetStatus(Entity requirement, EntityReference status)
        {
            if (RecordState.SameValue(requirement.GetAttributeValue<EntityReference>("ofs_status"), status)) return;
            _service.UpdateDerived(new Entity("ofs_resourcerequirement", requirement.Id) { ["ofs_status"] = status }, _tagged);
        }
    }
}
