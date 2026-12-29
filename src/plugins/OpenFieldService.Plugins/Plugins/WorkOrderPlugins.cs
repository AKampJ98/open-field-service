using System;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Work order, before an update (pre-operation): status changes made by hand.
    /// BL14.5 posted is final · BL14.1 posting · BL07.1 cancel check · BL07.2 closed by/on ·
    /// BL07.4 completed on · BL07.5 reopen.
    /// </summary>
    public class WorkOrderPreUpdate : OfsPlugin
    {
        public WorkOrderPreUpdate(string unsecure, string secure) : base(typeof(WorkOrderPreUpdate)) { }

        protected override void Execute(Run run)
        {
            var state = run.Context.State();
            if (!state.Changes("ofs_systemstatus")) return;
            var before = state.ChoiceBefore("ofs_systemstatus");
            var after = state.Choice("ofs_systemstatus");
            var target = state.Target;

            if (before == Choices.SystemStatus.Posted)
                throw new InvalidPluginExecutionException("This work order is posted. A posted work order can't change status (BL14.5).");

            if (after == Choices.SystemStatus.Posted)
            {
                if (before != Choices.SystemStatus.Completed)
                    throw new InvalidPluginExecutionException("Only a completed work order can be posted (BL14.1).");
                target["ofs_closedby"] = new EntityReference("systemuser", run.Context.UserId);
                target["ofs_timeclosed"] = DateTime.UtcNow;
                return;
            }

            if (run.Context.IsDerived()) return; // status set by Open Field Service itself (BL06)

            if (after == Choices.SystemStatus.Canceled)
            {
                if (HasBookingInProgress(run, state.Id))
                    throw new InvalidPluginExecutionException("A booking on this work order is in progress. Finish or cancel it before canceling the work order (BL07.1).");
                target["ofs_closedby"] = new EntityReference("systemuser", run.Context.UserId);
                target["ofs_timeclosed"] = DateTime.UtcNow;
                return;
            }

            if ((before == Choices.SystemStatus.Completed || before == Choices.SystemStatus.Canceled) && after != Choices.SystemStatus.Completed)
            {
                // BL07.5: reopening goes to Unscheduled; bookings decide the rest at the next change.
                target["ofs_systemstatus"] = new OptionSetValue(Choices.SystemStatus.Unscheduled);
                target["ofs_closedby"] = null;
                target["ofs_timeclosed"] = null;
                return;
            }

            if (after == Choices.SystemStatus.Completed)
            {
                target["ofs_completedon"] = DateTime.UtcNow; // BL07.4
            }
        }

        private static bool HasBookingInProgress(Run run, Guid workOrderId)
        {
            var query = new QueryExpression("ofs_bookableresourcebooking") { ColumnSet = new ColumnSet("ofs_bookingstatus") };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            foreach (var b in run.System.RetrieveMultiple(query).Entities)
            {
                if (run.Statuses.Get(b.GetAttributeValue<EntityReference>("ofs_bookingstatus")).IsInProgress) return true;
            }
            return false;
        }
    }

    /// <summary>
    /// Work order, before it is created or before its Postal Code or Service Account changes
    /// (pre-operation): BL18.2 the Service Territory, from the postal code, otherwise the service
    /// account. A save that sets Service Territory itself keeps that value; when neither source
    /// gives a territory, it stays as it is.
    /// </summary>
    public class WorkOrderTerritory : OfsPlugin
    {
        public WorkOrderTerritory(string unsecure, string secure) : base(typeof(WorkOrderTerritory)) { }

        protected override void Execute(Run run)
        {
            var state = run.Context.State();
            var target = state.Target;
            if (target == null || target.Contains("ofs_serviceterritory")) return;
            var isCreate = run.Context.MessageName == "Create";
            if (!isCreate && !state.Changes("ofs_postalcode") && !state.Changes("ofs_serviceaccount")) return;
            var territory = new Territories(run.System).For(state.Get<string>("ofs_postalcode"), state.Get<string>("ofs_country"), state.Get<EntityReference>("ofs_serviceaccount"));
            if (territory != null) target["ofs_serviceterritory"] = territory;
        }
    }

    /// <summary>
    /// Work order, after it is created (post-operation, synchronous).
    /// BL01.7 / BL04.1 the primary requirement · BL03.1 the primary incident · BL22.6 the case's assets.
    /// </summary>
    public class WorkOrderPostCreate : OfsPlugin
    {
        public WorkOrderPostCreate(string unsecure, string secure) : base(typeof(WorkOrderPostCreate)) { }

        protected override void Execute(Run run)
        {
            var id = run.Context.PrimaryEntityId;
            var workOrder = run.System.Retrieve("ofs_workorder", id, new ColumnSet("ofs_name", "ofs_priority", "ownerid", "ofs_primaryincidenttype", "ofs_customerasset", "ofs_serviceterritory", "ofs_servicerequest"));
            run.Requirements.EnsurePrimary(workOrder);
            run.Incidents.EnsurePrimaryIncident(workOrder, workOrder.GetAttributeValue<EntityReference>("ofs_primaryincidenttype"));
            if (workOrder.GetAttributeValue<EntityReference>("ofs_servicerequest") != null)
            {
                var made = new Cases(run.System, run.Tagged, run.Local.TracingService).CopyAssetsToWorkOrder(workOrder);
                run.Trace("{0} case assets added as work order incidents.", made);
            }
        }
    }

    /// <summary>
    /// Work order, after an update (post-operation, synchronous).
    /// BL07.1 cancel scheduled bookings · BL04.6 · BL07.4 complete open bookings · BL04.10 ·
    /// BL04.7 · BL14.2–BL14.3 invoice basis · BL01.8 / BL04.2 priority · BL03.1–BL03.2 · BL03.12.
    /// </summary>
    public class WorkOrderPostUpdate : OfsPlugin
    {
        public WorkOrderPostUpdate(string unsecure, string secure) : base(typeof(WorkOrderPostUpdate)) { }

        protected override void Execute(Run run)
        {
            var pre = run.Context.PreImage();
            var post = run.Context.PostImage();
            var before = pre?.GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value;
            var after = post?.GetAttributeValue<OptionSetValue>("ofs_systemstatus")?.Value;
            var derived = run.Context.IsDerived();
            var id = run.Context.PrimaryEntityId;

            if (before != after)
            {
                if (after == Choices.SystemStatus.Canceled)
                {
                    if (!derived) ChangeBookings(run, id, s => s.IsScheduled, run.Settings.Value.BookingCanceledStatus); // BL07.1
                    run.Requirements.SetStatusForWorkOrder(id, run.Settings.Value.RequirementCanceledStatus);      // BL04.6
                }
                else if (after == Choices.SystemStatus.Completed)
                {
                    if (!derived) ChangeBookings(run, id, s => !s.IsDone, run.Settings.Value.BookingCompletedStatus); // BL07.4
                    run.Requirements.SetStatusForWorkOrder(id, run.Settings.Value.RequirementCompletedStatus);         // BL04.10
                }
                else if (after == Choices.SystemStatus.Posted)
                {
                    new Invoices(run.User, run.System).CreateForWorkOrder(id, run.Context.UserId); // BL14.2–BL14.3
                }
                else if (!derived && (before == Choices.SystemStatus.Completed || before == Choices.SystemStatus.Canceled))
                {
                    run.Requirements.SetStatusForWorkOrder(id, run.Settings.Value.RequirementActiveStatus); // BL04.7
                }
            }

            var priorityBefore = pre?.GetAttributeValue<EntityReference>("ofs_priority");
            var priorityAfter = post?.GetAttributeValue<EntityReference>("ofs_priority");
            if (!RecordState.SameValue(priorityBefore, priorityAfter)) run.Requirements.SetPriority(id, priorityAfter);

            var territoryBefore = pre?.GetAttributeValue<EntityReference>("ofs_serviceterritory");
            var territoryAfter = post?.GetAttributeValue<EntityReference>("ofs_serviceterritory");
            if (!RecordState.SameValue(territoryBefore, territoryAfter)) run.Requirements.SetTerritory(id, territoryAfter); // BL18.3

            var typeBefore = pre?.GetAttributeValue<EntityReference>("ofs_primaryincidenttype");
            var typeAfter = post?.GetAttributeValue<EntityReference>("ofs_primaryincidenttype");
            if (!derived && typeAfter != null && !RecordState.SameValue(typeBefore, typeAfter))
            {
                run.Incidents.EnsurePrimaryIncident(post, typeAfter);
            }
            // BL03.12: a user's edits to the primary incident fields reach the primary incident. Changes the
            // plugins make (the mirror in BL03.4, clearing in BL03.13) are derived and don't come back.
            if (!derived) run.Incidents.SyncPrimaryFromWorkOrder(id, pre, post);
        }

        private static void ChangeBookings(Run run, Guid workOrderId, Func<BookingStatusInfo, bool> which, EntityReference newStatus)
        {
            var query = new QueryExpression("ofs_bookableresourcebooking") { ColumnSet = new ColumnSet("ofs_bookingstatus") };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            foreach (var b in run.User.RetrieveMultiple(query).Entities)
            {
                if (!which(run.Statuses.Get(b.GetAttributeValue<EntityReference>("ofs_bookingstatus")))) continue;
                run.User.Update(new Entity(b.LogicalName, b.Id) { ["ofs_bookingstatus"] = newStatus });
            }
        }
    }
}
