using System;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>A work order's Service Territory (BL18.2, D44).</summary>
    public sealed class Territories
    {
        private readonly IOrganizationService _service;

        public Territories(IOrganizationService service) { _service = service; }

        /// <summary>A postal code as it is compared: no spaces, upper case.</summary>
        public static string Normalize(string postalCode)
            => string.IsNullOrWhiteSpace(postalCode) ? null : new string(postalCode.Where(c => !char.IsWhiteSpace(c)).ToArray()).ToUpperInvariant();

        /// <summary>
        /// BL18.2: the territory of an active postal code row whose Name equals the postal code, ignoring
        /// case and spaces, and whose Country/Region is empty or the same (the oldest row if several);
        /// otherwise the service account's Service Territory. Null when neither gives one.
        /// </summary>
        public EntityReference For(string postalCode, string country, EntityReference serviceAccount)
        {
            var code = Normalize(postalCode);
            if (code != null)
            {
                // Dataverse compares text without case. "7%1%0%0" also finds "7 100"; the exact match is made below.
                var query = new QueryExpression("ofs_postalcode") { ColumnSet = new ColumnSet("ofs_name", "ofs_country", "ofs_serviceterritory") };
                query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
                query.Criteria.AddCondition("ofs_name", ConditionOperator.Like, string.Join("%", code.Select(c => c == '%' || c == '_' || c == '[' ? "[" + c + "]" : c.ToString())));
                query.AddOrder("createdon", OrderType.Ascending);
                var wantCountry = (country ?? "").Trim();
                var hit = _service.RetrieveMultiple(query).Entities.FirstOrDefault(r =>
                    Normalize(r.GetAttributeValue<string>("ofs_name")) == code
                    && (string.IsNullOrWhiteSpace(r.GetAttributeValue<string>("ofs_country"))
                        || string.Equals(r.GetAttributeValue<string>("ofs_country").Trim(), wantCountry, StringComparison.OrdinalIgnoreCase)));
                var territory = hit?.GetAttributeValue<EntityReference>("ofs_serviceterritory");
                if (territory != null) return territory;
            }
            if (serviceAccount == null) return null;
            return _service.Retrieve("account", serviceAccount.Id, new ColumnSet("ofs_serviceterritory")).GetAttributeValue<EntityReference>("ofs_serviceterritory");
        }
    }
}
