using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>
    /// BL16: agreements. Booking dates from each booking setup's recurrence, the hourly run that
    /// expires agreements, tops up dates and hands due dates over, and the generation of a work
    /// order, its incidents, lines and automatic booking for one booking date. Runs with system
    /// rights (BL16.15); generated rows are owned by the agreement's owner.
    /// </summary>
    public sealed class Agreements
    {
        private readonly IOrganizationService _service;
        private readonly Lazy<SchedulingSettings> _scheduling;
        private readonly bool _tagged;
        private readonly ITracingService _trace;
        private readonly TimeZones _zones;
        private Settings _settings;

        public Agreements(IOrganizationService service, Lazy<SchedulingSettings> scheduling, bool tagged, ITracingService trace)
        {
            _service = service;
            _scheduling = scheduling;
            _tagged = tagged;
            _trace = trace;
            _zones = new TimeZones(service);
        }

        private static readonly string[] AgreementColumns = { "ofs_systemstatus", "ofs_startdate", "ofs_enddate", "ownerid", "ofs_serviceaccount", "ofs_billingaccount", "ofs_agreementrecordgeneration" };
        private static readonly string[] SetupColumns = { "ofs_name", "ofs_agreement", "ofs_recurrencesettings", "ofs_prebookingflexibility", "ofs_postbookingflexibility", "statecode" };
        private static readonly string[] WorkOrderAddress = { "ofs_address1", "ofs_address2", "ofs_address3", "ofs_city", "ofs_stateorprovince", "ofs_postalcode", "ofs_country", "ofs_latitude", "ofs_longitude" };
        private static readonly string[] AccountAddress = { "address1_line1", "address1_line2", "address1_line3", "address1_city", "address1_stateorprovince", "address1_postalcode", "address1_country", "address1_latitude", "address1_longitude" };

        // ---------- Settings ----------

        /// <summary>Field Service Settings' agreement columns (D41), with Microsoft's and the project's defaults when the row or a value is missing.</summary>
        public sealed class Settings
        {
            public int MonthsAhead { get; set; } = 12;
            public int DaysInAdvance { get; set; } = 7;
            public TimeSpan GenerationTime { get; set; } = TimeSpan.Zero;
            public bool AutoGenerateWo { get; set; } = true;
        }

        public Settings Load()
        {
            if (_settings != null) return _settings;
            var query = new QueryExpression("ofs_fieldservicesetting")
            {
                ColumnSet = new ColumnSet("ofs_generatebookingdatesxmonthsinadvance", "ofs_generateagreementwoxdaysinadvance", "ofs_agreementrecordgeneration", "ofs_autogeneratewoforagreementbooking"),
                TopCount = 1,
            };
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.AddOrder("createdon", OrderType.Ascending);
            var row = _service.RetrieveMultiple(query).Entities.FirstOrDefault();
            var s = new Settings();
            if (row != null)
            {
                s.MonthsAhead = row.GetAttributeValue<int?>("ofs_generatebookingdatesxmonthsinadvance") ?? 12;
                s.DaysInAdvance = row.GetAttributeValue<int?>("ofs_generateagreementwoxdaysinadvance") ?? 7;
                s.GenerationTime = row.GetAttributeValue<DateTime?>("ofs_agreementrecordgeneration")?.TimeOfDay ?? TimeSpan.Zero;
                s.AutoGenerateWo = row.GetAttributeValue<bool?>("ofs_autogeneratewoforagreementbooking") ?? true;
            }
            return _settings = s;
        }

        // ---------- Agreement and booking setup changes (BL16.5, BL16.6, BL16.13, BL16.14) ----------

        /// <summary>Reacts to a new agreement or a change of its System Status, Start Date or End Date.</summary>
        public void OnAgreementSaved(Entity pre, Entity post)
        {
            if (post == null) return;
            var before = pre?.GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value;
            var after = post.GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value;
            if (after == before)
            {
                var datesChanged = pre != null
                    && (!RecordState.SameValue(pre.GetAttributeValue<DateTime?>("ofs_startdate"), post.GetAttributeValue<DateTime?>("ofs_startdate"))
                        || !RecordState.SameValue(pre.GetAttributeValue<DateTime?>("ofs_enddate"), post.GetAttributeValue<DateTime?>("ofs_enddate")));
                if (after == Choices.AgreementStatus.Active && datesChanged) Activate(post.Id); // BL16.6
                return;
            }
            switch (after)
            {
                case Choices.AgreementStatus.Active:
                    Activate(post.Id); // BL16.5
                    break;
                case Choices.AgreementStatus.Canceled:
                    CancelActiveDates(post.Id); // BL16.13
                    var today = Today(post.GetAttributeValue<EntityReference>("ownerid"));
                    _service.UpdateDerived(new Entity("ofs_agreement", post.Id) { ["ofs_datecanceled"] = DateOnly(today) }, _tagged);
                    break;
                case Choices.AgreementStatus.Expired:
                    CancelActiveDates(post.Id); // BL16.8 step 1, also when set by hand
                    break;
                case Choices.AgreementStatus.Estimate:
                    if (before != null) RemoveUngeneratedDates("ofs_agreement", post.Id); // BL16.14
                    break;
            }
        }

        /// <summary>BL16.6: a booking setup was created, or its recurrence, flexibility or state changed.</summary>
        public void OnBookingSetupSaved(Guid setupId, Guid agreementId)
        {
            var agreement = _service.Retrieve("ofs_agreement", agreementId, new ColumnSet(AgreementColumns));
            if (agreement.GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value != Choices.AgreementStatus.Active) return;
            RebuildDates(_service.Retrieve("ofs_agreementbookingsetup", setupId, new ColumnSet(SetupColumns)), agreement);
        }

        /// <summary>BL16.5: booking dates without a work order are removed, then made again from the recurrence.</summary>
        private void Activate(Guid agreementId)
        {
            var agreement = _service.Retrieve("ofs_agreement", agreementId, new ColumnSet(AgreementColumns));
            foreach (var setup in Setups(agreementId, activeOnly: false)) RebuildDates(setup, agreement);
        }

        private void RebuildDates(Entity setup, Entity agreement)
        {
            RemoveUngeneratedDates("ofs_bookingsetup", setup.Id);
            if (setup.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) return;
            var owner = agreement.GetAttributeValue<EntityReference>("ownerid");
            var today = Today(owner);
            var start = agreement.GetAttributeValue<DateTime?>("ofs_startdate")?.Date;
            var end = agreement.GetAttributeValue<DateTime?>("ofs_enddate")?.Date;
            if (start == null || end == null) return;
            var from = Max(start.Value, today);
            var to = Min(end.Value, today.AddMonths(Load().MonthsAhead));
            var processed = DatesOf(setup.Id, Choices.BookingDateStatus.Processed);
            CreateDates(setup, agreement, from, to, processed, MaxDatesPerSave);
        }

        /// <summary>Creates the setup's booking dates from its recurrence between two days, at most <paramref name="max"/>, in date order.</summary>
        private int CreateDates(Entity setup, Entity agreement, DateTime from, DateTime to, HashSet<DateTime> skip, int max)
        {
            if (from > to || max <= 0) return 0;
            var recurrence = Recurrence.Parse(setup.GetAttributeValue<string>("ofs_recurrencesettings"));
            if (recurrence == null) return 0;
            var start = agreement.GetAttributeValue<DateTime>("ofs_startdate").Date;
            var end = agreement.GetAttributeValue<DateTime>("ofs_enddate").Date;
            var pre = setup.GetAttributeValue<int?>("ofs_prebookingflexibility") ?? 0;
            var post = setup.GetAttributeValue<int?>("ofs_postbookingflexibility") ?? 0;
            var owner = agreement.GetAttributeValue<EntityReference>("ownerid");
            var created = 0;
            foreach (var day in recurrence.Dates(start, end))
            {
                if (created >= max) break;
                if (day < from || day > to || skip.Contains(day)) continue;
                var date = new Entity("ofs_agreementbookingdate")
                {
                    ["ofs_name"] = $"{setup.GetAttributeValue<string>("ofs_name")} {day:yyyy-MM-dd}",
                    ["ofs_agreement"] = agreement.ToEntityReference(),
                    ["ofs_bookingsetup"] = setup.ToEntityReference(),
                    ["ofs_bookingdate"] = DateOnly(day),
                    ["ofs_earliestdate"] = DateOnly(day.AddDays(-pre)),
                    ["ofs_latestdate"] = DateOnly(day.AddDays(post)),
                    ["ofs_status"] = new OptionSetValue(Choices.BookingDateStatus.Active),
                };
                if (owner != null) date["ownerid"] = owner;
                _service.Create(date);
                created++;
            }
            return created;
        }

        private void CancelActiveDates(Guid agreementId)
        {
            var query = new QueryExpression("ofs_agreementbookingdate") { ColumnSet = new ColumnSet(false) };
            query.Criteria.AddCondition("ofs_agreement", ConditionOperator.Equal, agreementId);
            query.Criteria.AddCondition("ofs_status", ConditionOperator.Equal, Choices.BookingDateStatus.Active);
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Null);
            foreach (var d in All(query))
                _service.Update(new Entity("ofs_agreementbookingdate", d.Id) { ["ofs_status"] = new OptionSetValue(Choices.BookingDateStatus.Canceled) });
        }

        /// <summary>Deletes the Active and Canceled booking dates that have no work order.</summary>
        private void RemoveUngeneratedDates(string parentColumn, Guid parentId)
        {
            var query = new QueryExpression("ofs_agreementbookingdate") { ColumnSet = new ColumnSet(false) };
            query.Criteria.AddCondition(parentColumn, ConditionOperator.Equal, parentId);
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Null);
            query.Criteria.AddCondition("ofs_status", ConditionOperator.NotEqual, Choices.BookingDateStatus.Processed);
            foreach (var d in All(query)) _service.Delete("ofs_agreementbookingdate", d.Id);
        }

        // ---------- The hourly run (BL16.8) ----------

        public sealed class RunResult
        {
            public int AgreementsExpired { get; set; }
            public int DatesCreated { get; set; }
            public int DatesHandedOver { get; set; }
        }

        /// <summary>Hands at most this many dates to background jobs per run; the rest wait an hour.</summary>
        private const int MaxHandOver = 500;

        /// <summary>
        /// At most this many dates per setup are made during a save (activation, a changed setup), so
        /// the save stays quick: about 4 seconds. The hourly run adds the rest up to the horizon.
        /// </summary>
        private const int MaxDatesPerSave = 100;

        /// <summary>At most this many dates are added per hourly run; the rest come the next hour.</summary>
        private const int MaxDatesPerRun = 2000;

        public RunResult Process()
        {
            var result = new RunResult();
            var settings = Load();

            // 1. Expire agreements past their End Date. The status change cancels their Active dates (OnAgreementSaved).
            var active = new QueryExpression("ofs_agreement") { ColumnSet = new ColumnSet(AgreementColumns) };
            active.Criteria.AddCondition("ofs_systemstatus", ConditionOperator.Equal, Choices.AgreementStatus.Active);
            active.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            var agreements = All(active).ToList();
            var running = new Dictionary<Guid, Entity>();
            foreach (var a in agreements)
            {
                var end = a.GetAttributeValue<DateTime?>("ofs_enddate")?.Date;
                if (end != null && end.Value < Today(a.GetAttributeValue<EntityReference>("ownerid")))
                {
                    _service.UpdateDerived(new Entity("ofs_agreement", a.Id) { ["ofs_systemstatus"] = new OptionSetValue(Choices.AgreementStatus.Expired) }, _tagged);
                    result.AgreementsExpired++;
                }
                else running[a.Id] = a;
            }

            // 2. Top up: dates after each active setup's last booking date, up to the horizon.
            if (running.Count > 0)
            {
                var last = LastDatePerSetup();
                foreach (var setup in ActiveSetupsOfActiveAgreements())
                {
                    var agreementRef = setup.GetAttributeValue<EntityReference>("ofs_agreement");
                    if (agreementRef == null || !running.TryGetValue(agreementRef.Id, out var agreement)) continue;
                    var start = agreement.GetAttributeValue<DateTime?>("ofs_startdate")?.Date;
                    var end = agreement.GetAttributeValue<DateTime?>("ofs_enddate")?.Date;
                    if (start == null || end == null) continue;
                    var today = Today(agreement.GetAttributeValue<EntityReference>("ownerid"));
                    var from = Max(start.Value, today);
                    if (last.TryGetValue(setup.Id, out var lastDate)) from = Max(from, lastDate.AddDays(1));
                    var to = Min(end.Value, today.AddMonths(settings.MonthsAhead));
                    result.DatesCreated += CreateDates(setup, agreement, from, to, new HashSet<DateTime>(), MaxDatesPerRun - result.DatesCreated);
                }
            }

            // 3. Hand due dates over to their own background job (Process Started On).
            var nowUtc = DateTime.UtcNow;
            var due = new QueryExpression("ofs_agreementbookingdate") { ColumnSet = new ColumnSet("ofs_bookingdate", "ofs_postponegenerationuntil", "ofs_processstartedon") };
            due.Criteria.AddCondition("ofs_status", ConditionOperator.Equal, Choices.BookingDateStatus.Active);
            due.Criteria.AddCondition("ofs_workorder", ConditionOperator.Null);
            due.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            due.Criteria.AddCondition("ofs_bookingdate", ConditionOperator.OnOrBefore, nowUtc.Date.AddDays(367));
            var handed = new FilterExpression(LogicalOperator.Or);
            handed.AddCondition("ofs_processstartedon", ConditionOperator.Null);
            handed.AddCondition("ofs_processstartedon", ConditionOperator.LessThan, nowUtc.AddHours(-1));
            due.Criteria.AddFilter(handed);
            var setupLink = due.AddLink("ofs_agreementbookingsetup", "ofs_bookingsetup", "ofs_agreementbookingsetupid");
            setupLink.EntityAlias = "s";
            setupLink.Columns = new ColumnSet("ofs_generatewodaysinadvance", "ofs_postponegenerationuntil");
            setupLink.LinkCriteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            setupLink.LinkCriteria.AddCondition("ofs_autogeneratewo", ConditionOperator.Equal, true);
            var agreementLink = due.AddLink("ofs_agreement", "ofs_agreement", "ofs_agreementid");
            agreementLink.EntityAlias = "a";
            agreementLink.Columns = new ColumnSet("ownerid", "ofs_agreementrecordgeneration");
            agreementLink.LinkCriteria.AddCondition("ofs_systemstatus", ConditionOperator.Equal, Choices.AgreementStatus.Active);
            due.AddOrder("ofs_bookingdate", OrderType.Ascending);

            foreach (var d in All(due))
            {
                if (result.DatesHandedOver >= MaxHandOver) break;
                var owner = Aliased<EntityReference>(d, "a.ownerid");
                var zone = _zones.OwnerZone(owner);
                var now = _zones.LocalNow(zone);
                var today = now.Date;
                var days = Aliased<int?>(d, "s.ofs_generatewodaysinadvance") ?? settings.DaysInAdvance;
                var bookingDate = d.GetAttributeValue<DateTime>("ofs_bookingdate").Date;
                if (bookingDate.AddDays(-days) > today) continue;
                var time = Aliased<DateTime?>(d, "a.ofs_agreementrecordgeneration")?.TimeOfDay ?? settings.GenerationTime;
                if (now.TimeOfDay < time) continue;
                var postponed = d.GetAttributeValue<DateTime?>("ofs_postponegenerationuntil")?.Date;
                var setupPostponed = Aliased<DateTime?>(d, "s.ofs_postponegenerationuntil")?.Date;
                if ((postponed != null && postponed.Value > today) || (setupPostponed != null && setupPostponed.Value > today)) continue;
                _service.Update(new Entity("ofs_agreementbookingdate", d.Id) { ["ofs_processstartedon"] = nowUtc });
                result.DatesHandedOver++;
            }
            _trace?.Trace("Agreements: {0} expired, {1} booking dates created, {2} handed over.", result.AgreementsExpired, result.DatesCreated, result.DatesHandedOver);
            return result;
        }

        // ---------- Generating a work order (BL16.9–BL16.12) ----------

        /// <summary>
        /// Generates the work order of one booking date. By hand (BL16.11) a date that can't be
        /// generated gives a message; in the background it is skipped. Returns the work order.
        /// </summary>
        public Guid? GenerateWorkOrder(Guid bookingDateId, bool byHand)
        {
            var date = _service.Retrieve("ofs_agreementbookingdate", bookingDateId, new ColumnSet(
                "ofs_status", "ofs_workorder", "ofs_bookingdate", "ofs_earliestdate", "ofs_latestdate", "ofs_bookingsetup", "ofs_agreement", "statecode"));
            var existing = date.GetAttributeValue<EntityReference>("ofs_workorder");
            if (existing != null) return existing.Id;
            if (date.GetAttributeValue<OptionSetValue>("ofs_status")?.Value != Choices.BookingDateStatus.Active || date.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0)
                return Stop(byHand, "This booking date is canceled, so no work order is generated for it.");

            var agreement = _service.Retrieve("ofs_agreement", date.GetAttributeValue<EntityReference>("ofs_agreement").Id, new ColumnSet(AgreementColumns));
            if (agreement.GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value != Choices.AgreementStatus.Active)
                return Stop(byHand, "Work orders are generated only for Active agreements (BL16.11).");
            var setup = _service.Retrieve("ofs_agreementbookingsetup", date.GetAttributeValue<EntityReference>("ofs_bookingsetup").Id, new ColumnSet(
                "ofs_workordertype", "ofs_priority", "ofs_workordersummary", "ofs_worklocation", "ofs_autogeneratebooking",
                "ofs_preferredresource", "ofs_preferredstarttime", "ofs_estimatedduration", "statecode"));
            var owner = agreement.GetAttributeValue<EntityReference>("ownerid");
            if (owner?.LogicalName == "systemuser" && _service.Retrieve("systemuser", owner.Id, new ColumnSet("isdisabled")).GetAttributeValue<bool>("isdisabled"))
                return Stop(byHand, "The agreement's owner is a disabled user, who can't own the work order. Assign the agreement to someone else (BL16.15).");

            // BL16.12: claim the date first. A second job or click that read it at the same time fails the row version check.
            var claim = new Entity("ofs_agreementbookingdate", date.Id) { RowVersion = date.RowVersion, ["ofs_status"] = new OptionSetValue(Choices.BookingDateStatus.Processed) };
            _service.Execute(new UpdateRequest { Target = claim, ConcurrencyBehavior = string.IsNullOrEmpty(date.RowVersion) ? ConcurrencyBehavior.Default : ConcurrencyBehavior.IfRowVersionMatches });

            var bookingDate = date.GetAttributeValue<DateTime>("ofs_bookingdate").Date;
            var incidents = Children("ofs_agreementbookingincident", setup.Id,
                "ofs_name", "ofs_incidenttype", "ofs_description", "ofs_estimatedduration", "ofs_customerasset", "ofs_functionallocation");
            var location = incidents.Select(i => i.GetAttributeValue<EntityReference>("ofs_functionallocation")).FirstOrDefault(l => l != null);
            var serviceAccount = agreement.GetAttributeValue<EntityReference>("ofs_serviceaccount");

            var workOrder = new Entity("ofs_workorder")
            {
                ["ofs_workordertype"] = setup.GetAttributeValue<EntityReference>("ofs_workordertype"),
                ["ofs_priority"] = setup.GetAttributeValue<EntityReference>("ofs_priority"),
                ["ofs_workordersummary"] = setup.GetAttributeValue<string>("ofs_workordersummary"),
                ["ofs_serviceaccount"] = serviceAccount,
                ["ofs_billingaccount"] = agreement.GetAttributeValue<EntityReference>("ofs_billingaccount"),
                ["ofs_agreement"] = agreement.ToEntityReference(),
                ["ofs_functionallocation"] = location,
            };
            CopyAddress(workOrder, location, serviceAccount);
            if (owner != null) workOrder["ownerid"] = owner;
            var workOrderId = _service.Create(workOrder);
            var workOrderRef = new EntityReference("ofs_workorder", workOrderId);

            // Incidents, in the order they were added; the first becomes primary (BL03.3, BL03.4).
            var incidentMap = new Dictionary<Guid, EntityReference>();
            foreach (var i in incidents)
            {
                var incident = new Entity("ofs_workorderincident")
                {
                    ["ofs_workorder"] = workOrderRef,
                    ["ofs_incidenttype"] = i.GetAttributeValue<EntityReference>("ofs_incidenttype"),
                    ["ofs_name"] = i.GetAttributeValue<string>("ofs_name"),
                    ["ofs_description"] = i.GetAttributeValue<string>("ofs_description"),
                    ["ofs_estimatedduration"] = i.GetAttributeValue<int?>("ofs_estimatedduration"),
                    ["ofs_customerasset"] = i.GetAttributeValue<EntityReference>("ofs_customerasset"),
                    ["ofs_functionallocation"] = i.GetAttributeValue<EntityReference>("ofs_functionallocation"),
                    ["ofs_agreementbookingincident"] = i.ToEntityReference(),
                };
                if (owner != null) incident["ownerid"] = owner;
                incidentMap[i.Id] = new EntityReference("ofs_workorderincident", _service.Create(incident));
            }
            EntityReference IncidentFor(Entity line)
            {
                var source = line.GetAttributeValue<EntityReference>("ofs_agreementbookingincident");
                return source != null && incidentMap.TryGetValue(source.Id, out var r) ? r : null;
            }

            // Lines, as Estimated, linked to their incident and back to the agreement line.
            foreach (var p in Children("ofs_agreementbookingproduct", setup.Id, "ofs_name", "ofs_product", "ofs_unit", "ofs_quantity", "ofs_qtytobill", "ofs_unitamount", "ofs_customerasset", "ofs_lineorder", "ofs_agreementbookingincident"))
            {
                var quantity = p.GetAttributeValue<decimal?>("ofs_quantity") ?? 1m;
                var line = new Entity("ofs_workorderproduct")
                {
                    ["ofs_name"] = p.GetAttributeValue<string>("ofs_name") ?? NameOf("ofs_product", p.GetAttributeValue<EntityReference>("ofs_product")),
                    ["ofs_workorder"] = workOrderRef,
                    ["ofs_product"] = p.GetAttributeValue<EntityReference>("ofs_product"),
                    ["ofs_unit"] = p.GetAttributeValue<EntityReference>("ofs_unit"),
                    ["ofs_linestatus"] = new OptionSetValue(Choices.LineStatus.Estimated),
                    ["ofs_estimatequantity"] = quantity,
                    ["ofs_quantity"] = quantity,
                    ["ofs_qtytobill"] = p.GetAttributeValue<decimal?>("ofs_qtytobill"),
                    ["ofs_unitamount"] = p.GetAttributeValue<Money>("ofs_unitamount"),
                    ["ofs_customerasset"] = p.GetAttributeValue<EntityReference>("ofs_customerasset"),
                    ["ofs_lineorder"] = p.GetAttributeValue<int?>("ofs_lineorder"),
                    ["ofs_workorderincident"] = IncidentFor(p),
                    ["ofs_agreementbookingproduct"] = p.ToEntityReference(),
                };
                if (owner != null) line["ownerid"] = owner;
                _service.Create(line);
            }
            foreach (var s in Children("ofs_agreementbookingservice", setup.Id, "ofs_name", "ofs_service", "ofs_unit", "ofs_duration", "ofs_durationtobill", "ofs_unitamount", "ofs_customerasset", "ofs_lineorder", "ofs_agreementbookingincident"))
            {
                var line = new Entity("ofs_workorderservice")
                {
                    ["ofs_name"] = s.GetAttributeValue<string>("ofs_name") ?? NameOf("ofs_product", s.GetAttributeValue<EntityReference>("ofs_service")),
                    ["ofs_workorder"] = workOrderRef,
                    ["ofs_service"] = s.GetAttributeValue<EntityReference>("ofs_service"),
                    ["ofs_unit"] = s.GetAttributeValue<EntityReference>("ofs_unit"),
                    ["ofs_linestatus"] = new OptionSetValue(Choices.LineStatus.Estimated),
                    ["ofs_estimateduration"] = s.GetAttributeValue<int?>("ofs_duration"),
                    ["ofs_duration"] = s.GetAttributeValue<int?>("ofs_duration"),
                    ["ofs_durationtobill"] = s.GetAttributeValue<int?>("ofs_durationtobill"),
                    ["ofs_unitamount"] = s.GetAttributeValue<Money>("ofs_unitamount"),
                    ["ofs_customerasset"] = s.GetAttributeValue<EntityReference>("ofs_customerasset"),
                    ["ofs_lineorder"] = s.GetAttributeValue<int?>("ofs_lineorder"),
                    ["ofs_workorderincident"] = IncidentFor(s),
                    ["ofs_agreementbookingservice"] = s.ToEntityReference(),
                };
                if (owner != null) line["ownerid"] = owner;
                _service.Create(line);
            }
            foreach (var t in Children("ofs_agreementbookingservicetask", setup.Id, "ofs_name", "ofs_tasktype", "ofs_description", "ofs_estimatedduration", "ofs_customerasset", "ofs_lineorder", "ofs_agreementbookingincident", "ofs_inspection"))
            {
                var taskTypeRef = t.GetAttributeValue<EntityReference>("ofs_tasktype");
                var line = new Entity("ofs_workorderservicetask")
                {
                    ["ofs_name"] = t.GetAttributeValue<string>("ofs_name") ?? NameOf("ofs_servicetasktype", t.GetAttributeValue<EntityReference>("ofs_tasktype")),
                    ["ofs_workorder"] = workOrderRef,
                    ["ofs_tasktype"] = t.GetAttributeValue<EntityReference>("ofs_tasktype"),
                    ["ofs_description"] = t.GetAttributeValue<string>("ofs_description"),
                    ["ofs_estimatedduration"] = t.GetAttributeValue<int?>("ofs_estimatedduration"),
                    ["ofs_percentcomplete"] = 0m,
                    ["ofs_customerasset"] = t.GetAttributeValue<EntityReference>("ofs_customerasset"),
                    ["ofs_lineorder"] = t.GetAttributeValue<int?>("ofs_lineorder"),
                    ["ofs_workorderincident"] = IncidentFor(t),
                    ["ofs_agreementbookingservicetask"] = t.ToEntityReference(),
                    // BL17.4: the agreement task's inspection, otherwise the task type's.
                    ["ofs_inspection"] = t.GetAttributeValue<EntityReference>("ofs_inspection")
                        ?? (taskTypeRef == null ? null : _service.Retrieve("ofs_servicetasktype", taskTypeRef.Id, new ColumnSet("ofs_inspection")).GetAttributeValue<EntityReference>("ofs_inspection")),
                };
                if (owner != null) line["ownerid"] = owner;
                _service.Create(line);
            }

            // The primary requirement (BL04.1): the visit's window and work location.
            var requirement = new Requirements(_service, _scheduling, _tagged).FindPrimary(workOrderId, "ofs_duration");
            if (requirement != null)
            {
                _service.Update(new Entity("ofs_resourcerequirement", requirement.Id)
                {
                    ["ofs_fromdate"] = DateOnly(date.GetAttributeValue<DateTime?>("ofs_earliestdate")?.Date ?? bookingDate),
                    ["ofs_todate"] = DateOnly(date.GetAttributeValue<DateTime?>("ofs_latestdate")?.Date ?? bookingDate),
                    ["ofs_worklocation"] = setup.GetAttributeValue<OptionSetValue>("ofs_worklocation"),
                });
            }

            var done = new Entity("ofs_agreementbookingdate", date.Id) { ["ofs_workorder"] = workOrderRef };

            // BL16.10: the automatic booking, whatever else the resource has.
            var resource = setup.GetAttributeValue<EntityReference>("ofs_preferredresource");
            var startTime = setup.GetAttributeValue<DateTime?>("ofs_preferredstarttime");
            if (setup.GetAttributeValue<bool>("ofs_autogeneratebooking") && resource != null && startTime != null && requirement != null)
            {
                var resourceZone = _service.Retrieve("ofs_bookableresource", resource.Id, new ColumnSet("ofs_timezone")).GetAttributeValue<int?>("ofs_timezone");
                var zone = resourceZone ?? _zones.OwnerZone(owner);
                var start = _zones.ToUtc(bookingDate + startTime.Value.TimeOfDay, zone);
                var minutes = setup.GetAttributeValue<int?>("ofs_estimatedduration")
                    ?? _service.Retrieve("ofs_resourcerequirement", requirement.Id, new ColumnSet("ofs_duration")).GetAttributeValue<int?>("ofs_duration")
                    ?? _scheduling.Value.DefaultBookingDuration
                    ?? 60;
                var booking = new Entity("ofs_bookableresourcebooking")
                {
                    ["ofs_resourcerequirement"] = requirement.ToEntityReference(),
                    ["ofs_resource"] = resource,
                    ["ofs_starttime"] = start,
                    ["ofs_endtime"] = start.AddMinutes(Math.Max(1, minutes)),
                    ["ofs_plannedby"] = new OptionSetValue(Choices.PlannedBy.Agreement), // BL21.8
                };
                if (owner != null) booking["ownerid"] = owner;
                _service.Create(booking);
                done["ofs_resource"] = resource;
            }
            else if (setup.GetAttributeValue<bool>("ofs_autogeneratebooking") && resource != null && startTime == null && requirement != null)
            {
                // BL21.2 (D52): no start time, so the preferred resource gets the job within the visit's window
                // and picks the time; Assigned On is set by the requirement's own plugin.
                _service.Update(new Entity("ofs_resourcerequirement", requirement.Id) { ["ofs_assignedto"] = resource });
                done["ofs_resource"] = resource;
            }
            _service.Update(done);
            return workOrderId;
        }

        private static Guid? Stop(bool byHand, string message)
        {
            if (byHand) throw new InvalidPluginExecutionException(message);
            return null;
        }

        /// <summary>BL02.1–BL02.2: the address from the functional location, otherwise the service account, all parts from one source.</summary>
        private void CopyAddress(Entity workOrder, EntityReference location, EntityReference account)
        {
            if (location != null && CopyFrom(workOrder, _service.Retrieve("ofs_functionallocation", location.Id, new ColumnSet(WorkOrderAddress)), WorkOrderAddress)) return;
            if (account != null) CopyFrom(workOrder, _service.Retrieve("account", account.Id, new ColumnSet(AccountAddress)), AccountAddress);
        }

        private static bool CopyFrom(Entity workOrder, Entity source, string[] columns)
        {
            object V(int i) => source.Contains(columns[i]) ? source[columns[i]] : null;
            bool Has(int i) => V(i) is string s ? !string.IsNullOrWhiteSpace(s) : V(i) != null;
            if (!(Has(0) || Has(3) || Has(5) || (Has(7) && Has(8)))) return false;
            for (var i = 0; i < columns.Length; i++) workOrder[WorkOrderAddress[i]] = V(i);
            return true;
        }

        // ---------- Incidents added to a booking setup (BL16.4) ----------

        /// <summary>Copies the incident type's lines onto the agreement once, when the type says so.</summary>
        public void CopyIncidentItems(Guid incidentId)
        {
            var incident = _service.Retrieve("ofs_agreementbookingincident", incidentId, new ColumnSet(
                "ofs_incidenttype", "ofs_agreement", "ofs_agreementbookingsetup", "ofs_customerasset", "ofs_incidentitemscopied", "ownerid", "statecode"));
            if (incident.GetAttributeValue<bool>("ofs_incidentitemscopied") || incident.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) return;
            var typeRef = incident.GetAttributeValue<EntityReference>("ofs_incidenttype");
            if (typeRef == null) return;
            if (!_service.Retrieve("ofs_incidenttype", typeRef.Id, new ColumnSet("ofs_copyincidentitemstoagreement")).GetAttributeValue<bool>("ofs_copyincidentitemstoagreement")) return;

            var common = new Dictionary<string, object>
            {
                ["ofs_agreement"] = incident.GetAttributeValue<EntityReference>("ofs_agreement"),
                ["ofs_agreementbookingsetup"] = incident.GetAttributeValue<EntityReference>("ofs_agreementbookingsetup"),
                ["ofs_agreementbookingincident"] = incident.ToEntityReference(),
                ["ofs_customerasset"] = incident.GetAttributeValue<EntityReference>("ofs_customerasset"),
                ["ofs_iscopied"] = true,
                ["ownerid"] = incident.GetAttributeValue<EntityReference>("ownerid"),
            };
            Entity New(string table)
            {
                var e = new Entity(table);
                foreach (var kv in common) if (kv.Value != null) e[kv.Key] = kv.Value;
                return e;
            }

            foreach (var t in Template("ofs_incidenttypeproduct", typeRef.Id, "ofs_product", "ofs_unit", "ofs_quantity", "ofs_lineorder"))
            {
                var product = t.GetAttributeValue<EntityReference>("ofs_product");
                var p = product == null ? null : _service.Retrieve("ofs_product", product.Id, new ColumnSet("ofs_name", "ofs_price", "statecode"));
                if (p == null || p.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) continue;
                var line = New("ofs_agreementbookingproduct");
                line["ofs_name"] = p.GetAttributeValue<string>("ofs_name");
                line["ofs_product"] = product;
                line["ofs_unit"] = t.GetAttributeValue<EntityReference>("ofs_unit");
                line["ofs_quantity"] = t.GetAttributeValue<decimal?>("ofs_quantity") ?? 1m;
                line["ofs_unitamount"] = p.GetAttributeValue<Money>("ofs_price");
                line["ofs_lineorder"] = t.GetAttributeValue<int?>("ofs_lineorder");
                _service.Create(line);
            }
            foreach (var t in Template("ofs_incidenttypeservice", typeRef.Id, "ofs_service", "ofs_unit", "ofs_duration", "ofs_lineorder"))
            {
                var service = t.GetAttributeValue<EntityReference>("ofs_service");
                var s = service == null ? null : _service.Retrieve("ofs_product", service.Id, new ColumnSet("ofs_name", "ofs_price", "statecode"));
                if (s == null || s.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) continue;
                var line = New("ofs_agreementbookingservice");
                line["ofs_name"] = s.GetAttributeValue<string>("ofs_name");
                line["ofs_service"] = service;
                line["ofs_unit"] = t.GetAttributeValue<EntityReference>("ofs_unit");
                line["ofs_duration"] = t.GetAttributeValue<int?>("ofs_duration");
                line["ofs_unitamount"] = s.GetAttributeValue<Money>("ofs_price");
                line["ofs_lineorder"] = t.GetAttributeValue<int?>("ofs_lineorder");
                _service.Create(line);
            }
            foreach (var t in Template("ofs_incidenttypeservicetask", typeRef.Id, "ofs_name", "ofs_tasktype", "ofs_estimatedduration", "ofs_description", "ofs_lineorder", "ofs_inspection"))
            {
                var taskType = t.GetAttributeValue<EntityReference>("ofs_tasktype");
                var tt = taskType == null ? null : _service.Retrieve("ofs_servicetasktype", taskType.Id, new ColumnSet("ofs_name", "ofs_estimatedduration", "ofs_description", "statecode", "ofs_inspection"));
                if (tt == null || tt.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) continue;
                var line = New("ofs_agreementbookingservicetask");
                line["ofs_name"] = t.GetAttributeValue<string>("ofs_name") ?? tt.GetAttributeValue<string>("ofs_name");
                line["ofs_tasktype"] = taskType;
                line["ofs_estimatedduration"] = t.GetAttributeValue<int?>("ofs_estimatedduration") ?? tt.GetAttributeValue<int?>("ofs_estimatedduration");
                line["ofs_description"] = t.GetAttributeValue<string>("ofs_description") ?? tt.GetAttributeValue<string>("ofs_description");
                line["ofs_lineorder"] = t.GetAttributeValue<int?>("ofs_lineorder");
                line["ofs_inspection"] = t.GetAttributeValue<EntityReference>("ofs_inspection") ?? tt.GetAttributeValue<EntityReference>("ofs_inspection"); // BL17.4
                _service.Create(line);
            }
            _service.Update(new Entity("ofs_agreementbookingincident", incidentId) { ["ofs_incidentitemscopied"] = true });
        }

        // ---------- Queries and helpers ----------

        private DateTime Today(EntityReference owner) => _zones.LocalNow(_zones.OwnerZone(owner)).Date;

        /// <summary>A date for a date-only column: midnight, with no time zone.</summary>
        private static DateTime DateOnly(DateTime day) => DateTime.SpecifyKind(day.Date, DateTimeKind.Unspecified);

        private static DateTime Max(DateTime a, DateTime b) => a > b ? a : b;
        private static DateTime Min(DateTime a, DateTime b) => a < b ? a : b;

        private static T Aliased<T>(Entity e, string name)
            => e.Contains(name) && e[name] is AliasedValue a && a.Value is T v ? v : default;

        private IEnumerable<Entity> Setups(Guid agreementId, bool activeOnly)
        {
            var query = new QueryExpression("ofs_agreementbookingsetup") { ColumnSet = new ColumnSet(SetupColumns) };
            query.Criteria.AddCondition("ofs_agreement", ConditionOperator.Equal, agreementId);
            if (activeOnly) query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            return All(query);
        }

        private IEnumerable<Entity> ActiveSetupsOfActiveAgreements()
        {
            var query = new QueryExpression("ofs_agreementbookingsetup") { ColumnSet = new ColumnSet(SetupColumns) };
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            var link = query.AddLink("ofs_agreement", "ofs_agreement", "ofs_agreementid");
            link.LinkCriteria.AddCondition("ofs_systemstatus", ConditionOperator.Equal, Choices.AgreementStatus.Active);
            return All(query);
        }

        /// <summary>Each booking setup's last booking date, in any status, of Active agreements.</summary>
        private Dictionary<Guid, DateTime> LastDatePerSetup()
        {
            var fetch = $@"<fetch aggregate='true'>
  <entity name='ofs_agreementbookingdate'>
    <attribute name='ofs_bookingsetup' alias='setup' groupby='true' />
    <attribute name='ofs_bookingdate' alias='last' aggregate='max' />
    <link-entity name='ofs_agreement' from='ofs_agreementid' to='ofs_agreement'>
      <filter><condition attribute='ofs_systemstatus' operator='eq' value='{Choices.AgreementStatus.Active}' /></filter>
    </link-entity>
  </entity>
</fetch>";
            var result = new Dictionary<Guid, DateTime>();
            foreach (var row in _service.RetrieveMultiple(new FetchExpression(fetch)).Entities)
            {
                var setup = Aliased<EntityReference>(row, "setup");
                var last = Aliased<DateTime?>(row, "last");
                if (setup != null && last != null) result[setup.Id] = last.Value.Date;
            }
            return result;
        }

        private HashSet<DateTime> DatesOf(Guid setupId, int status)
        {
            var query = new QueryExpression("ofs_agreementbookingdate") { ColumnSet = new ColumnSet("ofs_bookingdate") };
            query.Criteria.AddCondition("ofs_bookingsetup", ConditionOperator.Equal, setupId);
            query.Criteria.AddCondition("ofs_status", ConditionOperator.Equal, status);
            return new HashSet<DateTime>(All(query).Select(d => d.GetAttributeValue<DateTime>("ofs_bookingdate").Date));
        }

        /// <summary>The active incidents or lines of a booking setup, in line order, then the order they were added.</summary>
        private List<Entity> Children(string table, Guid setupId, params string[] columns)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(columns) };
            query.Criteria.AddCondition("ofs_agreementbookingsetup", ConditionOperator.Equal, setupId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            if (columns.Contains("ofs_lineorder")) query.AddOrder("ofs_lineorder", OrderType.Ascending);
            query.AddOrder("createdon", OrderType.Ascending);
            return All(query).ToList();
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

        private readonly Dictionary<Guid, string> _names = new Dictionary<Guid, string>();
        private string NameOf(string table, EntityReference reference)
        {
            if (reference == null) return null;
            if (!_names.TryGetValue(reference.Id, out var name))
                _names[reference.Id] = name = _service.Retrieve(table, reference.Id, new ColumnSet("ofs_name")).GetAttributeValue<string>("ofs_name");
            return name;
        }

        /// <summary>All rows of a query, page by page.</summary>
        private IEnumerable<Entity> All(QueryExpression query)
        {
            query.PageInfo = new PagingInfo { Count = 5000, PageNumber = 1 };
            while (true)
            {
                var page = _service.RetrieveMultiple(query);
                foreach (var e in page.Entities) yield return e;
                if (!page.MoreRecords) yield break;
                query.PageInfo.PageNumber++;
                query.PageInfo.PagingCookie = page.PagingCookie;
            }
        }
    }
}
