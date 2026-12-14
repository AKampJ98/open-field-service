using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>BL03: work order incidents, the primary incident and incident type templates.</summary>
    public sealed class Incidents
    {
        private readonly IOrganizationService _service;

        public Incidents(IOrganizationService service, bool tagged = false) { _service = service; _tagged = tagged; }

        private readonly bool _tagged;

        public Entity FindPrimary(Guid workOrderId, params string[] columns)
        {
            var query = new QueryExpression("ofs_workorderincident") { ColumnSet = new ColumnSet(columns), TopCount = 1 };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("ofs_isprimary", ConditionOperator.Equal, true);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.AddOrder("createdon", OrderType.Ascending);
            return _service.RetrieveMultiple(query).Entities.FirstOrDefault();
        }

        /// <summary>
        /// BL03.1, BL03.2: the work order's Primary Incident Type gets a primary incident of that
        /// type. If the primary incident already has the type, nothing happens. Otherwise a new
        /// primary incident is added; BL03.3 clears the flag on the old one, which stays.
        /// </summary>
        public void EnsurePrimaryIncident(Entity workOrder, EntityReference incidentType)
        {
            if (incidentType == null) return;
            var primary = FindPrimary(workOrder.Id, "ofs_incidenttype");
            if (primary != null && primary.GetAttributeValue<EntityReference>("ofs_incidenttype")?.Id == incidentType.Id) return;

            var incident = new Entity("ofs_workorderincident")
            {
                ["ofs_workorder"] = workOrder.ToEntityReference(),
                ["ofs_incidenttype"] = incidentType,
                ["ofs_isprimary"] = true,
                ["ofs_customerasset"] = workOrder.GetAttributeValue<EntityReference>("ofs_customerasset"),
            };
            var owner = workOrder.GetAttributeValue<EntityReference>("ownerid");
            if (owner != null) incident["ownerid"] = owner;
            _service.Create(incident);
        }

        /// <summary>BL03.3: at most one primary incident per work order.</summary>
        public void ClearOtherPrimaries(Guid workOrderId, Guid primaryIncidentId)
        {
            var query = new QueryExpression("ofs_workorderincident") { ColumnSet = new ColumnSet(false) };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("ofs_isprimary", ConditionOperator.Equal, true);
            query.Criteria.AddCondition("ofs_workorderincidentid", ConditionOperator.NotEqual, primaryIncidentId);
            foreach (var other in _service.RetrieveMultiple(query).Entities)
            {
                _service.UpdateDerived(new Entity("ofs_workorderincident", other.Id) { ["ofs_isprimary"] = false }, _tagged);
            }
        }

        /// <summary>BL03.4: mirror the primary incident onto the work order's primary incident fields.</summary>
        public void MirrorPrimaryOntoWorkOrder(Entity incident)
        {
            var workOrderRef = incident.GetAttributeValue<EntityReference>("ofs_workorder");
            if (workOrderRef == null) return;
            var workOrder = _service.Retrieve("ofs_workorder", workOrderRef.Id, new ColumnSet(
                "ofs_primaryincidenttype", "ofs_primaryincidentdescription", "ofs_primaryincidentestimatedduration", "ofs_customerasset"));
            var update = new Entity("ofs_workorder", workOrderRef.Id);
            Copy(incident, "ofs_incidenttype", workOrder, "ofs_primaryincidenttype", update);
            Copy(incident, "ofs_description", workOrder, "ofs_primaryincidentdescription", update);
            Copy(incident, "ofs_estimatedduration", workOrder, "ofs_primaryincidentestimatedduration", update);
            Copy(incident, "ofs_customerasset", workOrder, "ofs_customerasset", update);
            if (update.Attributes.Count > 0) _service.UpdateDerived(update, _tagged);
        }

        /// <summary>The work order's primary incident fields and the incident columns they mirror (BL03.4, BL03.12).</summary>
        private static readonly (string WorkOrder, string Incident)[] PrimaryFields =
        {
            ("ofs_primaryincidentdescription", "ofs_description"),
            ("ofs_primaryincidentestimatedduration", "ofs_estimatedduration"),
            ("ofs_customerasset", "ofs_customerasset"),
        };

        /// <summary>
        /// BL03.12: Primary Incident Description, Estimated Duration and Customer Asset edited on the
        /// work order reach its primary incident, so the two stay in step, as in Field Service. The
        /// incident's own mirror (BL03.4) then finds nothing to change, and a new duration reaches the
        /// requirement (BL04.2).
        /// </summary>
        public void SyncPrimaryFromWorkOrder(Guid workOrderId, Entity pre, Entity post)
        {
            if (post == null) return;
            var changed = PrimaryFields.Where(f => !RecordState.SameValue(
                pre?.Contains(f.WorkOrder) == true ? pre[f.WorkOrder] : null,
                post.Contains(f.WorkOrder) ? post[f.WorkOrder] : null)).ToList();
            if (changed.Count == 0) return;
            var primary = FindPrimary(workOrderId, PrimaryFields.Select(f => f.Incident).ToArray());
            if (primary == null) return;
            var update = new Entity("ofs_workorderincident", primary.Id);
            foreach (var f in changed)
            {
                var value = post.Contains(f.WorkOrder) ? post[f.WorkOrder] : null;
                if (!RecordState.SameValue(value, primary.Contains(f.Incident) ? primary[f.Incident] : null)) update[f.Incident] = value;
            }
            if (update.Attributes.Count > 0) _service.UpdateDerived(update, _tagged);
        }

        /// <summary>
        /// BL03.13: after the primary incident is deleted or deactivated, the work order's oldest other
        /// active incident becomes primary, and its own post-operation copies it onto the work order
        /// (BL03.3, BL03.4). With no incident left, the work order's primary incident fields are cleared.
        /// </summary>
        public void ReplacePrimary(Guid workOrderId, Guid goneIncidentId)
        {
            if (FindPrimary(workOrderId) != null) return;
            var query = new QueryExpression("ofs_workorderincident") { ColumnSet = new ColumnSet(false), TopCount = 1 };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.Criteria.AddCondition("ofs_workorderincidentid", ConditionOperator.NotEqual, goneIncidentId);
            query.AddOrder("createdon", OrderType.Ascending);
            var next = _service.RetrieveMultiple(query).Entities.FirstOrDefault();
            if (next != null)
            {
                _service.UpdateDerived(new Entity("ofs_workorderincident", next.Id) { ["ofs_isprimary"] = true }, _tagged);
                return;
            }
            var clear = new Entity("ofs_workorder", workOrderId) { ["ofs_primaryincidenttype"] = null };
            foreach (var f in PrimaryFields) clear[f.WorkOrder] = null;
            _service.UpdateDerived(clear, _tagged);
        }

        private static void Copy(Entity from, string fromColumn, Entity current, string toColumn, Entity update)
        {
            var value = from.Contains(fromColumn) ? from[fromColumn] : null;
            var existing = current.Contains(toColumn) ? current[toColumn] : null;
            if (!RecordState.SameValue(value, existing)) update[toColumn] = value;
        }

        /// <summary>
        /// BL03.5–BL03.7: copy the incident type's template lines once, linked to the incident and
        /// its asset. Inactive products and task types are skipped and named in a timeline note.
        /// Lines already copied for the incident are not copied again (retries, offline sync).
        /// An incident generated from an agreement whose items were copied onto the agreement
        /// already has the agreement's lines, so only its characteristics are copied (BL16.9).
        /// </summary>
        public void CopyTemplate(Guid incidentId, ITracingService trace)
        {
            var incident = _service.Retrieve("ofs_workorderincident", incidentId, new ColumnSet(
                "ofs_incidenttype", "ofs_workorder", "ofs_customerasset", "ofs_resourcerequirement", "ofs_agreementbookingincident", "statecode"));
            if (incident.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) return;
            var typeRef = incident.GetAttributeValue<EntityReference>("ofs_incidenttype");
            var workOrderRef = incident.GetAttributeValue<EntityReference>("ofs_workorder");
            if (typeRef == null || workOrderRef == null) return;

            var workOrder = _service.Retrieve("ofs_workorder", workOrderRef.Id, new ColumnSet("ownerid"));
            var owner = workOrder.GetAttributeValue<EntityReference>("ownerid");
            var asset = incident.GetAttributeValue<EntityReference>("ofs_customerasset");
            var skipped = new List<string>();
            var fromAgreement = incident.GetAttributeValue<EntityReference>("ofs_agreementbookingincident");
            var linesOnAgreement = fromAgreement != null && (Retrieve("ofs_agreementbookingincident", fromAgreement.Id, "ofs_incidentitemscopied")?.GetAttributeValue<bool>("ofs_incidentitemscopied") ?? false);

            if (!linesOnAgreement)
            {
                // Products
                var existingProducts = LinesForIncident("ofs_workorderproduct", incidentId, "ofs_product");
                foreach (var t in Template("ofs_incidenttypeproduct", typeRef.Id, "ofs_product", "ofs_unit", "ofs_quantity", "ofs_description", "ofs_lineorder", "ofs_name"))
                {
                    var product = t.GetAttributeValue<EntityReference>("ofs_product");
                    if (product == null || existingProducts.Contains(product.Id)) continue;
                    var p = Retrieve("ofs_product", product.Id, "ofs_name", "ofs_price", "statecode");
                    if (!IsActive(p)) { skipped.Add($"product {p?.GetAttributeValue<string>("ofs_name") ?? product.Name}"); continue; }
                    var line = new Entity("ofs_workorderproduct")
                    {
                        ["ofs_name"] = p.GetAttributeValue<string>("ofs_name"),
                        ["ofs_workorder"] = workOrderRef,
                        ["ofs_product"] = product,
                        ["ofs_unit"] = t.GetAttributeValue<EntityReference>("ofs_unit"),
                        ["ofs_linestatus"] = new OptionSetValue(Choices.LineStatus.Estimated),
                        ["ofs_estimatequantity"] = t.GetAttributeValue<decimal?>("ofs_quantity"),
                        ["ofs_quantity"] = t.GetAttributeValue<decimal?>("ofs_quantity") ?? 1m,
                        ["ofs_unitamount"] = p.GetAttributeValue<Money>("ofs_price"), // BL08.9: the List Price, as on the form
                        ["ofs_description"] = t.GetAttributeValue<string>("ofs_description"),
                        ["ofs_lineorder"] = t.GetAttributeValue<int?>("ofs_lineorder"),
                        ["ofs_workorderincident"] = incident.ToEntityReference(),
                        ["ofs_customerasset"] = asset,
                    };
                    CreateOwned(line, owner);
                    existingProducts.Add(product.Id);
                }

                // Services
                var existingServices = LinesForIncident("ofs_workorderservice", incidentId, "ofs_service");
                foreach (var t in Template("ofs_incidenttypeservice", typeRef.Id, "ofs_service", "ofs_unit", "ofs_duration", "ofs_description", "ofs_lineorder", "ofs_name"))
                {
                    var service = t.GetAttributeValue<EntityReference>("ofs_service");
                    if (service == null || existingServices.Contains(service.Id)) continue;
                    var s = Retrieve("ofs_product", service.Id, "ofs_name", "ofs_price", "statecode");
                    if (!IsActive(s)) { skipped.Add($"service {s?.GetAttributeValue<string>("ofs_name") ?? service.Name}"); continue; }
                    var line = new Entity("ofs_workorderservice")
                    {
                        ["ofs_name"] = s.GetAttributeValue<string>("ofs_name"),
                        ["ofs_workorder"] = workOrderRef,
                        ["ofs_service"] = service,
                        ["ofs_unit"] = t.GetAttributeValue<EntityReference>("ofs_unit"),
                        ["ofs_linestatus"] = new OptionSetValue(Choices.LineStatus.Estimated),
                        ["ofs_estimateduration"] = t.GetAttributeValue<int?>("ofs_duration"),
                        ["ofs_duration"] = t.GetAttributeValue<int?>("ofs_duration"),
                        ["ofs_unitamount"] = s.GetAttributeValue<Money>("ofs_price"), // BL08.9
                        ["ofs_description"] = t.GetAttributeValue<string>("ofs_description"),
                        ["ofs_lineorder"] = t.GetAttributeValue<int?>("ofs_lineorder"),
                        ["ofs_workorderincident"] = incident.ToEntityReference(),
                        ["ofs_customerasset"] = asset,
                    };
                    CreateOwned(line, owner);
                    existingServices.Add(service.Id);
                }

                // Service tasks
                var existingTasks = LinesForIncident("ofs_workorderservicetask", incidentId, "ofs_tasktype");
                foreach (var t in Template("ofs_incidenttypeservicetask", typeRef.Id, "ofs_tasktype", "ofs_estimatedduration", "ofs_description", "ofs_lineorder", "ofs_name", "ofs_inspection"))
                {
                    var taskType = t.GetAttributeValue<EntityReference>("ofs_tasktype");
                    if (taskType == null || existingTasks.Contains(taskType.Id)) continue;
                    var tt = Retrieve("ofs_servicetasktype", taskType.Id, "ofs_name", "ofs_estimatedduration", "ofs_description", "statecode", "ofs_inspection");
                    if (!IsActive(tt)) { skipped.Add($"task type {tt?.GetAttributeValue<string>("ofs_name") ?? taskType.Name}"); continue; }
                    var line = new Entity("ofs_workorderservicetask")
                    {
                        ["ofs_name"] = t.GetAttributeValue<string>("ofs_name") ?? tt.GetAttributeValue<string>("ofs_name"),
                        ["ofs_workorder"] = workOrderRef,
                        ["ofs_tasktype"] = taskType,
                        ["ofs_estimatedduration"] = t.GetAttributeValue<int?>("ofs_estimatedduration") ?? tt.GetAttributeValue<int?>("ofs_estimatedduration"),
                        ["ofs_description"] = t.GetAttributeValue<string>("ofs_description") ?? tt.GetAttributeValue<string>("ofs_description"),
                        ["ofs_lineorder"] = t.GetAttributeValue<int?>("ofs_lineorder"),
                        ["ofs_percentcomplete"] = 0m,
                        ["ofs_workorderincident"] = incident.ToEntityReference(),
                        ["ofs_customerasset"] = asset,
                        // BL17.4: the incident type task's inspection, otherwise the task type's.
                        ["ofs_inspection"] = t.GetAttributeValue<EntityReference>("ofs_inspection") ?? tt.GetAttributeValue<EntityReference>("ofs_inspection"),
                    };
                    CreateOwned(line, owner);
                    existingTasks.Add(taskType.Id);
                }
            }

            // Characteristics, to the incident's requirement (D36).
            var requirementRef = incident.GetAttributeValue<EntityReference>("ofs_resourcerequirement");
            if (requirementRef == null)
            {
                var primary = new Requirements(_service, new Lazy<SchedulingSettings>(() => SchedulingSettings.Load(_service)), _tagged).FindPrimary(workOrderRef.Id);
                requirementRef = primary?.ToEntityReference();
            }
            if (requirementRef != null)
            {
                var existingCharacteristics = LinesForIncident("ofs_requirementcharacteristic", incidentId, "ofs_characteristic");
                foreach (var t in Template("ofs_incidenttypecharacteristic", typeRef.Id, "ofs_characteristic"))
                {
                    var characteristic = t.GetAttributeValue<EntityReference>("ofs_characteristic");
                    if (characteristic == null || existingCharacteristics.Contains(characteristic.Id)) continue;
                    var c = Retrieve("ofs_characteristic", characteristic.Id, "ofs_name");
                    _service.Create(new Entity("ofs_requirementcharacteristic")
                    {
                        ["ofs_name"] = c?.GetAttributeValue<string>("ofs_name"),
                        ["ofs_resourcerequirement"] = requirementRef,
                        ["ofs_characteristic"] = characteristic,
                        ["ofs_workorderincident"] = incident.ToEntityReference(),
                    });
                    existingCharacteristics.Add(characteristic.Id);
                }
            }

            if (skipped.Count > 0)
            {
                _service.Create(new Entity("annotation")
                {
                    ["objectid"] = workOrderRef,
                    ["objecttypecode"] = "ofs_workorder",
                    ["subject"] = "Template lines skipped",
                    ["notetext"] = "These lines from the incident type were not copied because they are inactive: " + string.Join(", ", skipped) + ".",
                });
                trace.Trace("Skipped inactive template lines: {0}", string.Join(", ", skipped));
            }
        }

        private IEnumerable<Entity> Template(string table, Guid incidentTypeId, params string[] columns)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(columns) };
            query.Criteria.AddCondition("ofs_incidenttype", ConditionOperator.Equal, incidentTypeId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            if (columns.Contains("ofs_lineorder")) query.AddOrder("ofs_lineorder", OrderType.Ascending);
            query.AddOrder("createdon", OrderType.Ascending);
            return _service.RetrieveMultiple(query).Entities;
        }

        private HashSet<Guid> LinesForIncident(string table, Guid incidentId, string keyColumn)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(keyColumn) };
            query.Criteria.AddCondition("ofs_workorderincident", ConditionOperator.Equal, incidentId);
            return new HashSet<Guid>(_service.RetrieveMultiple(query).Entities
                .Select(e => e.GetAttributeValue<EntityReference>(keyColumn)).Where(r => r != null).Select(r => r.Id));
        }

        private Entity Retrieve(string table, Guid id, params string[] columns)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(columns), TopCount = 1 };
            query.Criteria.AddCondition(table + "id", ConditionOperator.Equal, id);
            return _service.RetrieveMultiple(query).Entities.FirstOrDefault();
        }

        private static bool IsActive(Entity e) => e != null && e.GetAttributeValue<OptionSetValue>("statecode")?.Value == 0;

        private void CreateOwned(Entity line, EntityReference owner)
        {
            if (owner != null) line["ownerid"] = owner;
            _service.Create(line);
        }
    }
}
