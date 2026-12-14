using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Crm.Sdk.Messages;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace OpenFieldService.Plugins.Common
{
    /// <summary>
    /// Converts between UTC and a Dataverse time zone code with the platform's own rules
    /// (LocalTimeFromUtcTime, UtcTimeFromLocalTime), so daylight saving follows Dataverse.
    /// A missing time zone means UTC. Results are cached for one plugin execution.
    /// </summary>
    public sealed class TimeZones
    {
        private readonly IOrganizationService _service;
        private readonly Dictionary<Guid, int?> _users = new Dictionary<Guid, int?>();
        private readonly Dictionary<int, DateTime> _now = new Dictionary<int, DateTime>();

        public TimeZones(IOrganizationService service) { _service = service; }

        /// <summary>A user's own Dataverse time zone (Personal app settings).</summary>
        public int? UserZone(Guid userId)
        {
            if (_users.TryGetValue(userId, out var zone)) return zone;
            var query = new QueryExpression("usersettings") { ColumnSet = new ColumnSet("timezonecode"), TopCount = 1 };
            query.Criteria.AddCondition("systemuserid", ConditionOperator.Equal, userId);
            zone = _service.RetrieveMultiple(query).Entities.FirstOrDefault()?.GetAttributeValue<int?>("timezonecode");
            _users[userId] = zone;
            return zone;
        }

        /// <summary>A record owner's time zone: the user's, or for a team its administrator's (BL16.8).</summary>
        public int? OwnerZone(EntityReference owner)
        {
            if (owner == null) return null;
            if (owner.LogicalName == "team")
            {
                var admin = _service.Retrieve("team", owner.Id, new ColumnSet("administratorid")).GetAttributeValue<EntityReference>("administratorid");
                return admin == null ? (int?)null : UserZone(admin.Id);
            }
            return UserZone(owner.Id);
        }

        /// <summary>The wall-clock time now in a time zone.</summary>
        public DateTime LocalNow(int? zone)
        {
            var key = zone ?? int.MinValue;
            if (!_now.TryGetValue(key, out var now)) _now[key] = now = ToLocal(DateTime.UtcNow, zone);
            return now;
        }

        public DateTime ToLocal(DateTime utc, int? zone)
        {
            if (zone == null) return DateTime.SpecifyKind(utc, DateTimeKind.Unspecified);
            var response = (LocalTimeFromUtcTimeResponse)_service.Execute(new LocalTimeFromUtcTimeRequest
            {
                TimeZoneCode = zone.Value,
                UtcTime = DateTime.SpecifyKind(utc, DateTimeKind.Utc),
            });
            return DateTime.SpecifyKind(response.LocalTime, DateTimeKind.Unspecified);
        }

        public DateTime ToUtc(DateTime local, int? zone)
        {
            if (zone == null) return DateTime.SpecifyKind(local, DateTimeKind.Utc);
            var response = (UtcTimeFromLocalTimeResponse)_service.Execute(new UtcTimeFromLocalTimeRequest
            {
                TimeZoneCode = zone.Value,
                LocalTime = DateTime.SpecifyKind(local, DateTimeKind.Unspecified),
            });
            return DateTime.SpecifyKind(response.UtcTime, DateTimeKind.Utc);
        }
    }
}
