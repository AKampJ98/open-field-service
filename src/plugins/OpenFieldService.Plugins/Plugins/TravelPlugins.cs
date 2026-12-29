using System;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Booking, in the background after create, update and delete (BL21.19, D52): the drive from Azure Maps for each
    /// visit whose drive changed. Nothing here can fail the save: every error is only traced.
    /// </summary>
    public class BookingTravel : OfsPlugin
    {
        public BookingTravel(string unsecure, string secure) : base(typeof(BookingTravel)) { }

        protected override void Execute(Run run)
        {
            var id = run.Context.PrimaryEntityId;
            try
            {
                var travel = new Travel(run.System, run.Statuses, run.Local.TracingService);
                // As it is now, not as this change left it: a later change has its own run, in any order.
                var query = new QueryExpression("ofs_bookableresourcebooking") { ColumnSet = new ColumnSet(Travel.Columns), TopCount = 1 };
                query.Criteria.AddCondition("ofs_bookableresourcebookingid", ConditionOperator.Equal, id);
                var rows = run.System.RetrieveMultiple(query).Entities;
                var was = run.Context.PreImage();
                if (was != null) was.Id = id;
                travel.Changed(id, travel.VisitOf(was), rows.Count > 0 ? travel.VisitOf(rows[0]) : null);
            }
            catch (Exception e) { run.Trace("Drives after booking {0} stopped: {1}", id, e.Message); }
        }
    }

    /// <summary>Work order, in the background after its position changed (BL21.19): the drives to and from its coming visits.</summary>
    public class WorkOrderTravel : OfsPlugin
    {
        public WorkOrderTravel(string unsecure, string secure) : base(typeof(WorkOrderTravel)) { }

        protected override void Execute(Run run)
        {
            var state = run.Context.State();
            if (!state.Changes("ofs_latitude") && !state.Changes("ofs_longitude")) return;
            try { new Travel(run.System, run.Statuses, run.Local.TracingService).WorkOrderMoved(run.Context.PrimaryEntityId); }
            catch (Exception e) { run.Trace("Drives after work order {0} moved stopped: {1}", run.Context.PrimaryEntityId, e.Message); }
        }
    }
}
