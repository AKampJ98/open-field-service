// Verifies the Dataverse schema against choices.mjs and tables.mjs, property by
// property: tables, ownership, notes, auditing, columns, types, requirement levels,
// lengths, ranges, formats, date behaviours, choices and defaults, lookup targets,
// cascade rules, and that nothing extra exists and everything is in the solution.
//
// Run: node schema/verify.mjs [table ...]

import { get, getAll, q, SOLUTION } from "../lib/dataverse.mjs";
import { GLOBAL_CHOICES } from "./choices.mjs";
import { TABLES, CALCULATED } from "./tables.mjs";

const only = new Set(process.argv.slice(2));
const tables = TABLES.filter((t) => !only.size || only.has(t.name));
let problems = 0, checks = 0;
const bad = (msg) => { problems++; console.log("  ✗", msg); };
const eq = (what, have, want) => { checks++; if (JSON.stringify(have) !== JSON.stringify(want)) bad(`${what}: ${JSON.stringify(have)} ≠ expected ${JSON.stringify(want)}`); };
const textOf = (l) => l?.UserLocalizedLabel?.Label ?? l?.LocalizedLabels?.[0]?.Label;
const REQ = { none: "None", recommended: "Recommended", required: "ApplicationRequired" };
const TYPE = { string: "String", memo: "Memo", int: "Integer", decimal: "Decimal", double: "Double", money: "Money", bool: "Boolean", datetime: "DateTime", choice: "Picklist", lookup: "Lookup", customer: "Customer" };

// Global choices
for (const gc of GLOBAL_CHOICES) {
  const os = await get(`GlobalOptionSetDefinitions(Name=${q(gc.name)})`);
  eq(`choice ${gc.name} options`, os.Options.map((o) => [o.Value, textOf(o.Label)]), gc.options.map((o) => [o.value, o.label]));
}

// Solution components (tables)
const solution = (await get(`solutions?$select=solutionid&$filter=uniquename eq ${q(SOLUTION)}`)).value[0];
const comps = await getAll(`solutioncomponents?$select=objectid,componenttype&$filter=_solutionid_value eq ${solution.solutionid} and componenttype eq 1`);
const inSolution = new Set(comps.map((c) => c.objectid));

const cast = async (t, type, select, expand = "") =>
  new Map((await get(`EntityDefinitions(LogicalName=${q(t)})/Attributes/Microsoft.Dynamics.CRM.${type}?$select=LogicalName,${select}${expand}`)).value.map((a) => [a.LogicalName, a]));

for (const t of tables) {
  console.log(t.name);
  let ent;
  try {
    ent = await get(`EntityDefinitions(LogicalName=${q(t.name)})?$select=MetadataId,OwnershipType,HasNotes,IsAuditEnabled,PrimaryNameAttribute,DisplayName,DisplayCollectionName&$expand=Attributes($select=LogicalName,AttributeType,RequiredLevel,DisplayName,IsCustomAttribute,AttributeOf,IsPrimaryName)`);
  } catch (e) { bad(`${t.name}: table missing`); continue; }
  checks++; if (!inSolution.has(ent.MetadataId)) bad(`${t.name}: not in solution ${SOLUTION}`);
  eq(`${t.name} ownership`, ent.OwnershipType, t.ownership === "org" ? "OrganizationOwned" : "UserOwned");
  eq(`${t.name} display`, [textOf(ent.DisplayName), textOf(ent.DisplayCollectionName)], [t.display, t.plural]);
  eq(`${t.name} notes`, ent.HasNotes, t.notes);
  eq(`${t.name} auditing`, ent.IsAuditEnabled.Value, t.audit);
  eq(`${t.name} primary name`, ent.PrimaryNameAttribute, t.primary.name);

  const attrs = new Map(ent.Attributes.map((a) => [a.LogicalName, a]));
  const strings = await cast(t.name, "StringAttributeMetadata", "MaxLength,AutoNumberFormat");
  const memos = await cast(t.name, "MemoAttributeMetadata", "MaxLength");
  const ints = await cast(t.name, "IntegerAttributeMetadata", "MinValue,MaxValue,Format");
  const decs = await cast(t.name, "DecimalAttributeMetadata", "Precision,MinValue,MaxValue");
  const dbls = await cast(t.name, "DoubleAttributeMetadata", "Precision,MinValue,MaxValue");
  const bools = await cast(t.name, "BooleanAttributeMetadata", "DefaultValue");
  const dates = await cast(t.name, "DateTimeAttributeMetadata", "Format,DateTimeBehavior");
  const picks = await cast(t.name, "PicklistAttributeMetadata", "DefaultFormValue", "&$expand=OptionSet($select=Options,IsGlobal),GlobalOptionSet($select=Name)");
  const lookups = await cast(t.name, "LookupAttributeMetadata", "Targets");
  const rels = new Map((await get(`EntityDefinitions(LogicalName=${q(t.name)})/ManyToOneRelationships?$select=SchemaName,ReferencingAttribute,ReferencedEntity,CascadeConfiguration`)).value.map((r) => [`${r.ReferencingAttribute}|${r.ReferencedEntity}`, r]));

  const cols = [{ ...t.primary, type: "string" }, ...t.columns];
  for (const c of cols) {
    const a = attrs.get(c.name);
    const id = `${t.name}.${c.name}`;
    if (!a) { bad(`${id}: column missing`); continue; }
    eq(`${id} type`, a.AttributeType, TYPE[c.type]);
    eq(`${id} display`, textOf(a.DisplayName), c.display);
    eq(`${id} required`, a.RequiredLevel.Value, REQ[c.required ?? "none"]);
    if (c.type === "string") eq(`${id} length/autonumber`, [strings.get(c.name)?.MaxLength, strings.get(c.name)?.AutoNumberFormat || null], [c.maxLength, c.autoNumber ?? null]);
    if (c.type === "memo") eq(`${id} length`, memos.get(c.name)?.MaxLength, c.maxLength);
    if (c.type === "int") { const m = ints.get(c.name); eq(`${id} format/range`, [m?.Format, m?.MinValue, m?.MaxValue], [c.format, c.min, c.max]); }
    if (c.type === "decimal") { const m = decs.get(c.name); eq(`${id} precision/range`, [m?.Precision, m?.MinValue, m?.MaxValue], [c.precision, c.min, c.max]); }
    if (c.type === "double") { const m = dbls.get(c.name); eq(`${id} precision/range`, [m?.Precision, m?.MinValue, m?.MaxValue], [c.precision, c.min, c.max]); }
    if (c.type === "bool") eq(`${id} default`, bools.get(c.name)?.DefaultValue, c.default);
    if (c.type === "datetime") { const m = dates.get(c.name); eq(`${id} format/behaviour`, [m?.Format, m?.DateTimeBehavior?.Value], [c.behavior === "DateOnly" ? "DateOnly" : "DateAndTime", c.behavior]); }
    if (c.type === "choice") {
      const m = picks.get(c.name);
      const opts = c.globalOptionSet ? GLOBAL_CHOICES.find((g) => g.name === c.globalOptionSet).options : c.options;
      const defVal = c.defaultLabel ? opts.find((o) => o.label === c.defaultLabel).value : null;
      eq(`${id} default`, m?.DefaultFormValue === -1 ? null : m?.DefaultFormValue ?? null, defVal);
      if (c.globalOptionSet) eq(`${id} global choice`, m?.GlobalOptionSet?.Name, c.globalOptionSet);
      else eq(`${id} options`, m?.OptionSet?.Options.map((o) => [o.Value, textOf(o.Label)]), c.options.map((o) => [o.value, o.label]));
    }
    if (c.type === "lookup") {
      eq(`${id} target`, lookups.get(c.name)?.Targets, [c.target]);
      const r = rels.get(`${c.name}|${c.target}`);
      if (!r) bad(`${id}: relationship to ${c.target} missing`);
      else for (const [k, v] of Object.entries(c.cascade)) eq(`${id} cascade ${k}`, r.CascadeConfiguration[k], v);
    }
    if (c.type === "customer") {
      eq(`${id} targets`, [...(lookups.get(c.name)?.Targets ?? [])].sort(), [...c.targets].sort());
      for (const target of c.targets) {
        const r = rels.get(`${c.name}|${target}`);
        if (!r) bad(`${id}: relationship to ${target} missing`);
        else for (const [k, v] of Object.entries(c.cascade)) eq(`${id} → ${target} cascade ${k}`, r.CascadeConfiguration[k], v);
      }
    }
  }

  // Nothing extra (D21): custom columns not defined, ignoring platform-generated companions.
  const defined = new Set([...cols.map((c) => c.name), ...CALCULATED.filter((x) => x.table === t.name).flatMap((x) => [x.name, `${x.name}_base`, `${x.name}_date`, `${x.name}_state`])]);
  for (const a of ent.Attributes) {
    if (!a.IsCustomAttribute || a.AttributeOf || !a.LogicalName.startsWith("ofs_")) continue;
    if (a.LogicalName === `${t.name}id` || a.LogicalName.endsWith("_base")) continue;
    checks++; if (!defined.has(a.LogicalName)) bad(`${t.name}.${a.LogicalName}: exists but isn't defined`);
  }
  for (const m of t.manyToMany ?? []) {
    checks++;
    try { await get(`RelationshipDefinitions(SchemaName=${q(m.name)})`); } catch { bad(`${m.name}: many-to-many missing`); }
  }
}
console.log(`${checks} checks, ${problems} problem(s).`);
process.exitCode = problems ? 1 : 0;
