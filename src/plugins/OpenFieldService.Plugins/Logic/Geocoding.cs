using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>
    /// Geocoding through the company's own Azure Maps account (D52, BL21.10): an address's latitude
    /// and longitude, so travel can be estimated. A lookup that fails never stops a save.
    /// </summary>
    public sealed class Geocoding
    {
        /// <summary>The address columns and coordinates of a table that can be geocoded.</summary>
        public sealed class Source
        {
            public string Table;
            public string[] Address; // street 1–3, city, state, postal code, country
            public string Latitude;
            public string Longitude;
            public string[] CopyFrom = new string[0]; // lookups to records whose position is copied when the address is the same
            public string ResourceLookup; // set for people: looked up only when an active resource points to them with this column
        }

        private static readonly string[] Standard = { "address1_line1", "address1_line2", "address1_line3", "address1_city", "address1_stateorprovince", "address1_postalcode", "address1_country" };
        private static readonly string[] Ours = { "ofs_address1", "ofs_address2", "ofs_address3", "ofs_city", "ofs_stateorprovince", "ofs_postalcode", "ofs_country" };

        public static readonly Source[] Sources =
        {
            new Source { Table = "account", Address = Standard, Latitude = "address1_latitude", Longitude = "address1_longitude" },
            new Source { Table = "contact", Address = Standard, Latitude = "address1_latitude", Longitude = "address1_longitude", ResourceLookup = "ofs_contactid" },
            new Source { Table = "systemuser", Address = Standard, Latitude = "address1_latitude", Longitude = "address1_longitude", ResourceLookup = "ofs_userid" },
            new Source { Table = "ofs_functionallocation", Address = Ours, Latitude = "ofs_latitude", Longitude = "ofs_longitude" },
            new Source { Table = "ofs_workorder", Address = Ours, Latitude = "ofs_latitude", Longitude = "ofs_longitude",
                CopyFrom = new[] { "ofs_functionallocation", "ofs_serviceaccount", "ofs_reportedbycontact" } }, // the order of BL02.1
            new Source { Table = "ofs_organizationalunit", Address = Ours, Latitude = "ofs_latitude", Longitude = "ofs_longitude" },
        };

        public static Source For(string table) => Sources.FirstOrDefault(s => s.Table == table);

        public enum Outcome { Found, Copied, NotFound, Failed, Skipped }

        private readonly IOrganizationService _service;
        private readonly ITracingService _trace;
        private readonly Func<string, string> _fetch;
        private string _key;
        private bool? _enabled;
        /// <summary>Addresses already looked up by this instance, so Geocode Missing asks once per address. Null: not found.</summary>
        private readonly Dictionary<string, double[]> _asked = new Dictionary<string, double[]>(StringComparer.OrdinalIgnoreCase);

        /// <param name="fetch">Reads a URL and returns its body; replaced in tests.</param>
        public Geocoding(IOrganizationService service, ITracingService trace, Func<string, string> fetch = null)
        {
            _service = service;
            _trace = trace;
            _fetch = fetch ?? (url => AzureMaps.Send("GET", url));
        }

        /// <summary>Auto Geo Code Addresses is on and an Azure Maps key is set (the key is read as the system: it is a secured column).</summary>
        public bool Enabled
        {
            get
            {
                if (_enabled.HasValue) return _enabled.Value;
                var query = new QueryExpression("ofs_fieldservicesetting") { ColumnSet = new ColumnSet("ofs_autogeocodeaddresses", "ofs_azuremapskey"), TopCount = 1 };
                query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
                query.AddOrder("createdon", OrderType.Ascending);
                var row = _service.RetrieveMultiple(query).Entities.FirstOrDefault();
                _key = row?.GetAttributeValue<string>("ofs_azuremapskey")?.Trim();
                _enabled = row?.GetAttributeValue<bool>("ofs_autogeocodeaddresses") == true && !string.IsNullOrEmpty(_key);
                return _enabled.Value;
            }
        }

        /// <summary>One line for the geocoder from the address parts, or null when there is nothing to look up.</summary>
        public static string QueryText(IEnumerable<string> parts)
        {
            var list = parts.Select(p => (p ?? "").Trim()).ToList();
            // Street, then "postal code city", state and country, as people write an address.
            var street = string.Join(", ", list.Take(3).Where(p => p.Length > 0));
            var place = string.Join(" ", new[] { list.ElementAtOrDefault(5), list.ElementAtOrDefault(3) }.Where(p => !string.IsNullOrEmpty(p)));
            var lines = new[] { street, place, list.ElementAtOrDefault(4), list.ElementAtOrDefault(6) }.Where(p => !string.IsNullOrEmpty(p)).ToList();
            // Only a country, or only a state, is too vague to place a job.
            var hasPlace = !string.IsNullOrEmpty(street) || !string.IsNullOrEmpty(place);
            return hasPlace ? string.Join(", ", lines) : null;
        }

        /// <summary>
        /// Finds the record's position and stores it, as the system. To keep calls to Azure Maps down, a work
        /// order first copies the position of its location, customer or contact when that has the same address,
        /// and an address already asked for in this run isn't asked for again. An address that isn't
        /// found clears old coordinates, which belonged to the old address; a failed call leaves them. A contact or
        /// user who isn't a resource isn't looked up either: old coordinates are cleared, and becoming a resource finds them.
        /// </summary>
        public Outcome Geocode(Source source, Guid id)
        {
            if (!Enabled) return Outcome.Skipped;
            var record = _service.Retrieve(source.Table, id, new ColumnSet(source.Address.Concat(new[] { source.Latitude, source.Longitude }).Concat(source.CopyFrom).ToArray()));
            var text = QueryText(source.Address.Select(c => record.GetAttributeValue<string>(c)));
            var hadCoordinates = record.GetAttributeValue<double?>(source.Latitude) != null || record.GetAttributeValue<double?>(source.Longitude) != null;
            if (text == null)
            {
                if (hadCoordinates) Store(source, id, null);
                return Outcome.NotFound;
            }
            if (source.ResourceLookup != null && !IsResource(source, id))
            {
                if (hadCoordinates) Store(source, id, null);
                return Outcome.Skipped;
            }
            var copied = PositionOf(source, record, text);
            if (copied != null)
            {
                Store(source, id, copied);
                return Outcome.Copied;
            }
            var known = _asked.TryGetValue(text, out var point);
            try { if (!known) _asked[text] = point = Lookup(text); }
            catch (Exception e)
            {
                _trace?.Trace("Geocoding {0} {1} failed: {2}", source.Table, id, e.Message);
                return Outcome.Failed;
            }
            if (point == null)
            {
                if (hadCoordinates) Store(source, id, null);
                return Outcome.NotFound;
            }
            Store(source, id, point);
            return known ? Outcome.Copied : Outcome.Found;
        }

        /// <summary>An active bookable resource points to this contact or user.</summary>
        private bool IsResource(Source source, Guid id)
        {
            var query = new QueryExpression("ofs_bookableresource") { ColumnSet = new ColumnSet(false), TopCount = 1 };
            query.Criteria.AddCondition(source.ResourceLookup, ConditionOperator.Equal, id);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            return _service.RetrieveMultiple(query).Entities.Count > 0;
        }

        /// <summary>The contact or user of an active resource, when they have no position yet: looked up now that it is needed.</summary>
        public void GeocodeResource(Guid resourceId)
        {
            if (!Enabled) return;
            var people = Sources.Where(s => s.ResourceLookup != null).ToList();
            var resource = _service.Retrieve("ofs_bookableresource", resourceId, new ColumnSet(people.Select(s => s.ResourceLookup).Concat(new[] { "statecode" }).ToArray()));
            if (resource.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) return;
            foreach (var source in people)
            {
                var person = resource.GetAttributeValue<EntityReference>(source.ResourceLookup);
                if (person == null) continue;
                var record = _service.Retrieve(source.Table, person.Id, new ColumnSet(source.Latitude, source.Longitude));
                if (record.GetAttributeValue<double?>(source.Latitude) != null && record.GetAttributeValue<double?>(source.Longitude) != null) continue;
                _trace?.Trace("Geocoding {0} {1} of a resource: {2}", source.Table, person.Id, Geocode(source, person.Id));
            }
        }

        /// <summary>The position of the first related record with the same address and coordinates, or null.</summary>
        private double[] PositionOf(Source source, Entity record, string text)
        {
            foreach (var lookup in source.CopyFrom)
            {
                var reference = record.GetAttributeValue<EntityReference>(lookup);
                var from = reference == null ? null : For(reference.LogicalName);
                if (from == null) continue;
                var related = _service.Retrieve(from.Table, reference.Id, new ColumnSet(from.Address.Concat(new[] { from.Latitude, from.Longitude }).ToArray()));
                var latitude = related.GetAttributeValue<double?>(from.Latitude);
                var longitude = related.GetAttributeValue<double?>(from.Longitude);
                if (latitude == null || longitude == null || (latitude == 0 && longitude == 0)) continue;
                if (SameAddress(text, QueryText(from.Address.Select(c => related.GetAttributeValue<string>(c))))) return new[] { latitude.Value, longitude.Value };
            }
            return null;
        }

        /// <summary>Two addresses, as <see cref="QueryText"/> writes them, are the same place: capitals don't matter.</summary>
        public static bool SameAddress(string a, string b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);

        /// <summary>
        /// An update that sends the address again without changing it, as integrations do. There is nothing to look up:
        /// the position it has still belongs to it, and one it lacks is Geocode Missing's to find.
        /// </summary>
        public static bool Unchanged(Source source, Entity target, Entity before)
        {
            if (before == null) return false;
            var old = QueryText(source.Address.Select(c => before.GetAttributeValue<string>(c)));
            var now = QueryText(source.Address.Select(c => (target.Contains(c) ? target : before).GetAttributeValue<string>(c)));
            return SameAddress(old, now);
        }

        private void Store(Source source, Guid id, double[] point)
        {
            var update = new Entity(source.Table, id)
            {
                [source.Latitude] = point == null ? (double?)null : Math.Round(point[0], 5),
                [source.Longitude] = point == null ? (double?)null : Math.Round(point[1], 5),
            };
            _service.Update(update);
        }

        /// <summary>[latitude, longitude] of the best match with High or Medium confidence, otherwise null.</summary>
        public double[] Lookup(string text)
        {
            var url = "https://atlas.microsoft.com/geocode?api-version=2023-06-01&top=1&query=" + Uri.EscapeDataString(text)
                + "&subscription-key=" + Uri.EscapeDataString(_key ?? "");
            return Parse(_fetch(url));
        }

        /// <summary>Reads Azure Maps' GeoJSON answer: features[0].geometry.coordinates is [longitude, latitude].</summary>
        public static double[] Parse(string body)
        {
            if (!(Json.Parse(body) is JsonObject root)) return null;
            var feature = root.Array("features")?.FirstOrDefault() as JsonObject;
            if (feature == null) return null;
            var confidence = (feature["properties"] as JsonObject)?.Text("confidence");
            if (string.Equals(confidence, "Low", StringComparison.OrdinalIgnoreCase)) return null;
            var coordinates = (feature["geometry"] as JsonObject)?.Array("coordinates");
            if (coordinates == null || coordinates.Count < 2 || !(coordinates[0] is double lon) || !(coordinates[1] is double lat)) return null;
            if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
            return new[] { lat, lon };
        }

        /// <summary>
        /// BL21.10 Geocode missing: active records with an address and no coordinates, in a fixed order, after
        /// skipping the first <paramref name="skip"/> (those an earlier call couldn't place). Stops starting new
        /// lookups after <paramref name="seconds"/>, so a call stays well inside the plugin time limit.
        /// <paramref name="tables"/> limits it to some tables; null or empty is all of them.
        /// Returns found (with those copied), not found, failed, remaining and copied (found without a call).
        /// </summary>
        public int[] GeocodeMissing(int skip, int seconds, ICollection<string> tables = null)
        {
            int copied = 0, found = 0, notFound = 0, failed = 0, remaining = 0, index = 0;
            if (!Enabled) return new[] { 0, 0, 0, 0, 0 };
            var clock = System.Diagnostics.Stopwatch.StartNew();
            foreach (var source in Sources)
            {
                if (tables != null && tables.Count > 0 && !tables.Contains(source.Table)) continue;
                var query = new QueryExpression(source.Table) { ColumnSet = new ColumnSet(false), TopCount = 5000 };
                query.Criteria.AddCondition(source.Latitude, ConditionOperator.Null);
                var any = new FilterExpression(LogicalOperator.Or);
                foreach (var column in new[] { source.Address[0], source.Address[3], source.Address[5] }) any.AddCondition(column, ConditionOperator.NotNull);
                query.Criteria.AddFilter(any);
                if (source.Table != "systemuser") query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
                else query.Criteria.AddCondition("isdisabled", ConditionOperator.Equal, false);
                if (source.ResourceLookup != null)
                {
                    // Only contacts and users who are resources; one person can be more than one resource.
                    query.ColumnSet = new ColumnSet(source.Table + "id");
                    query.Distinct = true;
                    query.AddLink("ofs_bookableresource", source.Table + "id", source.ResourceLookup).LinkCriteria.AddCondition("statecode", ConditionOperator.Equal, 0);
                }
                query.AddOrder(source.Table + "id", OrderType.Ascending);
                foreach (var row in _service.RetrieveMultiple(query).Entities)
                {
                    if (index++ < skip) continue;
                    if (clock.Elapsed.TotalSeconds >= seconds) { remaining++; continue; }
                    switch (Geocode(source, row.Id))
                    {
                        case Outcome.Found: found++; break;
                        case Outcome.Copied: found++; copied++; break;
                        case Outcome.NotFound: notFound++; break;
                        default: failed++; break;
                    }
                }
            }
            return new[] { found, notFound, failed, remaining, copied };
        }
    }
}
