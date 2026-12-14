using System;
using Microsoft.Xrm.Sdk;

namespace SampleCustomer.Plugins
{
    /// <summary>
    /// A sample customer's own plugin, for the upgrade test before every release (build plan,
    /// "Our rules for safe updates"). Registered by tests/customer-solution.mjs on Create of a
    /// work order, before the save: it fills the customer's own column when it's empty.
    /// Never part of Open Field Service.
    /// </summary>
    public class FillCustomerReference : IPlugin
    {
        public const string Value = "Set by the sample customer's plugin";

        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            if (!context.InputParameters.Contains("Target") || !(context.InputParameters["Target"] is Entity target)) return;
            if (string.IsNullOrEmpty(target.GetAttributeValue<string>("smc_customerreference")))
                target["smc_customerreference"] = Value;
        }
    }
}
