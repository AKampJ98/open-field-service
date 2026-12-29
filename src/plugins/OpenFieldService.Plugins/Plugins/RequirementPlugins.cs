using System;
using Microsoft.Xrm.Sdk;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Resource requirement, before create and update (pre-operation). Flexible planning (D52):
    /// BL21.2 Assigned On follows Assigned To · BL21.4 a job is either assigned or open for pickup.
    /// Assigning a job closes it for pickup; opening it for pickup takes it off its technician.
    /// </summary>
    public class RequirementPreOperation : OfsPlugin
    {
        public RequirementPreOperation(string unsecure, string secure) : base(typeof(RequirementPreOperation)) { }

        protected override void Execute(Run run)
        {
            var isCreate = run.Context.MessageName == "Create";
            var state = run.Context.State();
            var target = state.Target;

            var assigning = target.Contains("ofs_assignedto") && (isCreate || state.Changes("ofs_assignedto"));
            var assignedTo = state.Get<EntityReference>("ofs_assignedto");

            if (assigning)
            {
                // BL21.2: when the job was given to its technician, for the app's "New" badge.
                target["ofs_assignedon"] = assignedTo != null ? DateTime.UtcNow : (DateTime?)null;
                if (assignedTo != null) target["ofs_openforpickup"] = false; // BL21.4: assignment wins
                return;
            }

            // BL21.4: opening an assigned job for pickup takes it off its technician.
            if (target.GetAttributeValue<bool?>("ofs_openforpickup") == true && assignedTo != null && (isCreate || state.Changes("ofs_openforpickup")))
            {
                target["ofs_assignedto"] = null;
                target["ofs_assignedon"] = null;
            }
        }
    }
}
