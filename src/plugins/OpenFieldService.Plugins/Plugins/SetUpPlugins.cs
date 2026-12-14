using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Custom API ofs_SetUp (D48): adds the starting data on a first install without the package.
    /// The setup flow calls it right after the import and then, where the solution is managed,
    /// switches itself off.
    /// </summary>
    public class SetUp : OfsPlugin
    {
        public SetUp(string unsecure, string secure) : base(typeof(SetUp)) { }

        protected override void Execute(Run run)
        {
            var install = new FirstInstall(run.System, run.User, run.Local.TracingService);
            var created = install.AddStartingData(out var alreadySetUp);
            run.Context.OutputParameters["AlreadySetUp"] = alreadySetUp;
            run.Context.OutputParameters["RecordsCreated"] = created;
            run.Context.OutputParameters["Managed"] = install.IsManaged();
        }
    }
}
