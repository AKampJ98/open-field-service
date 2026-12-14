using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>Crews (D46, BL20): who is on a crew on a day, and booking a crew.</summary>
    public sealed class Crews
    {
        private readonly IOrganizationService _user;
        private readonly IOrganizationService _system;

        public Crews(IOrganizationService user, IOrganizationService system)
        {
            _user = user;
            _system = system;
        }

        /// <summary>
        /// BL20.2: the members on the crew on a day: active rows whose From Date is empty or on or before
        /// the day, and whose To Date is empty or on or after it. Leader first, then by name; each once.
        /// </summary>
        public List<EntityReference> MembersOn(Guid crewId, DateTime day)
        {
            var date = day.Date;
            var query = new QueryExpression("ofs_bookableresourcegroup") { ColumnSet = new ColumnSet("ofs_childresource", "ofs_fromdate", "ofs_todate", "ofs_crewmembertype") };
            query.Criteria.AddCondition("ofs_parentresource", ConditionOperator.Equal, crewId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            var member = query.AddLink("ofs_bookableresource", "ofs_childresource", "ofs_bookableresourceid");
            member.EntityAlias = "m";
            member.Columns = new ColumnSet("ofs_name");
            member.LinkCriteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            return _system.RetrieveMultiple(query).Entities
                .Where(r => Covers(r.GetAttributeValue<DateTime?>("ofs_fromdate"), r.GetAttributeValue<DateTime?>("ofs_todate"), date))
                .OrderBy(r => r.GetAttributeValue<OptionSetValue>("ofs_crewmembertype")?.Value == Choices.CrewMemberType.Leader ? 0 : 1)
                .ThenBy(r => (r.GetAttributeValue<AliasedValue>("m.ofs_name")?.Value as string) ?? "")
                .Select(r => r.GetAttributeValue<EntityReference>("ofs_childresource"))
                .GroupBy(r => r.Id).Select(g => g.First())
                .ToList();
        }

        /// <summary>Date-only columns come back as midnight; an empty end means open.</summary>
        public static bool Covers(DateTime? from, DateTime? to, DateTime day)
            => (from == null || from.Value.Date <= day.Date) && (to == null || to.Value.Date >= day.Date);

        /// <summary>
        /// BL20.3: one booking per member on the crew on the booking's day, for the same requirement,
        /// start and end, each with Crew = the crew. No booking is made for the crew itself. Runs inside
        /// the Custom API's transaction, so all are created or none. With <paramref name="updateMembers"/>
        /// (BL20.5, Update members) it books only the members who have no live booking in the crew's bar
        /// (same requirement, crew and start), and cancels the bar's bookings of people no longer on the crew.
        /// </summary>
        public BookCrewResult Book(Guid requirementId, Guid crewId, DateTime start, DateTime end, bool updateMembers, SchedulingSettings settings, BookingStatuses statuses)
        {
            if (end <= start) throw new InvalidPluginExecutionException("End Time must be after Start Time.");
            var crew = _system.Retrieve("ofs_bookableresource", crewId, new ColumnSet("ofs_name", "ofs_resourcetype", "ofs_timezone", "statecode"));
            if (crew.GetAttributeValue<OptionSetValue>("ofs_resourcetype")?.Value != Choices.ResourceType.Crew)
                throw new InvalidPluginExecutionException($"{crew.GetAttributeValue<string>("ofs_name")} isn't a crew.");
            var crewName = crew.GetAttributeValue<string>("ofs_name");
            var day = new TimeZones(_system).ToLocal(start, crew.GetAttributeValue<int?>("ofs_timezone")).Date;
            var members = MembersOn(crewId, day);
            var result = new BookCrewResult();

            var existing = new List<Entity>();
            if (updateMembers)
            {
                var query = new QueryExpression("ofs_bookableresourcebooking") { ColumnSet = new ColumnSet("ofs_resource", "ofs_bookingstatus") };
                query.Criteria.AddCondition("ofs_crew", ConditionOperator.Equal, crewId);
                query.Criteria.AddCondition("ofs_resourcerequirement", ConditionOperator.Equal, requirementId);
                query.Criteria.AddCondition("ofs_starttime", ConditionOperator.Equal, start);
                query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
                existing = _user.RetrieveMultiple(query).Entities
                    .Where(b => !statuses.Get(b.GetAttributeValue<EntityReference>("ofs_bookingstatus")).IsCanceled).ToList();
                var memberIds = new HashSet<Guid>(members.Select(m => m.Id));
                foreach (var b in existing.Where(b => !memberIds.Contains(b.GetAttributeValue<EntityReference>("ofs_resource").Id)))
                {
                    _user.Update(new Entity(b.LogicalName, b.Id) { ["ofs_bookingstatus"] = settings.BookingCanceledStatus });
                    result.Canceled++;
                }
            }
            else if (members.Count == 0)
            {
                throw new InvalidPluginExecutionException($"No one is on {crewName} on {day:d MMMM yyyy}.");
            }

            var booked = new HashSet<Guid>(existing.Select(b => b.GetAttributeValue<EntityReference>("ofs_resource").Id));
            foreach (var member in members.Where(m => !booked.Contains(m.Id)))
            {
                // The booking plugin fills status, work order, name and duration, as for any booking (BL05.1).
                result.BookingIds.Add(_user.Create(new Entity("ofs_bookableresourcebooking")
                {
                    ["ofs_resourcerequirement"] = new EntityReference("ofs_resourcerequirement", requirementId),
                    ["ofs_resource"] = member,
                    ["ofs_starttime"] = start,
                    ["ofs_endtime"] = end,
                    ["ofs_crew"] = new EntityReference("ofs_bookableresource", crewId),
                }));
            }
            return result;
        }
    }

    public sealed class BookCrewResult
    {
        public List<Guid> BookingIds { get; } = new List<Guid>();
        public int Canceled { get; set; }
    }
}
