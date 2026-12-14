using System;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;

namespace OpenFieldService.Plugins.Common
{
    public static class PluginExtensions
    {
        /// <summary>
        /// Tag passed with updates that Open Field Service makes itself (derived statuses and
        /// durations), so rules for changes made by hand (BL07.4, BL07.5) can tell them apart.
        /// Dataverse exposes it to plugins as the shared variable "tag".
        /// </summary>
        public const string DerivedTag = "ofs-derived";

        public static Entity Target(this IPluginExecutionContext context)
            => context.InputParameters.TryGetValue("Target", out var t) ? t as Entity : null;

        public static EntityReference TargetReference(this IPluginExecutionContext context)
        {
            if (!context.InputParameters.TryGetValue("Target", out var t)) return null;
            return t is Entity e ? e.ToEntityReference() : t as EntityReference;
        }

        public static Entity PreImage(this IPluginExecutionContext context, string alias = "pre")
            => context.PreEntityImages.TryGetValue(alias, out var e) ? e : null;

        public static Entity PostImage(this IPluginExecutionContext context, string alias = "post")
            => context.PostEntityImages.TryGetValue(alias, out var e) ? e : null;

        public static RecordState State(this IPluginExecutionContext context)
            => new RecordState(context.Target(), context.PreImage());

        /// <summary>True when this save was made by Open Field Service itself, anywhere up the call chain.</summary>
        public static bool IsDerived(this IPluginExecutionContext context)
        {
            for (IPluginExecutionContext c = context; c != null; c = c.ParentContext)
            {
                if (c.SharedVariables.TryGetValue("tag", out var tag) && tag is string s && s == DerivedTag) return true;
            }
            return false;
        }

        /// <summary>
        /// Updates a record with the derived-change tag. When this execution already carries the
        /// tag, the update inherits it from the parent pipeline, and Dataverse doesn't accept the
        /// same shared variable twice, so it is a plain update.
        /// </summary>
        public static void UpdateDerived(this IOrganizationService service, Entity entity, bool alreadyTagged)
        {
            if (alreadyTagged) { service.Update(entity); return; }
            var request = new UpdateRequest { Target = entity };
            request.Parameters["tag"] = DerivedTag;
            service.Execute(request);
        }

        public static OptionSetValue Option(int value) => new OptionSetValue(value);

        public static DateTime UtcNow() => DateTime.UtcNow;
    }
}
