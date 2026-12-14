using Microsoft.Xrm.Sdk;
using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Inspection template, before create and before a change of Status or Survey Definition
    /// (pre-operation). BL17.2 checks and numbers a new version · BL17.3 a published template
    /// can't change.
    /// </summary>
    public class InspectionTemplatePreOperation : OfsPlugin
    {
        public InspectionTemplatePreOperation(string unsecure, string secure) : base(typeof(InspectionTemplatePreOperation)) { }

        protected override void Execute(Run run)
        {
            new Inspections(run.System, run.Local.TracingService).BeforeTemplateSave(run.Context.Target(), run.Context.PreImage(), run.Context.InitiatingUserId);
        }
    }

    /// <summary>
    /// Inspection template, after create and after a change of Status or Survey Definition
    /// (post-operation, synchronous). BL17.2: the new version, Is Default and its questions.
    /// </summary>
    public class InspectionTemplatePostOperation : OfsPlugin
    {
        public InspectionTemplatePostOperation(string unsecure, string secure) : base(typeof(InspectionTemplatePostOperation)) { }

        protected override void Execute(Run run)
        {
            new Inspections(run.System, run.Local.TracingService).AfterTemplateSave(run.Context.PreImage(), run.Context.PostImage());
        }
    }

    /// <summary>
    /// Service task type, and incident type, agreement booking and work order service task, before
    /// create and before a change of its inspection template (pre-operation). BL17.4 the task
    /// type's template and Has Inspection · BL17.5 the work order service task's version.
    /// </summary>
    public class ServiceTaskInspectionPreOperation : OfsPlugin
    {
        public ServiceTaskInspectionPreOperation(string unsecure, string secure) : base(typeof(ServiceTaskInspectionPreOperation)) { }

        protected override void Execute(Run run)
        {
            new Inspections(run.System, run.Local.TracingService).BeforeTaskSave(run.Context.Target(), run.Context.PreImage(), run.Context.MessageName == "Create");
        }
    }

    /// <summary>
    /// Inspection response, after create and after a change of its status (post-operation,
    /// synchronous). BL17.7: completing the inspection sets the task's % Complete to 100.
    /// </summary>
    public class InspectionResponseCompleted : OfsPlugin
    {
        public InspectionResponseCompleted(string unsecure, string secure) : base(typeof(InspectionResponseCompleted)) { }

        protected override void Execute(Run run)
        {
            new Inspections(run.System, run.Local.TracingService).AfterResponseSave(run.Context.PreImage(), run.Context.PostImage());
        }
    }

    /// <summary>
    /// Inspection response, after create and after a change of its status or answers
    /// (post-operation, in the background). BL17.10: the analysis rows of a submitted response.
    /// </summary>
    public class InspectionResponseAnswers : OfsPlugin
    {
        public InspectionResponseAnswers(string unsecure, string secure) : base(typeof(InspectionResponseAnswers)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.TargetReference();
            if (target != null) new Inspections(run.System, run.Local.TracingService).WriteAnswers(target.Id);
        }
    }
}
