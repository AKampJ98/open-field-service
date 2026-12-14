// Creates or updates the Power Fx formula columns in tables.mjs (CALCULATED): the line
// totals (BL08.10) and the invoice line's Extended Amount (BL14.4). Safe to run again.
//
// Run: node schema/formulas.mjs

import { get, post, request, label, q, log, publishAll } from "../lib/dataverse.mjs";
import { CALCULATED } from "./tables.mjs";
import { schemaName } from "./model.mjs";

for (const c of CALCULATED) {
  let existing = null;
  try { existing = await get(`EntityDefinitions(LogicalName=${q(c.table)})/Attributes(LogicalName=${q(c.name)})/Microsoft.Dynamics.CRM.DecimalAttributeMetadata?$select=MetadataId,FormulaDefinition,SourceType`); }
  catch (e) { if (e.status !== 404) throw e; }
  const body = {
    "@odata.type": "#Microsoft.Dynamics.CRM.DecimalAttributeMetadata",
    SchemaName: schemaName(c.name, c.display), DisplayName: label(c.display), Description: label(c.description),
    RequiredLevel: { Value: "None", CanBeChanged: true, ManagedPropertyLogicalName: "canmodifyrequirementlevelsettings" },
    SourceType: 3, FormulaDefinition: c.formula, Precision: 2, MinValue: -100000000000, MaxValue: 100000000000,
  };
  if (!existing) {
    await post(`EntityDefinitions(LogicalName=${q(c.table)})/Attributes`, body, { solution: true });
    log("+ formula", `${c.table}.${c.name}`);
  } else if (existing.FormulaDefinition !== c.formula) {
    const full = await get(`EntityDefinitions(LogicalName=${q(c.table)})/Attributes(${existing.MetadataId})/Microsoft.Dynamics.CRM.DecimalAttributeMetadata`);
    Object.assign(full, { FormulaDefinition: c.formula, Description: label(c.description), "@odata.type": "#Microsoft.Dynamics.CRM.DecimalAttributeMetadata" });
    await request("PUT", `EntityDefinitions(LogicalName=${q(c.table)})/Attributes(${existing.MetadataId})`, full, { solution: true, headers: { "MSCRM.MergeLabels": "true" } });
    log("~ formula", `${c.table}.${c.name}`);
  } else log("= formula", `${c.table}.${c.name}`);
}
await publishAll();
log("Done.");
