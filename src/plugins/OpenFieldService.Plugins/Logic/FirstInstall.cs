using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>
    /// D48: adds the starting data when the solution is imported without the package, for example
    /// in Power Apps. Called once by the setup flow, which then switches itself off.
    /// </summary>
    public sealed class FirstInstall
    {
        private readonly IOrganizationService _service;
        private readonly IOrganizationService _creator;
        private readonly ITracingService _trace;

        /// <param name="service">Reads with system rights, so every existing record is seen.</param>
        /// <param name="creator">Creates the records: the person the flow runs as, who then owns them,
        /// as the person who installs the package does.</param>
        public FirstInstall(IOrganizationService service, IOrganizationService creator, ITracingService trace)
        {
            _service = service;
            _creator = creator;
            _trace = trace;
        }

        /// <summary>
        /// Does nothing when a Booking Setup Metadata row exists: the environment was set up before,
        /// by the package, by this action or by hand, and records a company has changed or removed
        /// since stay as they are. Otherwise creates each starting record whose id isn't there yet.
        /// Returns how many records it created.
        /// </summary>
        public int AddStartingData(out bool alreadySetUp)
        {
            alreadySetUp = Any("ofs_bookingsetupmetadata", null);
            if (alreadySetUp)
            {
                _trace?.Trace("Open Field Service is already set up: Booking Setup Metadata exists.");
                return 0;
            }
            var created = 0;
            foreach (var record in StartingData.Records())
            {
                if (Any(record.LogicalName, record)) continue;
                _creator.Create(record);
                created++;
            }
            _trace?.Trace("Starting data added: {0} records.", created);
            return created;
        }

        /// <summary>
        /// Whether Open Field Service is installed as a managed solution, as at every company. The setup
        /// flow switches itself off then. In the development environment, where the solution is
        /// unmanaged, it stays on, so the solution is always exported with the flow on.
        /// </summary>
        public bool IsManaged()
        {
            var query = new QueryExpression("solution") { ColumnSet = new ColumnSet("ismanaged"), TopCount = 1 };
            query.Criteria.AddCondition("uniquename", ConditionOperator.Equal, "OpenFieldService");
            var solution = _service.RetrieveMultiple(query).Entities;
            return solution.Count > 0 && solution[0].GetAttributeValue<bool>("ismanaged");
        }

        /// <summary>Whether the table has any row, or the row with this record's id.</summary>
        private bool Any(string table, Entity record)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(false), TopCount = 1 };
            if (record != null) query.Criteria.AddCondition(table + "id", ConditionOperator.Equal, record.Id);
            return _service.RetrieveMultiple(query).Entities.Count > 0;
        }
    }
}
