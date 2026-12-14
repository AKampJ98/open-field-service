using System;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Agreement, after create and after a change of System Status, Start Date or End Date
    /// (post-operation, synchronous). BL16.5 booking dates on activation · BL16.6 new dates when
    /// the agreement's dates change · BL16.8 expired · BL16.13 canceled · BL16.14 back to Estimate.
    /// </summary>
    public class AgreementPostOperation : OfsPlugin
    {
        public AgreementPostOperation(string unsecure, string secure) : base(typeof(AgreementPostOperation)) { }

        protected override void Execute(Run run)
        {
            run.Agreements.OnAgreementSaved(run.Context.PreImage(), run.Context.PostImage());
        }
    }

    /// <summary>
    /// Agreement booking setup, after create and after a change of its recurrence, flexibility or
    /// state (post-operation, synchronous). BL16.6: its booking dates are made again.
    /// </summary>
    public class AgreementBookingSetupPostOperation : OfsPlugin
    {
        public AgreementBookingSetupPostOperation(string unsecure, string secure) : base(typeof(AgreementBookingSetupPostOperation)) { }

        protected override void Execute(Run run)
        {
            var post = run.Context.PostImage();
            var agreement = post?.GetAttributeValue<EntityReference>("ofs_agreement");
            if (agreement != null) run.Agreements.OnBookingSetupSaved(post.Id, agreement.Id);
        }
    }

    /// <summary>
    /// Agreement booking incident, product, service and service task, before create
    /// (pre-operation). BL16.4: Agreement from the booking setup when the column mapping didn't
    /// fill it; an incident's name, description and estimated duration from its incident type.
    /// </summary>
    public class AgreementChildPreCreate : OfsPlugin
    {
        public AgreementChildPreCreate(string unsecure, string secure) : base(typeof(AgreementChildPreCreate)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            var setup = target.GetAttributeValue<EntityReference>("ofs_agreementbookingsetup");
            if (target.GetAttributeValue<EntityReference>("ofs_agreement") == null && setup != null)
            {
                target["ofs_agreement"] = run.System.Retrieve("ofs_agreementbookingsetup", setup.Id, new ColumnSet("ofs_agreement")).GetAttributeValue<EntityReference>("ofs_agreement");
            }
            if (target.LogicalName != "ofs_agreementbookingincident") return;
            var typeRef = target.GetAttributeValue<EntityReference>("ofs_incidenttype");
            if (typeRef == null) return;
            var type = run.System.Retrieve("ofs_incidenttype", typeRef.Id, new ColumnSet("ofs_name", "ofs_description", "ofs_estimatedduration"));
            if (string.IsNullOrEmpty(target.GetAttributeValue<string>("ofs_name"))) target["ofs_name"] = type.GetAttributeValue<string>("ofs_name");
            if (string.IsNullOrEmpty(target.GetAttributeValue<string>("ofs_description"))) target["ofs_description"] = type.GetAttributeValue<string>("ofs_description");
            if (target.GetAttributeValue<int?>("ofs_estimatedduration") == null) target["ofs_estimatedduration"] = type.GetAttributeValue<int?>("ofs_estimatedduration");
        }
    }

    /// <summary>
    /// Agreement booking incident, after create (post-operation, synchronous, so the lines show
    /// at once). BL16.4: the incident type's lines are copied onto the agreement when its Copy
    /// Incident Items to Agreement is Yes.
    /// </summary>
    public class AgreementBookingIncidentPostCreate : OfsPlugin
    {
        public AgreementBookingIncidentPostCreate(string unsecure, string secure) : base(typeof(AgreementBookingIncidentPostCreate)) { }

        protected override void Execute(Run run)
        {
            run.Agreements.CopyIncidentItems(run.Context.PrimaryEntityId);
        }
    }

    /// <summary>
    /// Agreement booking date, after Process Started On is set (post-operation, asynchronous):
    /// one background job per booking date generates its work order (BL16.8–BL16.10, BL16.12).
    /// </summary>
    public class AgreementBookingDateGenerate : OfsPlugin
    {
        public AgreementBookingDateGenerate(string unsecure, string secure) : base(typeof(AgreementBookingDateGenerate)) { }

        protected override void Execute(Run run)
        {
            var post = run.Context.PostImage();
            if (post?.GetAttributeValue<DateTime?>("ofs_processstartedon") == null) return;
            run.Agreements.GenerateWorkOrder(run.Context.PrimaryEntityId, byHand: false);
        }
    }

    /// <summary>
    /// Custom API ofs_ProcessAgreements, called every hour by the clock flow (BL16.7–BL16.8):
    /// expires agreements, tops up booking dates and hands due dates to their background jobs.
    /// </summary>
    public class ProcessAgreements : OfsPlugin
    {
        public ProcessAgreements(string unsecure, string secure) : base(typeof(ProcessAgreements)) { }

        protected override void Execute(Run run)
        {
            var result = run.Agreements.Process();
            run.Context.OutputParameters["AgreementsExpired"] = result.AgreementsExpired;
            run.Context.OutputParameters["DatesCreated"] = result.DatesCreated;
            run.Context.OutputParameters["DatesHandedOver"] = result.DatesHandedOver;
        }
    }

    /// <summary>
    /// Custom API ofs_GenerateAgreementWorkOrder, bound to a booking date: the Generate Work Order
    /// button (BL16.11). Generates that date's work order at once and returns it.
    /// </summary>
    public class GenerateAgreementWorkOrder : OfsPlugin
    {
        public GenerateAgreementWorkOrder(string unsecure, string secure) : base(typeof(GenerateAgreementWorkOrder)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.TargetReference();
            if (target == null) throw new InvalidPluginExecutionException("Generate Work Order needs a booking date.");
            var id = run.Agreements.GenerateWorkOrder(target.Id, byHand: true);
            run.Context.OutputParameters["WorkOrderId"] = id ?? Guid.Empty;
        }
    }
}
