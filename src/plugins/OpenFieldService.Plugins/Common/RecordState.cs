using System;
using Microsoft.Xrm.Sdk;

namespace OpenFieldService.Plugins.Common
{
    /// <summary>
    /// The record as it will be after the save: values in the Target override the pre-image.
    /// Also answers whether a column changes in this save.
    /// </summary>
    public sealed class RecordState
    {
        public RecordState(Entity target, Entity preImage)
        {
            Target = target;
            Pre = preImage;
        }

        public Entity Target { get; }
        public Entity Pre { get; }

        public Guid Id => Target?.Id ?? Pre?.Id ?? Guid.Empty;

        public T Get<T>(string column)
        {
            if (Target != null && Target.Contains(column)) return Target.GetAttributeValue<T>(column);
            return Pre != null ? Pre.GetAttributeValue<T>(column) : default;
        }

        public T Before<T>(string column) => Pre != null ? Pre.GetAttributeValue<T>(column) : default;

        public int? Choice(string column) => Get<OptionSetValue>(column)?.Value;
        public int? ChoiceBefore(string column) => Before<OptionSetValue>(column)?.Value;

        /// <summary>True when the Target sets the column to a value different from before.</summary>
        public bool Changes(string column)
        {
            if (Target == null || !Target.Contains(column)) return false;
            return !SameValue(Target[column], Pre != null && Pre.Contains(column) ? Pre[column] : null);
        }

        public static bool SameValue(object a, object b)
        {
            if (a == null || b == null) return a == null && b == null;
            switch (a)
            {
                case OptionSetValue o: return b is OptionSetValue ob && o.Value == ob.Value;
                case EntityReference r: return b is EntityReference rb && r.Id == rb.Id;
                case Money m: return b is Money mb && m.Value == mb.Value;
                default: return a.Equals(b);
            }
        }
    }
}
