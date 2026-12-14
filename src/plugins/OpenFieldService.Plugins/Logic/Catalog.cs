using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>Smaller rules: asset hierarchy, unit groups and incident type durations.</summary>
    public static class Catalog
    {
        /// <summary>
        /// BL12.1: Top-Level Asset is the root of the parent chain, for the asset and all its
        /// descendants. If the chain loops, stop and leave Top-Level Asset as it is.
        /// </summary>
        public static void UpdateTopLevelAsset(IOrganizationService service, Guid assetId, bool tagged)
        {
            var visited = new HashSet<Guid> { assetId };
            var current = service.Retrieve("ofs_customerasset", assetId, new ColumnSet("ofs_parentasset", "ofs_masterasset"));
            var parent = current.GetAttributeValue<EntityReference>("ofs_parentasset");
            EntityReference root = null;
            while (parent != null)
            {
                if (!visited.Add(parent.Id)) return; // loop: leave Top-Level Asset as it is
                root = parent;
                parent = service.Retrieve("ofs_customerasset", parent.Id, new ColumnSet("ofs_parentasset")).GetAttributeValue<EntityReference>("ofs_parentasset");
            }
            var top = root ?? null; // a top-level asset has no Top-Level Asset of its own
            SetTop(service, current, top, tagged);

            // Walk down: every descendant gets the same root (or this asset when it is the root).
            var descendantRoot = top ?? current.ToEntityReference();
            var queue = new Queue<Guid>(new[] { assetId });
            var seen = new HashSet<Guid> { assetId };
            while (queue.Count > 0)
            {
                var query = new QueryExpression("ofs_customerasset") { ColumnSet = new ColumnSet("ofs_masterasset") };
                query.Criteria.AddCondition("ofs_parentasset", ConditionOperator.Equal, queue.Dequeue());
                foreach (var child in service.RetrieveMultiple(query).Entities)
                {
                    if (!seen.Add(child.Id)) continue;
                    SetTop(service, child, descendantRoot, tagged);
                    queue.Enqueue(child.Id);
                }
            }
        }

        private static void SetTop(IOrganizationService service, Entity asset, EntityReference top, bool tagged)
        {
            if (RecordState.SameValue(asset.GetAttributeValue<EntityReference>("ofs_masterasset"), top)) return;
            service.UpdateDerived(new Entity("ofs_customerasset", asset.Id) { ["ofs_masterasset"] = top }, tagged);
        }

        /// <summary>
        /// Unit groups: creating a group creates its base unit, named by Base Unit Name, with
        /// quantity 1, as in Dynamics 365 (Unit Group specification, D23).
        /// </summary>
        public static void CreateBaseUnit(IOrganizationService service, Guid unitGroupId, string baseUnitName)
        {
            var existing = new QueryExpression("ofs_uom") { ColumnSet = new ColumnSet(false), TopCount = 1 };
            existing.Criteria.AddCondition("ofs_uomscheduleid", ConditionOperator.Equal, unitGroupId);
            existing.Criteria.AddCondition("ofs_isschedulebaseuom", ConditionOperator.Equal, true);
            if (service.RetrieveMultiple(existing).Entities.Count > 0) return;

            var unitId = service.Create(new Entity("ofs_uom")
            {
                ["ofs_name"] = string.IsNullOrWhiteSpace(baseUnitName) ? "Primary Unit" : baseUnitName,
                ["ofs_uomscheduleid"] = new EntityReference("ofs_uomschedule", unitGroupId),
                ["ofs_quantity"] = 1m,
                ["ofs_isschedulebaseuom"] = true,
            });
            service.Update(new Entity("ofs_uom", unitId) { ["ofs_baseuom"] = new EntityReference("ofs_uom", unitId) });
        }

        /// <summary>
        /// BL03.10: an incident type's Estimated Duration is the sum of its service task durations
        /// when they have durations; otherwise it stays as entered by hand.
        /// </summary>
        public static void RecalculateIncidentTypeDuration(IOrganizationService service, Guid incidentTypeId, bool tagged)
        {
            var query = new QueryExpression("ofs_incidenttypeservicetask") { ColumnSet = new ColumnSet("ofs_estimatedduration") };
            query.Criteria.AddCondition("ofs_incidenttype", ConditionOperator.Equal, incidentTypeId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.Criteria.AddCondition("ofs_estimatedduration", ConditionOperator.NotNull);
            var durations = service.RetrieveMultiple(query).Entities.Select(e => e.GetAttributeValue<int>("ofs_estimatedduration")).ToList();
            if (durations.Count == 0) return;
            var total = durations.Sum();
            var type = service.Retrieve("ofs_incidenttype", incidentTypeId, new ColumnSet("ofs_estimatedduration"));
            if (type.GetAttributeValue<int?>("ofs_estimatedduration") == total) return;
            service.UpdateDerived(new Entity("ofs_incidenttype", incidentTypeId) { ["ofs_estimatedduration"] = total }, tagged);
        }
    }
}
