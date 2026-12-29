// Building blocks for the schema definitions in tables.mjs and choices.mjs.
// Each helper returns a plain object that apply.mjs turns into Dataverse metadata
// and verify.mjs compares with the environment.

export const OPTION_PREFIX = 583120000; // Publisher option-value prefix 58312 × 10,000 (D20, D38)

// Choice options in label order: values from the publisher prefix (D20).
export const options = (labels) => labels.map((label, i) => ({ value: OPTION_PREFIX + i, label }));

// Cascade behaviours used by the specs.
export const CASCADE = {
  // Deleting the parent clears the lookup.
  referential: { Assign: "NoCascade", Delete: "RemoveLink", Merge: "NoCascade", Reparent: "NoCascade", Share: "NoCascade", Unshare: "NoCascade", RollupView: "NoCascade" },
  // The parent can't be deleted while children reference it.
  restrict: { Assign: "NoCascade", Delete: "Restrict", Merge: "NoCascade", Reparent: "NoCascade", Share: "NoCascade", Unshare: "NoCascade", RollupView: "NoCascade" },
  // Deleting the parent deletes the children.
  cascadeDelete: { Assign: "NoCascade", Delete: "Cascade", Merge: "NoCascade", Reparent: "NoCascade", Share: "NoCascade", Unshare: "NoCascade", RollupView: "NoCascade" },
  // Children follow the parent: deleted, assigned, shared and reparented with it.
  parental: { Assign: "Cascade", Delete: "Cascade", Merge: "NoCascade", Reparent: "Cascade", Share: "Cascade", Unshare: "Cascade", RollupView: "NoCascade" },
};

const base = (name, display, extra) => ({ name, display, required: "none", ...extra });

export const text = (name, display, maxLength, extra = {}) => base(name, display, { type: "string", maxLength, ...extra });
export const memo = (name, display, maxLength, extra = {}) => base(name, display, { type: "memo", maxLength, ...extra });
export const whole = (name, display, extra = {}) => base(name, display, { type: "int", format: "None", min: -2147483648, max: 2147483647, ...extra });
export const minutes = (name, display, extra = {}) => base(name, display, { type: "int", format: "Duration", min: 0, max: 2147483647, ...extra });
export const decimal = (name, display, precision, min, max, extra = {}) => base(name, display, { type: "decimal", precision, min, max, ...extra });
export const float = (name, display, precision, min, max, extra = {}) => base(name, display, { type: "double", precision, min, max, ...extra });
export const money = (name, display, extra = {}) => base(name, display, { type: "money", ...extra });
export const yesNo = (name, display, defaultValue, extra = {}) => base(name, display, { type: "bool", default: defaultValue, ...extra });
export const dateTime = (name, display, behavior, extra = {}) => base(name, display, { type: "datetime", behavior, ...extra });
export const dateOnly = (name, display, extra = {}) => base(name, display, { type: "datetime", behavior: "DateOnly", ...extra });
export const choice = (name, display, labels, extra = {}) => base(name, display, { type: "choice", options: options(labels), ...extra });
export const globalChoice = (name, display, optionSet, extra = {}) => base(name, display, { type: "choice", globalOptionSet: optionSet, ...extra });
// Dataverse always cascades Merge on relationships to account and contact, so merging
// two customers carries their related records along.
const mergeFor = (target, cascade) => (["account", "contact"].includes(target) ? { ...cascade, Merge: "Cascade" } : cascade);
export const lookup = (name, display, target, cascade, extra = {}) => base(name, display, { type: "lookup", target, cascade: mergeFor(target, cascade), ...extra });
export const customer = (name, display, cascade, extra = {}) => base(name, display, { type: "customer", targets: ["account", "contact"], cascade: mergeFor("account", cascade), ...extra });

// Requirement levels.
export const REQUIRED = { required: "required" };
export const RECOMMENDED = { required: "recommended" };

// Table definition.
export const table = (def) => ({
  ownership: "user",
  notes: false,
  activities: false, // D53: activities (email, phone calls, tasks) can be regarding the table; can't be switched off again
  audit: false,
  primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "required" },
  columns: [],
  ...def,
});

// SchemaName: the logical name with the display name's word casing where they match,
// for example ofs_workordertype + "Work Order Type" → ofs_WorkOrderType.
export function schemaName(logical, display) {
  const [prefix, rest] = logical.split(/_(.+)/);
  const words = (display ?? "").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("");
  if (rest && pascal.toLowerCase() === rest) return `${prefix}_${pascal}`;
  if (rest && rest.endsWith("id") && pascal.toLowerCase() + "id" === rest) return `${prefix}_${pascal}Id`;
  return logical;
}
