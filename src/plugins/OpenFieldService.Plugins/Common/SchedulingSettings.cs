using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace OpenFieldService.Plugins.Common
{
    /// <summary>
    /// The work order row of Booking Setup Metadata (D31): the default statuses and duration
    /// that rules use when they set a status or duration themselves. A rule that needs an
    /// empty default stops with a message asking the administrator to set it.
    /// </summary>
    public sealed class SchedulingSettings
    {
        private readonly Entity _row;

        private SchedulingSettings(Entity row) { _row = row; }

        public static SchedulingSettings Load(IOrganizationService service)
        {
            var query = new QueryExpression("ofs_bookingsetupmetadata")
            {
                ColumnSet = new ColumnSet(
                    "ofs_defaultbookingcommittedstatus", "ofs_defaultbookingcanceledstatus", "ofs_defaultbookingcompletedstatus",
                    "ofs_defaultrequirementactivestatus", "ofs_defaultrequirementcompletedstatus", "ofs_defaultrequirementcanceledstatus",
                    "ofs_defaultbookingduration"),
                TopCount = 1,
            };
            query.Criteria.AddCondition("ofs_entitylogicalname", ConditionOperator.Equal, "ofs_workorder");
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            var rows = service.RetrieveMultiple(query).Entities;
            if (rows.Count == 0)
            {
                throw new InvalidPluginExecutionException(
                    "Booking Setup Metadata has no active row for ofs_workorder. An administrator must create it before scheduling can work.");
            }
            return new SchedulingSettings(rows[0]);
        }

        public EntityReference BookingCommittedStatus => Required("ofs_defaultbookingcommittedstatus", "Default Booking Committed Status");
        public EntityReference BookingCanceledStatus => Required("ofs_defaultbookingcanceledstatus", "Default Booking Canceled Status");
        public EntityReference BookingCompletedStatus => Required("ofs_defaultbookingcompletedstatus", "Default Booking Completed Status");
        public EntityReference RequirementActiveStatus => Required("ofs_defaultrequirementactivestatus", "Default Requirement Active Status");
        public EntityReference RequirementCompletedStatus => Required("ofs_defaultrequirementcompletedstatus", "Default Requirement Completed Status");
        public EntityReference RequirementCanceledStatus => Required("ofs_defaultrequirementcanceledstatus", "Default Requirement Canceled Status");

        /// <summary>Default Booking Duration in minutes, or null when it isn't set.</summary>
        public int? DefaultBookingDuration => _row.GetAttributeValue<int?>("ofs_defaultbookingduration");

        private EntityReference Required(string column, string label)
        {
            var value = _row.GetAttributeValue<EntityReference>(column);
            if (value == null)
            {
                throw new InvalidPluginExecutionException(
                    $"Set {label} in Booking Setup Metadata. Open Field Service needs it to update statuses.");
            }
            return value;
        }
    }
}
