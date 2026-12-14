using System;
using Microsoft.Xrm.Sdk;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins.Common
{
    /// <summary>
    /// Base for Open Field Service plugins. <see cref="User"/> acts as the person who made
    /// the change, so their security role applies. <see cref="System"/> updates derived records
    /// the person may not be allowed to write themselves, such as a requirement's status after
    /// a technician completes a booking (BL04.5).
    /// </summary>
    public abstract class OfsPlugin : PluginBase
    {
        protected OfsPlugin(Type type) : base(type) { }

        protected internal sealed class Run
        {
            private readonly Lazy<IOrganizationService> _system;
            private BookingStatuses _statuses;

            public Run(ILocalPluginContext local)
            {
                Local = local;
                _system = new Lazy<IOrganizationService>(() => local.OrgSvcFactory.CreateOrganizationService(null));
                Settings = new Lazy<SchedulingSettings>(() => SchedulingSettings.Load(System));
            }

            public ILocalPluginContext Local { get; }
            public IPluginExecutionContext Context => Local.PluginExecutionContext;
            public IOrganizationService User => Local.InitiatingUserService;
            public IOrganizationService System => _system.Value;
            public Lazy<SchedulingSettings> Settings { get; }
            public BookingStatuses Statuses => _statuses ?? (_statuses = new BookingStatuses(System));
            public void Trace(string format, params object[] args) => Local.TracingService.Trace(format, args);

            /// <summary>True when this execution already carries the derived-change tag.</summary>
            public bool Tagged => Context.IsDerived();
            public Requirements Requirements => new Requirements(System, Settings, Tagged);
            public WorkOrderStatus WorkOrderStatus => new WorkOrderStatus(System, Tagged);
            public Incidents Incidents => new Incidents(System, Tagged);
            public Agreements Agreements => new Agreements(System, Settings, Tagged, Local.TracingService);
        }

        protected sealed override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            Execute(new Run(localPluginContext));
        }

        protected abstract void Execute(Run run);
    }
}
