using System;
using System.Collections.Generic;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Booking, before create and update (pre-operation).
    /// BL05.1 required values, End after Start, work order, status, name and duration ·
    /// BL05.4 duration after a move · BL05.9 a failed check saves nothing.
    /// </summary>
    public class BookingPreOperation : OfsPlugin
    {
        public BookingPreOperation(string unsecure, string secure) : base(typeof(BookingPreOperation)) { }

        private static readonly string[] Required = { "ofs_resourcerequirement", "ofs_resource", "ofs_starttime", "ofs_endtime" };
        private static readonly Dictionary<string, string> Labels = new Dictionary<string, string>
        {
            ["ofs_resourcerequirement"] = "Resource Requirement", ["ofs_resource"] = "Resource", ["ofs_starttime"] = "Start Time", ["ofs_endtime"] = "End Time",
        };

        protected override void Execute(Run run)
        {
            var isCreate = run.Context.MessageName == "Create";
            var state = run.Context.State();
            var target = state.Target;

            foreach (var column in Required)
            {
                var missing = isCreate ? state.Get<object>(column) == null : target.Contains(column) && target[column] == null;
                if (missing) throw new InvalidPluginExecutionException($"A booking needs {Labels[column]} (BL05.1).");
            }

            var start = state.Get<DateTime?>("ofs_starttime");
            var end = state.Get<DateTime?>("ofs_endtime");
            if (isCreate || state.Changes("ofs_starttime") || state.Changes("ofs_endtime"))
            {
                if (start.HasValue && end.HasValue)
                {
                    if (end.Value <= start.Value) throw new InvalidPluginExecutionException("End Time must be after Start Time (BL05.1).");
                    target["ofs_duration"] = (int)Math.Round((end.Value - start.Value).TotalMinutes); // BL05.1, BL05.4
                }
            }

            if (isCreate || state.Changes("ofs_resourcerequirement"))
            {
                var requirementRef = state.Get<EntityReference>("ofs_resourcerequirement");
                var requirement = run.System.Retrieve("ofs_resourcerequirement", requirementRef.Id, new ColumnSet("ofs_workorder", "ofs_name"));
                var workOrderRef = requirement.GetAttributeValue<EntityReference>("ofs_workorder");
                target["ofs_workorder"] = workOrderRef; // the booking's work order agrees with its requirement
                if (isCreate && string.IsNullOrEmpty(state.Get<string>("ofs_name")))
                {
                    target["ofs_name"] = workOrderRef != null
                        ? run.System.Retrieve("ofs_workorder", workOrderRef.Id, new ColumnSet("ofs_name")).GetAttributeValue<string>("ofs_name")
                        : requirement.GetAttributeValue<string>("ofs_name");
                }
            }

            if (isCreate && state.Get<EntityReference>("ofs_bookingstatus") == null)
            {
                target["ofs_bookingstatus"] = run.Settings.Value.BookingCommittedStatus;
            }
        }
    }

    /// <summary>
    /// Booking, after create, update and delete (post-operation, synchronous).
    /// BL06 work order status (first) · BL04.5 requirement status (second, so a reopened
    /// work order counts as open) · BL07.3 · BL14.5.
    /// </summary>
    public class BookingPostOperation : OfsPlugin
    {
        public BookingPostOperation(string unsecure, string secure) : base(typeof(BookingPostOperation)) { }

        protected override void Execute(Run run)
        {
            var pre = run.Context.PreImage();
            var post = run.Context.PostImage();
            var workOrders = new HashSet<Guid>();
            var requirements = new HashSet<Guid>();
            foreach (var image in new[] { pre, post })
            {
                if (image == null) continue;
                var wo = image.GetAttributeValue<EntityReference>("ofs_workorder");
                var req = image.GetAttributeValue<EntityReference>("ofs_resourcerequirement");
                if (wo != null) workOrders.Add(wo.Id);
                if (req != null) requirements.Add(req.Id);
            }
            foreach (var id in workOrders) run.WorkOrderStatus.Recalculate(id, run.Statuses);
            foreach (var id in requirements) run.Requirements.RecalculateFromBookings(id, run.Statuses);
        }
    }
}
