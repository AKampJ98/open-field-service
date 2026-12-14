using System;
using System.Collections.Generic;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Work order incident, before create (pre-operation).
    /// BL03.5 name, description and estimated duration from the type · the incident's requirement
    /// defaults to the primary one · BL03.3 the first incident becomes primary.
    /// </summary>
    public class IncidentPreCreate : OfsPlugin
    {
        public IncidentPreCreate(string unsecure, string secure) : base(typeof(IncidentPreCreate)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            var typeRef = target.GetAttributeValue<EntityReference>("ofs_incidenttype");
            var workOrderRef = target.GetAttributeValue<EntityReference>("ofs_workorder");

            if (typeRef != null)
            {
                var type = run.System.Retrieve("ofs_incidenttype", typeRef.Id, new ColumnSet("ofs_name", "ofs_description", "ofs_estimatedduration"));
                if (string.IsNullOrEmpty(target.GetAttributeValue<string>("ofs_name"))) target["ofs_name"] = type.GetAttributeValue<string>("ofs_name");
                if (string.IsNullOrEmpty(target.GetAttributeValue<string>("ofs_description"))) target["ofs_description"] = type.GetAttributeValue<string>("ofs_description");
                if (target.GetAttributeValue<int?>("ofs_estimatedduration") == null) target["ofs_estimatedduration"] = type.GetAttributeValue<int?>("ofs_estimatedduration");
            }

            if (workOrderRef == null) return;
            if (target.GetAttributeValue<EntityReference>("ofs_resourcerequirement") == null)
            {
                var primary = run.Requirements.FindPrimary(workOrderRef.Id);
                if (primary != null) target["ofs_resourcerequirement"] = primary.ToEntityReference();
            }
            if (!target.GetAttributeValue<bool>("ofs_isprimary") && run.Incidents.FindPrimary(workOrderRef.Id) == null)
            {
                target["ofs_isprimary"] = true;
            }
        }
    }

    /// <summary>
    /// Work order incident, after create, update and delete (post-operation, synchronous).
    /// BL03.3 one primary · BL03.4 mirror onto the work order · BL03.13 a deleted or deactivated
    /// primary incident is replaced · BL04.2 requirement duration.
    /// </summary>
    public class IncidentPostOperation : OfsPlugin
    {
        public IncidentPostOperation(string unsecure, string secure) : base(typeof(IncidentPostOperation)) { }

        private static readonly string[] Mirrored = { "ofs_incidenttype", "ofs_description", "ofs_estimatedduration", "ofs_customerasset", "ofs_isprimary" };

        protected override void Execute(Run run)
        {
            var message = run.Context.MessageName;
            var pre = run.Context.PreImage();
            var post = run.Context.PostImage();

            if (post != null && post.GetAttributeValue<bool>("ofs_isprimary") && post.GetAttributeValue<OptionSetValue>("statecode")?.Value == 0)
            {
                var becamePrimary = message == "Create" || !(pre?.GetAttributeValue<bool>("ofs_isprimary") ?? false);
                var workOrderRef = post.GetAttributeValue<EntityReference>("ofs_workorder");
                if (becamePrimary && workOrderRef != null) run.Incidents.ClearOtherPrimaries(workOrderRef.Id, post.Id);
                var mirroredChange = message == "Create" || Array.Exists(Mirrored, c => !RecordState.SameValue(pre?.Contains(c) == true ? pre[c] : null, post.Contains(c) ? post[c] : null));
                if (mirroredChange) run.Incidents.MirrorPrimaryOntoWorkOrder(post);
            }

            // BL03.13: the primary incident was deleted or deactivated.
            var wasActivePrimary = pre != null && pre.GetAttributeValue<bool>("ofs_isprimary") && pre.GetAttributeValue<OptionSetValue>("statecode")?.Value == 0;
            var gone = message == "Delete" || (message == "Update" && post?.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0);
            var goneWorkOrder = pre?.GetAttributeValue<EntityReference>("ofs_workorder");
            if (wasActivePrimary && gone && goneWorkOrder != null) run.Incidents.ReplacePrimary(goneWorkOrder.Id, pre.Id);

            var durationChanged = message != "Update"
                || !RecordState.SameValue(pre?.GetAttributeValue<int?>("ofs_estimatedduration"), post?.GetAttributeValue<int?>("ofs_estimatedduration"))
                || !RecordState.SameValue(pre?.GetAttributeValue<OptionSetValue>("statecode"), post?.GetAttributeValue<OptionSetValue>("statecode"))
                || !RecordState.SameValue(pre?.GetAttributeValue<EntityReference>("ofs_workorder"), post?.GetAttributeValue<EntityReference>("ofs_workorder"));
            if (durationChanged) RecalculateDurations(run, pre, post);
        }

        internal static void RecalculateDurations(Run run, Entity pre, Entity post)
        {
            var workOrders = new HashSet<Guid>();
            foreach (var image in new[] { pre, post })
            {
                var wo = image?.GetAttributeValue<EntityReference>("ofs_workorder");
                if (wo != null) workOrders.Add(wo.Id);
            }
            foreach (var id in workOrders) run.Requirements.RecalculateDuration(id);
        }
    }

    /// <summary>
    /// Work order incident, after create (post-operation, asynchronous, as in Field Service).
    /// BL03.5–BL03.7: copy the incident type's template lines once.
    /// </summary>
    public class IncidentTemplateCopy : OfsPlugin
    {
        public IncidentTemplateCopy(string unsecure, string secure) : base(typeof(IncidentTemplateCopy)) { }

        protected override void Execute(Run run)
        {
            run.Incidents.CopyTemplate(run.Context.PrimaryEntityId, run.Local.TracingService);
        }
    }

    /// <summary>
    /// Work order product, before create (pre-operation). BL08.14: a line added on a booking with no
    /// Warehouse gets the booked resource's default warehouse (D50, approved by the project owner).
    /// </summary>
    public class WorkOrderProductWarehouse : OfsPlugin
    {
        public WorkOrderProductWarehouse(string unsecure, string secure) : base(typeof(WorkOrderProductWarehouse)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            if (target.Contains("ofs_warehouse")) return;
            var bookingRef = target.GetAttributeValue<EntityReference>("ofs_booking");
            if (bookingRef == null) return;
            var resourceRef = run.System.Retrieve("ofs_bookableresourcebooking", bookingRef.Id, new ColumnSet("ofs_resource")).GetAttributeValue<EntityReference>("ofs_resource");
            if (resourceRef == null) return;
            var warehouse = run.System.Retrieve("ofs_bookableresource", resourceRef.Id, new ColumnSet("ofs_warehouse")).GetAttributeValue<EntityReference>("ofs_warehouse");
            if (warehouse != null) target["ofs_warehouse"] = warehouse;
        }
    }

    /// <summary>
    /// Work order service, after create, update and delete. BL04.2: the Estimate Duration of
    /// services counts towards the primary requirement's duration (BL03.10).
    /// </summary>
    public class WorkOrderServiceDuration : OfsPlugin
    {
        public WorkOrderServiceDuration(string unsecure, string secure) : base(typeof(WorkOrderServiceDuration)) { }

        protected override void Execute(Run run)
        {
            IncidentPostOperation.RecalculateDurations(run, run.Context.PreImage(), run.Context.PostImage());
        }
    }

    /// <summary>
    /// Incident type service task, after create, update and delete. BL03.10: the incident
    /// type's Estimated Duration is the sum of its task durations.
    /// </summary>
    public class IncidentTypeDuration : OfsPlugin
    {
        public IncidentTypeDuration(string unsecure, string secure) : base(typeof(IncidentTypeDuration)) { }

        protected override void Execute(Run run)
        {
            var types = new HashSet<Guid>();
            foreach (var image in new[] { run.Context.PreImage(), run.Context.PostImage() })
            {
                var t = image?.GetAttributeValue<EntityReference>("ofs_incidenttype");
                if (t != null) types.Add(t.Id);
            }
            foreach (var id in types) Catalog.RecalculateIncidentTypeDuration(run.System, id, run.Tagged);
        }
    }

    /// <summary>Customer asset, after create or a Parent Asset change. BL12.1: Top-Level Asset.</summary>
    public class CustomerAssetHierarchy : OfsPlugin
    {
        public CustomerAssetHierarchy(string unsecure, string secure) : base(typeof(CustomerAssetHierarchy)) { }

        protected override void Execute(Run run)
        {
            if (run.Context.IsDerived()) return;
            Catalog.UpdateTopLevelAsset(run.System, run.Context.PrimaryEntityId, run.Tagged);
        }
    }

    /// <summary>Unit group, after create: creates its base unit (Unit Group specification, D23).</summary>
    public class UnitGroupBaseUnit : OfsPlugin
    {
        public UnitGroupBaseUnit(string unsecure, string secure) : base(typeof(UnitGroupBaseUnit)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            Catalog.CreateBaseUnit(run.System, run.Context.PrimaryEntityId, target.GetAttributeValue<string>("ofs_baseuomname"));
        }
    }
}
