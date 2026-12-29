using System;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Flexible planning (D52) gives jobs back to the office when nobody can do them any more:
    /// BL21.13 a resource that is deactivated, and BL21.14 the Assigned Jobs and Pickup setting turned off.
    /// </summary>
    internal static class GiveBack
    {
        /// <summary>
        /// Takes active requirements off their technician and closes them for pickup. With a resource, only that
        /// resource's jobs; without, every job that is assigned or open for pickup. Returns how many changed.
        /// </summary>
        internal static int Jobs(OfsPlugin.Run run, Guid? resourceId)
        {
            var query = new QueryExpression("ofs_resourcerequirement") { ColumnSet = new ColumnSet("ofs_assignedto", "ofs_openforpickup") };
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            if (resourceId.HasValue) query.Criteria.AddCondition("ofs_assignedto", ConditionOperator.Equal, resourceId.Value);
            else
            {
                var either = new FilterExpression(LogicalOperator.Or);
                either.AddCondition("ofs_assignedto", ConditionOperator.NotNull);
                either.AddCondition("ofs_openforpickup", ConditionOperator.Equal, true);
                query.Criteria.AddFilter(either);
            }
            var changed = 0;
            foreach (var r in run.System.RetrieveMultiple(query).Entities)
            {
                var change = new Entity("ofs_resourcerequirement", r.Id);
                if (r.GetAttributeValue<EntityReference>("ofs_assignedto") != null) { change["ofs_assignedto"] = null; change["ofs_assignedon"] = null; }
                if (r.GetAttributeValue<bool?>("ofs_openforpickup") == true) change["ofs_openforpickup"] = false;
                if (change.Attributes.Count == 0) continue;
                run.System.UpdateDerived(change, run.Tagged);
                changed++;
            }
            return changed;
        }
    }

    /// <summary>Bookable resource, after update of Status (post-operation). BL21.13: a deactivated resource's jobs go back to the office.</summary>
    public class ResourceDeactivated : OfsPlugin
    {
        public ResourceDeactivated(string unsecure, string secure) : base(typeof(ResourceDeactivated)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            var state = target.GetAttributeValue<OptionSetValue>("statecode");
            if (state == null || state.Value != 1) return;
            var given = GiveBack.Jobs(run, target.Id);
            run.Local.TracingService.Trace("Gave back {0} job(s) of the deactivated resource.", given);
        }
    }

    /// <summary>
    /// Field Service Settings, after update of Assigned Jobs and Pickup (post-operation, in the background).
    /// BL21.14: turned off, every assigned or pickup job goes back to the office, so the lists show it to plan.
    /// </summary>
    public class AssignedJobsTurnedOff : OfsPlugin
    {
        public AssignedJobsTurnedOff(string unsecure, string secure) : base(typeof(AssignedJobsTurnedOff)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            if (!target.Contains("ofs_assignedjobsandpickup") || target.GetAttributeValue<bool>("ofs_assignedjobsandpickup")) return;
            var pre = run.Context.PreImage();
            if (pre != null && pre.GetAttributeValue<bool?>("ofs_assignedjobsandpickup") != true) return;
            var given = GiveBack.Jobs(run, null);
            run.Local.TracingService.Trace("Assigned Jobs and Pickup turned off: gave back {0} job(s).", given);
        }
    }
}
