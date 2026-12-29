using System;
using System.Linq;
using Microsoft.Xrm.Sdk;
using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// BL21.10 (D52): after an address is created or changed, in the background, look up its coordinates
    /// through Azure Maps when Auto Geo Code Addresses is on. Coordinates given in the same save, such as
    /// those a work order copies from its location (BL02) or ones typed by hand, are kept. Nothing here
    /// can fail the save: it has already happened, and every error is only traced.
    /// </summary>
    public class GeocodeAddress : OfsPlugin
    {
        public GeocodeAddress(string unsecure, string secure) : base(typeof(GeocodeAddress)) { }

        protected override void Execute(Run run)
        {
            var target = run.Context.Target();
            var source = Geocoding.For(run.Context.PrimaryEntityName);
            if (target == null || source == null) return;
            // Coordinates given with the address belong to it.
            if (target.GetAttributeValue<double?>(source.Latitude) != null && target.GetAttributeValue<double?>(source.Longitude) != null) return;
            // The same address sent again: no call.
            if (Geocoding.Unchanged(source, target, run.Context.PreImage())) return;
            try
            {
                var outcome = new Geocoding(run.System, run.Local.TracingService).Geocode(source, run.Context.PrimaryEntityId);
                run.Trace("Geocoding {0} {1}: {2}", source.Table, run.Context.PrimaryEntityId, outcome);
            }
            catch (Exception e)
            {
                run.Trace("Geocoding {0} {1} stopped: {2}", source.Table, run.Context.PrimaryEntityId, e.Message);
            }
        }
    }

    /// <summary>
    /// BL21.10: a contact or user is only looked up while they are a resource, so when one becomes a resource (a new
    /// resource, another person on it, or one activated again) their position is found then, in the background.
    /// </summary>
    public class GeocodeResource : OfsPlugin
    {
        public GeocodeResource(string unsecure, string secure) : base(typeof(GeocodeResource)) { }

        protected override void Execute(Run run)
        {
            try { new Geocoding(run.System, run.Local.TracingService).GeocodeResource(run.Context.PrimaryEntityId); }
            catch (Exception e) { run.Trace("Geocoding the person of resource {0} stopped: {1}", run.Context.PrimaryEntityId, e.Message); }
        }
    }

    /// <summary>
    /// Custom API ofs_GeocodeMissing (BL21.10): looks up the coordinates of active records that have an
    /// address and none, for addresses saved before geocoding was switched on. Called again with Skip set
    /// to the ones not placed so far, until nothing remains. Tables, comma-separated, limits it to some tables.
    /// </summary>
    public class GeocodeMissing : OfsPlugin
    {
        public GeocodeMissing(string unsecure, string secure) : base(typeof(GeocodeMissing)) { }

        protected override void Execute(Run run)
        {
            var input = run.Context.InputParameters;
            var skip = input.Contains("Skip") && input["Skip"] is int n ? Math.Max(0, n) : 0;
            var tables = ((input.Contains("Tables") ? input["Tables"] as string : null) ?? "")
                .Split(',').Select(t => t.Trim().ToLowerInvariant()).Where(t => t.Length > 0).ToList();
            var unknown = tables.FirstOrDefault(t => Geocoding.For(t) == null);
            if (unknown != null) throw new InvalidPluginExecutionException("Geocode Missing doesn't know the table '" + unknown + "' (BL21.10).");
            var geocoding = new Geocoding(run.System, run.Local.TracingService);
            if (!geocoding.Enabled)
                throw new InvalidPluginExecutionException("Switch on Auto Geo Code Addresses and enter the Azure Maps key in Field Service Settings first (BL21.10).");
            var result = geocoding.GeocodeMissing(skip, 90, tables);
            run.Context.OutputParameters["Found"] = result[0];
            run.Context.OutputParameters["NotFound"] = result[1];
            run.Context.OutputParameters["Failed"] = result[2];
            run.Context.OutputParameters["Remaining"] = result[3];
            run.Context.OutputParameters["Copied"] = result[4];
        }
    }
}
