// Creates or updates the Open Field Service schema in Dataverse from choices.mjs and
// tables.mjs, inside the OpenFieldService solution. Safe to run again: existing
// components are compared and only changed properties are updated.
//
// Run: node schema/apply.mjs [table ...]   (no arguments = all tables)

import { get, post, request, label, q, log, publishAll, DataverseError } from "../lib/dataverse.mjs";
import { GLOBAL_CHOICES } from "./choices.mjs";
import { TABLES, EXTENSIONS } from "./tables.mjs";
import { schemaName, OPTION_PREFIX } from "./model.mjs";

const only = new Set(process.argv.slice(2));
const tables = TABLES.filter((t) => !only.size || only.has(t.name));
const stats = { created: 0, updated: 0, unchanged: 0 };

const REQ = { none: "None", recommended: "Recommended", required: "ApplicationRequired" };
const reqLevel = (r) => ({ Value: REQ[r ?? "none"], CanBeChanged: true, ManagedPropertyLogicalName: "canmodifyrequirementlevelsettings" });
const textOf = (lbl) => lbl?.UserLocalizedLabel?.Label ?? lbl?.LocalizedLabels?.[0]?.Label;
const ODATA = (t) => `Microsoft.Dynamics.CRM.${t}`;

// ---------- Global choices ----------
const globalIds = new Map();
async function ensureGlobalChoices() {
  for (const gc of GLOBAL_CHOICES) {
    let existing = null;
    try { existing = await get(`GlobalOptionSetDefinitions(Name=${q(gc.name)})`); } catch (e) { if (e.status !== 404) throw e; }
    if (!existing) {
      await post("GlobalOptionSetDefinitions", {
        "@odata.type": ODATA("OptionSetMetadata"), Name: gc.name, DisplayName: label(gc.display), Description: label(gc.description),
        OptionSetType: "Picklist", IsGlobal: true,
        Options: gc.options.map((o) => ({ Value: o.value, Label: label(o.label) })),
      }, { solution: true });
      existing = await get(`GlobalOptionSetDefinitions(Name=${q(gc.name)})`);
      log("Created global choice", gc.name); stats.created++;
    } else {
      let changed = false;
      const have = new Map(existing.Options.map((o) => [o.Value, textOf(o.Label)]));
      for (const o of gc.options) {
        if (!have.has(o.value)) { await post("InsertOptionValue", { OptionSetName: gc.name, Value: o.value, Label: label(o.label), SolutionUniqueName: "OpenFieldService" }); changed = true; }
        else if (have.get(o.value) !== o.label) { await post("UpdateOptionValue", { OptionSetName: gc.name, Value: o.value, Label: label(o.label), MergeLabels: true, SolutionUniqueName: "OpenFieldService" }); changed = true; }
      }
      changed ? (stats.updated++, log("Updated global choice", gc.name)) : stats.unchanged++;
    }
    globalIds.set(gc.name, existing.MetadataId);
  }
}

// ---------- Attribute metadata ----------
function attributeBody(table, col, isPrimary = false) {
  const common = {
    SchemaName: schemaName(col.name, col.display),
    DisplayName: label(col.display),
    Description: label(col.description ?? ""),
    RequiredLevel: reqLevel(col.required),
    ...(col.secured ? { IsSecured: true } : {}),
  };
  switch (col.type) {
    case "string":
      return { "@odata.type": ODATA("StringAttributeMetadata"), ...common, MaxLength: col.maxLength, FormatName: { Value: "Text" },
        ...(isPrimary ? { IsPrimaryName: true } : {}), ...(col.autoNumber ? { AutoNumberFormat: col.autoNumber } : {}) };
    case "memo":
      // D53: Format RichText makes the form show the rich text editor (Knowledge Article content).
      return { "@odata.type": ODATA("MemoAttributeMetadata"), ...common, MaxLength: col.maxLength, Format: col.format ?? "TextArea", ...(col.format ? { FormatName: { Value: col.format } } : {}) };
    case "int":
      return { "@odata.type": ODATA("IntegerAttributeMetadata"), ...common, Format: col.format, MinValue: col.min, MaxValue: col.max };
    case "decimal":
      return { "@odata.type": ODATA("DecimalAttributeMetadata"), ...common, Precision: col.precision, MinValue: col.min, MaxValue: col.max };
    case "double":
      return { "@odata.type": ODATA("DoubleAttributeMetadata"), ...common, Precision: col.precision, MinValue: col.min, MaxValue: col.max };
    case "money":
      return { "@odata.type": ODATA("MoneyAttributeMetadata"), ...common, PrecisionSource: 2 };
    case "bool":
      return { "@odata.type": ODATA("BooleanAttributeMetadata"), ...common, DefaultValue: col.default,
        OptionSet: { "@odata.type": ODATA("BooleanOptionSetMetadata"), TrueOption: { Value: 1, Label: label("Yes") }, FalseOption: { Value: 0, Label: label("No") } } };
    case "datetime":
      return { "@odata.type": ODATA("DateTimeAttributeMetadata"), ...common,
        Format: col.behavior === "DateOnly" ? "DateOnly" : "DateAndTime", DateTimeBehavior: { Value: col.behavior } };
    case "choice": {
      const body = { "@odata.type": ODATA("PicklistAttributeMetadata"), ...common, DefaultFormValue: defaultChoiceValue(col) ?? -1 };
      if (col.globalOptionSet) body["GlobalOptionSet@odata.bind"] = `/GlobalOptionSetDefinitions(${globalIds.get(col.globalOptionSet)})`;
      else body.OptionSet = { "@odata.type": ODATA("OptionSetMetadata"), IsGlobal: false, OptionSetType: "Picklist", Options: col.options.map((o) => ({ Value: o.value, Label: label(o.label) })) };
      return body;
    }
    default:
      throw new Error(`No attribute body for type ${col.type} (${table.name}.${col.name})`);
  }
}

function defaultChoiceValue(col) {
  if (!col.defaultLabel) return null;
  const opts = col.globalOptionSet ? GLOBAL_CHOICES.find((g) => g.name === col.globalOptionSet).options : col.options;
  const o = opts.find((x) => x.label === col.defaultLabel);
  if (!o) throw new Error(`Default ${col.defaultLabel} not in options of ${col.name}`);
  return o.value;
}

// ---------- Tables ----------
async function entityOrNull(name) {
  try { return await get(`EntityDefinitions(LogicalName=${q(name)})?$select=MetadataId,LogicalName,OwnershipType,HasNotes,IsAuditEnabled,PrimaryNameAttribute`); }
  catch (e) { if (e.status === 404) return null; throw e; }
}

async function ensureTable(t) {
  let ent = await entityOrNull(t.name);
  if (!ent) {
    const primary = { ...t.primary, type: "string" };
    await post("EntityDefinitions", {
      "@odata.type": ODATA("EntityMetadata"),
      SchemaName: schemaName(t.name, t.display),
      DisplayName: label(t.display), DisplayCollectionName: label(t.plural), Description: label(t.description ?? ""),
      OwnershipType: t.ownership === "org" ? "OrganizationOwned" : "UserOwned",
      IsActivity: false, HasActivities: t.activities, HasNotes: t.notes,
      IsAuditEnabled: { Value: t.audit, CanBeChanged: true, ManagedPropertyLogicalName: "canmodifyauditsettings" },
      PrimaryNameAttribute: t.primary.name,
      Attributes: [attributeBody(t, primary, true)],
    }, { solution: true });
    log("Created table", t.name); stats.created++;
    ent = await entityOrNull(t.name);
  } else {
    const wantOwn = t.ownership === "org" ? "OrganizationOwned" : "UserOwned";
    if (ent.OwnershipType !== wantOwn) throw new Error(`${t.name} is ${ent.OwnershipType}; expected ${wantOwn}. Ownership can't be changed.`);
    if (ent.PrimaryNameAttribute !== t.primary.name) throw new Error(`${t.name} primary name is ${ent.PrimaryNameAttribute}; expected ${t.primary.name}.`);
    const full = await get(`EntityDefinitions(${ent.MetadataId})`);
    let changed = false;
    if (textOf(full.DisplayName) !== t.display) { full.DisplayName = label(t.display); changed = true; }
    if (textOf(full.DisplayCollectionName) !== t.plural) { full.DisplayCollectionName = label(t.plural); changed = true; }
    if ((textOf(full.Description) ?? "") !== (t.description ?? "")) { full.Description = label(t.description ?? ""); changed = true; }
    if (t.notes && !full.HasNotes) { full.HasNotes = true; changed = true; }
    // D53: once on, activities can't be switched off, so this only ever switches them on.
    if (t.activities && !full.HasActivities) { full.HasActivities = true; changed = true; }
    if (full.IsAuditEnabled.Value !== t.audit) { full.IsAuditEnabled.Value = t.audit; changed = true; }
    // D43: tables found by scanning in the app's search are in Dataverse search.
    if (t.search && !full.SyncToExternalSearchIndex) { full.SyncToExternalSearchIndex = true; changed = true; }
    if (changed) {
      await request("PUT", `EntityDefinitions(${ent.MetadataId})`, full, { solution: true, headers: { "MSCRM.MergeLabels": "true" } });
      log("Updated table", t.name); stats.updated++;
    } else stats.unchanged++;
  }
  // Primary name: keep display, length, requirement and autonumber in step.
  await ensureAttribute(t, { ...t.primary, type: "string" }, true);
}

// ---------- Columns ----------
async function attributeOrNull(table, name) {
  try { return await get(`EntityDefinitions(LogicalName=${q(table)})/Attributes(LogicalName=${q(name)})`); }
  catch (e) { if (e.status === 404) return null; throw e; }
}

async function ensureAttribute(t, col, isPrimary = false) {
  const existing = await attributeOrNull(t.name, col.name);
  const body = attributeBody(t, col, isPrimary);
  if (!existing) {
    if (isPrimary) throw new Error(`Primary name ${col.name} missing on ${t.name}`);
    await post(`EntityDefinitions(LogicalName=${q(t.name)})/Attributes`, body, { solution: true });
    log("  + column", `${t.name}.${col.name}`); stats.created++;
    return;
  }
  const typeName = existing["@odata.type"].replace("#", "");
  const full = await get(`EntityDefinitions(LogicalName=${q(t.name)})/Attributes(LogicalName=${q(col.name)})/${typeName}${col.type === "choice" ? "?$expand=OptionSet,GlobalOptionSet" : ""}`);
  const diffs = [];
  const set = (prop, want, have = full[prop]) => { if (JSON.stringify(have) !== JSON.stringify(want)) { diffs.push(prop); full[prop] = want; } };
  if (textOf(full.DisplayName) !== col.display) { diffs.push("DisplayName"); full.DisplayName = label(col.display); }
  if ((textOf(full.Description) ?? "") !== (col.description ?? "")) { diffs.push("Description"); full.Description = label(col.description ?? ""); }
  if (full.RequiredLevel.Value !== REQ[col.required ?? "none"]) { diffs.push("RequiredLevel"); full.RequiredLevel.Value = REQ[col.required ?? "none"]; }
  set("IsSecured", !!col.secured, !!full.IsSecured); // D52: column security (the maps key)
  if (["string", "memo"].includes(col.type)) set("MaxLength", col.maxLength);
  if (col.type === "string") set("AutoNumberFormat", col.autoNumber ?? "", full.AutoNumberFormat ?? "");
  if (col.type === "int") { set("MinValue", col.min); set("MaxValue", col.max); set("Format", col.format); }
  if (["decimal", "double"].includes(col.type)) { set("MinValue", col.min); set("MaxValue", col.max); set("Precision", col.precision); }
  if (col.type === "bool") set("DefaultValue", col.default);
  if (col.type === "datetime" && full.DateTimeBehavior?.Value !== col.behavior) throw new Error(`${t.name}.${col.name} has behaviour ${full.DateTimeBehavior?.Value}; expected ${col.behavior}. It can't be changed after creation.`);
  if (col.type === "choice") {
    set("DefaultFormValue", defaultChoiceValue(col) ?? -1, full.DefaultFormValue ?? -1);
    if (!col.globalOptionSet) await ensureLocalOptions(t.name, col, full.OptionSet);
    delete full.OptionSet; delete full.GlobalOptionSet;
  }
  if (!diffs.length) { stats.unchanged++; return; }
  full["@odata.type"] = `#${typeName}`;
  await request("PUT", `EntityDefinitions(LogicalName=${q(t.name)})/Attributes(${full.MetadataId})`, full, { solution: true, headers: { "MSCRM.MergeLabels": "true" } });
  log("  ~ column", `${t.name}.${col.name}`, diffs.join(", ")); stats.updated++;
}

async function ensureLocalOptions(tableName, col, optionSet) {
  const have = new Map(optionSet.Options.map((o) => [o.Value, textOf(o.Label)]));
  for (const o of col.options) {
    if (!have.has(o.value)) await post("InsertOptionValue", { EntityLogicalName: tableName, AttributeLogicalName: col.name, Value: o.value, Label: label(o.label), SolutionUniqueName: "OpenFieldService" });
    else if (have.get(o.value) !== o.label) await post("UpdateOptionValue", { EntityLogicalName: tableName, AttributeLogicalName: col.name, Value: o.value, Label: label(o.label), MergeLabels: true, SolutionUniqueName: "OpenFieldService" });
  }
}

// ---------- Lookups and relationships ----------
const relName = (t, col) => `ofs_${t.name.replace(/^ofs_/, "")}_${col.name.replace(/^ofs_/, "")}`;

async function relationshipOrNull(schema) {
  try { return await get(`RelationshipDefinitions(SchemaName=${q(schema)})`); }
  catch (e) { if (e.status === 404) return null; throw e; }
}

async function ensureLookup(t, col) {
  const schema = relName(t, col);
  const rel = await relationshipOrNull(schema);
  const cascade = { "@odata.type": ODATA("CascadeConfiguration"), ...col.cascade };
  if (!rel) {
    const existingAttr = await attributeOrNull(t.name, col.name);
    if (existingAttr) throw new Error(`${t.name}.${col.name} exists without relationship ${schema}`);
    await post("RelationshipDefinitions", {
      "@odata.type": ODATA("OneToManyRelationshipMetadata"),
      SchemaName: schema,
      ReferencedEntity: col.target, ReferencedAttribute: `${col.target}id`, ReferencingEntity: t.name,
      CascadeConfiguration: cascade,
      AssociatedMenuConfiguration: { Behavior: "UseCollectionName", Group: "Details", Order: 10000 },
      Lookup: {
        "@odata.type": ODATA("LookupAttributeMetadata"),
        SchemaName: schemaName(col.name, col.display), DisplayName: label(col.display), Description: label(col.description ?? ""),
        RequiredLevel: reqLevel(col.required),
      },
    }, { solution: true });
    log("  + lookup", `${t.name}.${col.name} → ${col.target}`); stats.created++;
    return;
  }
  let changed = false;
  for (const [k, v] of Object.entries(col.cascade)) if (rel.CascadeConfiguration[k] !== v) { rel.CascadeConfiguration[k] = v; changed = true; }
  if (changed) {
    await request("PUT", `RelationshipDefinitions(${rel.MetadataId})`, rel, { solution: true });
    log("  ~ relationship", schema, "cascade"); stats.updated++;
  }
  const attr = await get(`EntityDefinitions(LogicalName=${q(t.name)})/Attributes(LogicalName=${q(col.name)})/Microsoft.Dynamics.CRM.LookupAttributeMetadata`);
  const diffs = [];
  if (textOf(attr.DisplayName) !== col.display) { attr.DisplayName = label(col.display); diffs.push("DisplayName"); }
  if (attr.RequiredLevel.Value !== REQ[col.required ?? "none"]) { attr.RequiredLevel.Value = REQ[col.required ?? "none"]; diffs.push("RequiredLevel"); }
  if (diffs.length) {
    attr["@odata.type"] = "#Microsoft.Dynamics.CRM.LookupAttributeMetadata";
    await request("PUT", `EntityDefinitions(LogicalName=${q(t.name)})/Attributes(${attr.MetadataId})`, attr, { solution: true, headers: { "MSCRM.MergeLabels": "true" } });
    log("  ~ lookup", `${t.name}.${col.name}`, diffs.join(", ")); stats.updated++;
  } else if (!changed) stats.unchanged++;
}

async function ensureCustomer(t, col) {
  const existing = await attributeOrNull(t.name, col.name);
  if (existing) { stats.unchanged++; return; }
  const short = col.name.replace(/^ofs_/, "");
  await post("CreateCustomerRelationships", {
    OneToManyRelationships: col.targets.map((target) => ({
      SchemaName: `ofs_${t.name.replace(/^ofs_/, "")}_${short}_${target}`,
      ReferencedEntity: target, ReferencingEntity: t.name,
      CascadeConfiguration: col.cascade,
      AssociatedMenuConfiguration: { Behavior: "UseCollectionName", Group: "Details", Order: 10000 },
    })),
    Lookup: {
      "@odata.type": ODATA("ComplexLookupAttributeMetadata"),
      AttributeType: "Customer", AttributeTypeName: { Value: "CustomerType" },
      SchemaName: schemaName(col.name, col.display), DisplayName: label(col.display), Description: label(col.description ?? ""),
      RequiredLevel: reqLevel(col.required),
    },
    SolutionUniqueName: "OpenFieldService",
  });
  log("  + customer lookup", `${t.name}.${col.name}`); stats.created++;
}

async function ensureManyToMany(t, m) {
  if (await relationshipOrNull(m.name)) { stats.unchanged++; return; }
  await post("RelationshipDefinitions", {
    "@odata.type": ODATA("ManyToManyRelationshipMetadata"),
    SchemaName: m.name, IntersectEntityName: m.name,
    Entity1LogicalName: t.name, Entity2LogicalName: m.other,
    Entity1AssociatedMenuConfiguration: { Behavior: "UseCollectionName", Group: "Details", Order: 10000 },
    Entity2AssociatedMenuConfiguration: { Behavior: "UseCollectionName", Group: "Details", Order: 10000 },
  }, { solution: true });
  log("  + many-to-many", m.name); stats.created++;
}

// ---------- Status reasons ----------
async function ensureStatusReasons(t) {
  if (!t.statusReasons) return;
  const sc = await get(`EntityDefinitions(LogicalName=${q(t.name)})/Attributes(LogicalName='statuscode')/Microsoft.Dynamics.CRM.StatusAttributeMetadata?$expand=OptionSet`);
  const opts = sc.OptionSet.Options;
  const want = [...t.statusReasons.active.map((l) => ({ label: l, state: 0 })), ...t.statusReasons.inactive.map((l) => ({ label: l, state: 1 }))];
  let extra = 0;
  for (const w of want) {
    const sameState = opts.filter((o) => o.State === w.state);
    if (opts.some((o) => textOf(o.Label) === w.label && o.State === w.state)) continue;
    const platformDefault = sameState.find((o) => o.Value === (w.state === 0 ? 1 : 2) && ["Active", "Inactive"].includes(textOf(o.Label)));
    if (platformDefault) {
      await post("UpdateOptionValue", { EntityLogicalName: t.name, AttributeLogicalName: "statuscode", Value: platformDefault.Value, Label: label(w.label), MergeLabels: true, SolutionUniqueName: "OpenFieldService" });
      platformDefault.Label = label(w.label);
      log("  ~ status reason", t.name, platformDefault.Value, "→", w.label);
    } else {
      const value = OPTION_PREFIX + extra++;
      await post("InsertStatusValue", { EntityLogicalName: t.name, AttributeLogicalName: "statuscode", Value: value, Label: label(w.label), StateCode: w.state, SolutionUniqueName: "OpenFieldService" });
      log("  + status reason", t.name, value, w.label);
    }
    stats.updated++;
  }
}

// ---------- Run ----------
try {
  await ensureGlobalChoices();
  for (const t of tables) await ensureTable(t);
  for (const t of tables) for (const col of t.columns.filter((c) => !["lookup", "customer"].includes(c.type))) await ensureAttribute(t, col);
  for (const t of tables) {
    for (const col of t.columns.filter((c) => c.type === "lookup")) await ensureLookup(t, col);
    for (const col of t.columns.filter((c) => c.type === "customer")) await ensureCustomer(t, col);
    for (const m of t.manyToMany ?? []) await ensureManyToMany(t, m);
    await ensureStatusReasons(t);
  }
  // Columns and lookups added to standard tables (account, queue), which are otherwise left as they are.
  for (const x of EXTENSIONS.filter((e) => !only.size || only.has(e.name))) {
    for (const col of x.columns.filter((c) => c.type !== "lookup")) await ensureAttribute(x, col);
    for (const col of x.columns.filter((c) => c.type === "lookup")) await ensureLookup(x, col);
  }
  log("Publishing customizations…");
  await publishAll();
  log(`Done. Created ${stats.created}, updated ${stats.updated}, unchanged ${stats.unchanged}.`);
} catch (e) {
  console.error(e instanceof DataverseError ? e.message : e);
  process.exitCode = 1;
}
