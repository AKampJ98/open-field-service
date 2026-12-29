using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>
    /// Drive times from Azure Maps (D52, BL21.19): the drive to a visit along real roads, with the traffic of its
    /// day and time, saved on the booking as Estimated Travel Duration and Estimated Travel Distance. Asked for
    /// only when a visit's drive changes. A visit without a saved drive shows the estimate of BL21.11.
    /// </summary>
    public sealed class Travel
    {
        public sealed class Visit
        {
            public Guid Id;
            public Guid Resource;
            public Guid? WorkOrder;
            public DateTime Start;
            public DateTime End;
            public bool Live;
            public bool Saved;
        }

        /// <summary>A place: known, not known (no coordinates), or none (Location Agnostic: no drive).</summary>
        private static readonly double[] Nowhere = new double[0];

        public static readonly string[] Columns = { "ofs_resource", "ofs_workorder", "ofs_starttime", "ofs_endtime", "ofs_bookingstatus", "statecode", "ofs_estimatedtravelduration", "ofs_estimatedtraveldistance" };

        private readonly IOrganizationService _service;
        private readonly BookingStatuses _statuses;
        private readonly TimeZones _zones;
        private readonly ITracingService _trace;
        private readonly Func<string, string, string> _ask;
        private readonly DateTime _now;
        private readonly bool _on;
        private readonly string _key;
        private readonly int _startup;
        private readonly Dictionary<Guid, int?> _zoneOf = new Dictionary<Guid, int?>();
        private readonly Dictionary<Guid, double[]> _homes = new Dictionary<Guid, double[]>();
        private readonly Dictionary<Guid, double[]> _places = new Dictionary<Guid, double[]>();

        /// <param name="ask">Posts a body to a URL and returns the answer; replaced in tests.</param>
        public Travel(IOrganizationService service, BookingStatuses statuses, ITracingService trace, Func<string, string, string> ask = null)
        {
            _service = service;
            _statuses = statuses;
            _zones = new TimeZones(service);
            _trace = trace;
            _ask = ask ?? ((url, body) => AzureMaps.Send("POST", url, body));
            _now = DateTime.UtcNow;
            var query = new QueryExpression("ofs_fieldservicesetting") { ColumnSet = new ColumnSet("ofs_calculatetravel", "ofs_azuremapsdrivetimes", "ofs_azuremapskey", "ofs_travelstartupminutes"), TopCount = 1 };
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.AddOrder("createdon", OrderType.Ascending);
            var row = _service.RetrieveMultiple(query).Entities.FirstOrDefault();
            _key = row?.GetAttributeValue<string>("ofs_azuremapskey")?.Trim();
            _on = row?.GetAttributeValue<bool>("ofs_calculatetravel") == true && row.GetAttributeValue<bool>("ofs_azuremapsdrivetimes") && !string.IsNullOrEmpty(_key);
            _startup = row?.GetAttributeValue<int?>("ofs_travelstartupminutes") ?? 5;
        }

        public Visit VisitOf(Entity row)
        {
            var resource = row?.GetAttributeValue<EntityReference>("ofs_resource");
            var start = row?.GetAttributeValue<DateTime?>("ofs_starttime");
            var end = row?.GetAttributeValue<DateTime?>("ofs_endtime");
            if (resource == null || start == null || end == null) return null;
            var status = _statuses.Get(row.GetAttributeValue<EntityReference>("ofs_bookingstatus"));
            return new Visit
            {
                Id = row.Id, Resource = resource.Id, WorkOrder = row.GetAttributeValue<EntityReference>("ofs_workorder")?.Id, Start = start.Value, End = end.Value,
                Live = (row.GetAttributeValue<OptionSetValue>("statecode")?.Value ?? 0) == 0
                    && status.Status != Choices.BookingStatusStatus.Canceled && status.FieldServiceStatus != Choices.FieldServiceStatus.Canceled,
                Saved = row.GetAttributeValue<int?>("ofs_estimatedtravelduration") != null || row.GetAttributeValue<decimal?>("ofs_estimatedtraveldistance") != null,
            };
        }

        /// <summary>The visit someone drives from: the last one before it that ended that day, as the board and My work see it. Null: from their start location.</summary>
        public static Visit Before(IEnumerable<Visit> visits, Visit visit, DateTime dayStart)
            => visits.Where(v => v.Id != visit.Id && v.Start <= visit.Start && v.End <= visit.Start && v.End >= dayStart)
                .OrderBy(v => v.Start).ThenBy(v => v.End).LastOrDefault();

        /// <summary>
        /// After a visit was made, changed or deleted: a new drive for each visit whose drive that changed. That is the
        /// visit itself, the one after it where it was, and the one after it where it is now.
        /// </summary>
        public void Changed(Guid bookingId, Visit was, Visit now)
        {
            if (was != null && !was.Live) was = null;
            if (now != null && !now.Live) now = null;
            if (was == null && now == null) return;
            if (was != null && now != null && was.Resource == now.Resource && was.WorkOrder == now.WorkOrder && was.Start == now.Start && was.End == now.End) return;

            var days = new Dictionary<string, List<Visit>>();
            var starts = new Dictionary<string, DateTime[]>();
            foreach (var v in new[] { was, now })
            {
                if (v == null) continue;
                foreach (var time in new[] { v.Start, v.End })
                {
                    var day = Day(v.Resource, time);
                    var key = v.Resource + "/" + day[0].Ticks;
                    if (days.ContainsKey(key)) continue;
                    days[key] = Load(v.Resource, day, bookingId);
                    starts[key] = day;
                }
            }
            Visit from(Visit v, bool before)
            {
                var day = Day(v.Resource, v.Start);
                if (!days.TryGetValue(v.Resource + "/" + day[0].Ticks, out var others)) return null;
                var self = before ? was : now;
                return Before(self != null && self.Resource == v.Resource ? others.Concat(new[] { self }) : others, v, day[0]);
            }
            if (now != null)
            {
                var earlier = was == null ? null : from(was, true);
                var place = was == null || was.Resource != now.Resource || was.WorkOrder != now.WorkOrder || earlier?.Id != from(now, false)?.Id;
                if (place || was.Start != now.Start) Renew(now, from(now, false), place);
            }
            foreach (var day in days)
                foreach (var v in day.Value.Where(v => v.Start >= starts[day.Key][0] && v.Start < starts[day.Key][1]).ToList())
                {
                    Visit old = from(v, true), current = from(v, false);
                    if (old?.Id != current?.Id || (current != null && current.Id == bookingId && was?.WorkOrder != now?.WorkOrder)) Renew(v, current, true);
                }
        }

        /// <summary>After a work order's position changed: the drives to and from its coming visits.</summary>
        public void WorkOrderMoved(Guid workOrderId)
        {
            var query = Bookings();
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("ofs_endtime", ConditionOperator.GreaterThan, _now);
            var done = new HashSet<Guid>();
            foreach (var visit in _service.RetrieveMultiple(query).Entities.Select(VisitOf).Where(v => v != null && v.Live))
                foreach (var day in new[] { Day(visit.Resource, visit.Start), Day(visit.Resource, visit.End) })
                {
                    var all = Load(visit.Resource, day, Guid.Empty);
                    foreach (var v in all.Where(v => v.Start >= day[0] && v.Start < day[1]))
                    {
                        var before = Before(all, v, day[0]);
                        if ((v.Id == visit.Id || before?.Id == visit.Id) && done.Add(v.Id)) Renew(v, before, true);
                    }
                }
        }

        /// <summary>
        /// Asks for the drive to a visit and saves it, or clears an old one when there is nothing to ask or no answer.
        /// A visit that has begun isn't asked for: it keeps its drive while the places stay the same.
        /// </summary>
        private void Renew(Visit visit, Visit before, bool placesChanged)
        {
            var begun = visit.Start <= _now;
            if (begun && !placesChanged) return;
            double[] drive = null;
            if (_on && !begun)
            {
                try
                {
                    var from = before == null ? Home(visit.Resource) : Place(before.WorkOrder);
                    var to = Place(visit.WorkOrder);
                    if (from != null && from.Length == 2 && to != null && !SamePlace(from, to)) drive = Ask(from, to, visit.Start);
                }
                catch (Exception e) { _trace?.Trace("Drive to visit {0} failed: {1}", visit.Id, e.Message); }
            }
            if (drive == null && !visit.Saved) return;
            _service.Update(new Entity("ofs_bookableresourcebooking", visit.Id)
            {
                ["ofs_estimatedtravelduration"] = drive == null ? (int?)null : (int)Math.Round(drive[0] / 60 + _startup),
                ["ofs_estimatedtraveldistance"] = drive == null ? (decimal?)null : Math.Round((decimal)drive[1] / 1000, 1),
            });
            _trace?.Trace("Drive to visit {0}: {1}", visit.Id, drive == null ? "cleared" : Math.Round(drive[0] / 60) + " min, " + Math.Round(drive[1] / 1000, 1) + " km");
        }

        private double[] Ask(double[] from, double[] to, DateTime arrive)
            => Parse(_ask("https://atlas.microsoft.com/route/directions?api-version=2025-01-01&subscription-key=" + Uri.EscapeDataString(_key), Request(from, to, arrive)));

        /// <summary>The question to Azure Maps: by car, the fastest way with traffic, to be there at a time (UTC).</summary>
        public static string Request(double[] from, double[] to, DateTime arrive)
        {
            string point(double[] p, int i) => string.Format(CultureInfo.InvariantCulture,
                "{{\"type\":\"Feature\",\"geometry\":{{\"type\":\"Point\",\"coordinates\":[{0:0.######},{1:0.######}]}},\"properties\":{{\"pointIndex\":{2},\"pointType\":\"waypoint\"}}}}", p[1], p[0], i);
            return "{\"type\":\"FeatureCollection\",\"features\":[" + point(from, 0) + "," + point(to, 1) + "],\"travelMode\":\"driving\",\"optimizeRoute\":\"fastestWithTraffic\",\"routeOutputOptions\":[\"routeSummary\"],\"arriveAt\":\""
                + arrive.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture) + "\"}";
        }

        /// <summary>[seconds with traffic, metres] of the route in Azure Maps' answer, or null.</summary>
        public static double[] Parse(string body)
        {
            var features = (Json.Parse(body) as JsonObject)?.Array("features");
            var route = features?.OfType<JsonObject>().Select(f => f["properties"] as JsonObject).FirstOrDefault(p => p != null && p["distanceInMeters"] is double);
            if (route == null) return null;
            var seconds = route["durationTrafficInSeconds"] as double? ?? route["durationInSeconds"] as double?;
            return seconds == null ? null : new[] { seconds.Value, (double)route["distanceInMeters"] };
        }

        private static bool SamePlace(double[] a, double[] b)
        {
            double r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.Cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r;
            return Math.Sqrt(x * x + y * y) * 6371 < 0.08; // the estimate's 100 m of road (BL21.11)
        }

        private static QueryExpression Bookings()
        {
            var query = new QueryExpression("ofs_bookableresourcebooking") { ColumnSet = new ColumnSet(Columns) };
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            return query;
        }

        /// <summary>Someone's live visits that touch a day, without one of them.</summary>
        private List<Visit> Load(Guid resource, DateTime[] day, Guid without)
        {
            var query = Bookings();
            query.Criteria.AddCondition("ofs_resource", ConditionOperator.Equal, resource);
            query.Criteria.AddCondition("ofs_starttime", ConditionOperator.LessThan, day[1]);
            query.Criteria.AddCondition("ofs_endtime", ConditionOperator.GreaterEqual, day[0]);
            return _service.RetrieveMultiple(query).Entities.Select(VisitOf).Where(v => v != null && v.Live && v.Id != without).ToList();
        }

        /// <summary>The start and end, in UTC, of the resource's own day that holds a time.</summary>
        private DateTime[] Day(Guid resource, DateTime time)
        {
            if (!_zoneOf.TryGetValue(resource, out var zone))
                _zoneOf[resource] = zone = _service.Retrieve("ofs_bookableresource", resource, new ColumnSet("ofs_timezone")).GetAttributeValue<int?>("ofs_timezone");
            var date = _zones.ToLocal(time, zone).Date;
            return new[] { _zones.ToUtc(date, zone), _zones.ToUtc(date.AddDays(1), zone) };
        }

        private double[] Place(Guid? workOrder)
        {
            if (workOrder == null) return null;
            if (!_places.TryGetValue(workOrder.Value, out var point))
                _places[workOrder.Value] = point = Position("ofs_workorder", workOrder.Value, "ofs_");
            return point;
        }

        /// <summary>Where someone starts the day (BL21.11): their own address, their organizational unit's, or nowhere.</summary>
        private double[] Home(Guid resource)
        {
            if (_homes.TryGetValue(resource, out var home)) return home;
            var row = _service.Retrieve("ofs_bookableresource", resource, new ColumnSet("ofs_startlocation", "ofs_organizationalunit", "ofs_userid", "ofs_contactid", "ofs_accountid"));
            switch (row.GetAttributeValue<OptionSetValue>("ofs_startlocation")?.Value)
            {
                case Choices.ResourceLocation.ResourceAddress:
                    foreach (var column in new[] { "ofs_userid", "ofs_contactid", "ofs_accountid" })
                        if (home == null && row.GetAttributeValue<EntityReference>(column) is EntityReference person) home = Position(person.LogicalName, person.Id, "address1_");
                    break;
                case Choices.ResourceLocation.OrganizationalUnitAddress:
                    if (row.GetAttributeValue<EntityReference>("ofs_organizationalunit") is EntityReference unit) home = Position(unit.LogicalName, unit.Id, "ofs_");
                    break;
                default: home = Nowhere; break;
            }
            return _homes[resource] = home;
        }

        private double[] Position(string table, Guid id, string prefix)
        {
            var row = _service.Retrieve(table, id, new ColumnSet(prefix + "latitude", prefix + "longitude"));
            var latitude = row.GetAttributeValue<double?>(prefix + "latitude");
            var longitude = row.GetAttributeValue<double?>(prefix + "longitude");
            return latitude == null || longitude == null || (latitude == 0 && longitude == 0) ? null : new[] { latitude.Value, longitude.Value };
        }
    }
}
