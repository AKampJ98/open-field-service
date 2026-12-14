// Open Field Service · Package Deployer extension (build plan, "Package and starting data").
// Licensed under the Apache License 2.0.
//
// The package installs the managed OpenFieldService solution and the starting data in
// PkgAssets/data.zip: the five booking statuses (D10), the three requirement statuses, the
// Booking Setup Metadata row (D31) and the Standard week work hour template (D03).
//
// The starting data is imported on first install only. Microsoft doesn't describe this, so the
// package decides it here: when the OpenFieldService solution is already in the environment, the
// data import is skipped (DataImportBypass), so an update never overwrites a company's own
// statuses or settings.

using System.ComponentModel.Composition;
using Microsoft.Xrm.Sdk.Query;
using Microsoft.Xrm.Tooling.PackageDeployment.CrmPackageExtentionBase;

namespace OpenFieldService.Package
{
    [Export(typeof(IImportExtensions))]
    public class PackageImportExtension : ImportExtension
    {
        private const string SolutionUniqueName = "OpenFieldService";

        /// <summary>Whether the solution was already installed when the package started; null until checked.</summary>
        private bool? _alreadyInstalled;

        public override string GetImportPackageDataFolderName => "PkgAssets";

        public override string GetNameOfImport(bool plural) => "Open Field Service";

        public override string GetLongNameOfImport => "Open Field Service";

        public override string GetImportPackageDescriptionText =>
            "Open Field Service, an open-source field service app for Power Apps and Dataverse. " +
            "Installs or updates the managed solution. On first install it also adds the starting data: " +
            "booking and requirement statuses, Booking Setup Metadata and the Standard week work hours.";

        public override void InitializeCustomExtension()
        {
            // Decide as early as possible, before any solution is imported. The connection may not be
            // ready yet in every host; BeforeImportStage then decides, still before the solution import.
            if (CrmSvc != null && CrmSvc.IsReady) DecideStartingData();
        }

        public override bool BeforeImportStage()
        {
            if (_alreadyInstalled == null) DecideStartingData();
            return true;
        }

        public override void PreSolutionImport(string solutionName, bool solutionOverwriteUnmanagedCustomizations, bool solutionPublishWorkflowsAndActivatePlugins, out bool overwriteUnmanagedCustomizations, out bool publishWorkflowsAndActivatePlugins)
        {
            base.PreSolutionImport(solutionName, solutionOverwriteUnmanagedCustomizations, solutionPublishWorkflowsAndActivatePlugins, out overwriteUnmanagedCustomizations, out publishWorkflowsAndActivatePlugins);
        }

        public override bool AfterPrimaryImport() => true;

        /// <summary>Skips the starting data when Open Field Service is already installed.</summary>
        private void DecideStartingData()
        {
            var query = new QueryExpression("solution") { ColumnSet = new ColumnSet("version"), TopCount = 1 };
            query.Criteria.AddCondition("uniquename", ConditionOperator.Equal, SolutionUniqueName);
            var found = CrmSvc.RetrieveMultiple(query).Entities;

            _alreadyInstalled = found.Count > 0;
            DataImportBypass = _alreadyInstalled.Value;
            PackageLog.Log(_alreadyInstalled.Value
                ? $"Open Field Service {found[0].GetAttributeValue<string>("version")} is already installed: this is an update, so the starting data is not imported."
                : "Open Field Service is not installed yet: the starting data will be imported after the solution.");
        }
    }
}
