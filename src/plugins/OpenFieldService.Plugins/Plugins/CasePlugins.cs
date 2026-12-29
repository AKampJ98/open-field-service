using System;
using Microsoft.Xrm.Sdk;
using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Work order, before it is created (pre-operation, synchronous).
    /// BL22.5: a work order made from a case gets the Case Title and Description as its summary.
    /// </summary>
    public class WorkOrderFromCase : OfsPlugin
    {
        public WorkOrderFromCase(string unsecure, string secure) : base(typeof(WorkOrderFromCase)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            if (target == null) return;
            new Cases(run.System, run.Tagged, run.Local.TracingService).PrepareWorkOrder(target);
        }
    }

    /// <summary>
    /// Case, before it is created (pre-operation, synchronous).
    /// BL22.8: a case created with a queue goes to that queue's owner.
    /// </summary>
    public class CasePreCreate : OfsPlugin
    {
        public CasePreCreate(string unsecure, string secure) : base(typeof(CasePreCreate)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            if (target == null) return;
            new Cases(run.System, run.Tagged, run.Local.TracingService).PrepareCase(target);
        }
    }

    /// <summary>
    /// Case, before an update (pre-operation, synchronous).
    /// BL22.2 Resolved On · BL22.8 a case moved to another queue goes to that queue's owner.
    /// </summary>
    public class CasePreUpdate : OfsPlugin
    {
        public CasePreUpdate(string unsecure, string secure) : base(typeof(CasePreUpdate)) { }

        protected override void Execute(Run run)
        {
            new Cases(run.System, run.Tagged, run.Local.TracingService).PrepareCaseUpdate(run.Context.State());
        }
    }

    /// <summary>
    /// Email, before it is created (pre-operation, synchronous).
    /// BL22.12: an email written on a case goes out from the case's queue, never to that queue, with the case number in its subject.
    /// </summary>
    public class CaseEmailPreCreate : OfsPlugin
    {
        public CaseEmailPreCreate(string unsecure, string secure) : base(typeof(CaseEmailPreCreate)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            if (target == null) return;
            new Cases(run.System, run.Tagged, run.Local.TracingService).PrepareOutgoingEmail(target);
        }
    }

    /// <summary>
    /// Email, after it is created and after its Regarding changes (post-operation, synchronous).
    /// BL22.18: a received email on a case sets the case's Last Email Received and Unread Email.
    /// </summary>
    public class CaseEmailReceived : OfsPlugin
    {
        public CaseEmailReceived(string unsecure, string secure) : base(typeof(CaseEmailReceived)) { }

        protected override void Execute(Run run)
        {
            var email = run.Context.State();
            if (email.Target == null || email.Get<bool?>("directioncode") != false) return; // written here, not received
            var now = OnCase(email.Get<EntityReference>("regardingobjectid"));
            var before = OnCase(email.Before<EntityReference>("regardingobjectid"));
            if (now?.Id == before?.Id) return;
            var cases = new Cases(run.System, run.Tagged, run.Local.TracingService);
            if (before != null) cases.EmailLeftCase(email.Id, before);
            if (now != null) cases.EmailReachedCase(email.Id, now);
        }

        private static EntityReference OnCase(EntityReference regarding) => regarding?.LogicalName == "ofs_case" ? regarding : null;
    }

    /// <summary>
    /// Custom API ofs_ProcessCaseEmail (BL22.10–BL22.11, BL22.15): one received email joins its case or becomes a new case.
    /// Called by the flow "Open Field Service - Create cases from email" for each email that arrives.
    /// </summary>
    public class ProcessCaseEmail : OfsPlugin
    {
        public ProcessCaseEmail(string unsecure, string secure) : base(typeof(ProcessCaseEmail)) { }

        protected override void Execute(Run run)
        {
            var emailId = run.Context.InputParameters.TryGetValue("EmailId", out var value) && value is Guid id ? id : Guid.Empty;
            if (emailId == Guid.Empty) throw new InvalidPluginExecutionException("Process Case Email needs the email's id (EmailId).");
            var result = new Cases(run.System, run.Tagged, run.Local.TracingService).ProcessIncomingEmail(emailId, run.Context.InitiatingUserId);
            run.Trace("{0}", result.Outcome);
            run.Context.OutputParameters["CaseId"] = result.CaseId;
            run.Context.OutputParameters["Outcome"] = result.Outcome;
            run.Context.OutputParameters["AcknowledgementId"] = result.AcknowledgementId;
        }
    }
}
