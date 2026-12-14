// Writes the package's starting data (build plan, "Package and starting data") as Configuration
// Migration tool files in src/package/StartingData: data_schema.xml, data.xml and [Content_Types].xml.
// The package build zips that folder into PkgAssets/data.zip, which ImportConfig.xml names as
// crmmigdataimportfile. The records come from data/starting-data.mjs, the same definitions
// data/seed.mjs applies to a development environment, with the same fixed ids.
//
// The package imports the data on first install only (src/package/PackageImportExtension.cs).
// The same records are written as C# to the plugins (Logic/StartingData.cs), for the Set up action
// that the setup flow calls when the solution is imported without the package (D48).
//
// Run after changing data/starting-data.mjs: node package/starting-data.mjs, then build the plugins.

import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TABLES } from "../schema/tables.mjs";
import { BOOKING_STATUSES, REQUIREMENT_STATUSES, BOOKING_SETUP_METADATA, WORK_HOUR_TEMPLATES, FIELD_SERVICE_SETTINGS } from "../data/starting-data.mjs";

const OUT = fileURLToPath(new URL("../../src/package/StartingData/", import.meta.url));
const PLUGIN_OUT = fileURLToPath(new URL("../../src/plugins/OpenFieldService.Plugins/Logic/StartingData.cs", import.meta.url));

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TYPE = { string: "string", memo: "string", choice: "optionsetvalue", bool: "bool", int: "number", lookup: "entityreference", datetime: "datetime" };

function table(name) {
  const t = TABLES.find((x) => x.name === name);
  if (!t) throw new Error(`Table ${name} is not defined in schema/tables.mjs`);
  return t;
}

function column(t, name) {
  if (t.primary.name === name) return { name, display: t.primary.display, type: "string" };
  const c = t.columns.find((x) => x.name === name);
  if (!c) throw new Error(`Column ${t.name}.${name} is not defined in schema/tables.mjs`);
  return c;
}

function value(c, v) {
  switch (c.type) {
    case "bool": return v ? "True" : "False";
    case "datetime": return String(v).includes("T") ? `${v}.0000000` : `${v}T00:00:00.0000000`; // a time zone independent date and time, or a date-only column (Cycle Start)
    default: return String(v);
  }
}

// Records per table, in import order: lookups point to tables imported earlier.
const statusName = (list, name) => list.find((s) => s.ofs_name === name);
const m = BOOKING_SETUP_METADATA;
const DATA = [
  ["ofs_bookingstatus", BOOKING_STATUSES.map(({ id, ...f }) => ({ id, fields: f }))],
  ["ofs_requirementstatus", REQUIREMENT_STATUSES.map(({ id, ...f }) => ({ id, fields: f }))],
  ["ofs_bookingsetupmetadata", [{ id: m.id, fields: {
    ofs_entitylogicalname: m.ofs_entitylogicalname,
    ofs_defaultbookingcommittedstatus: statusName(BOOKING_STATUSES, m.committed),
    ofs_defaultbookingcanceledstatus: statusName(BOOKING_STATUSES, m.canceled),
    ofs_defaultbookingcompletedstatus: statusName(BOOKING_STATUSES, m.completed),
    ofs_defaultrequirementactivestatus: statusName(REQUIREMENT_STATUSES, m.requirementActive),
    ofs_defaultrequirementcompletedstatus: statusName(REQUIREMENT_STATUSES, m.requirementCompleted),
    ofs_defaultrequirementcanceledstatus: statusName(REQUIREMENT_STATUSES, m.requirementCanceled),
    ...(m.ofs_defaultbookingduration ? { ofs_defaultbookingduration: m.ofs_defaultbookingduration } : {}),
  } }]],
  ["ofs_workhourtemplate", WORK_HOUR_TEMPLATES.map(({ id, rules, ...f }) => ({ id, fields: f }))],
  ["ofs_calendarrule", WORK_HOUR_TEMPLATES.flatMap((tpl) => tpl.rules.map(({ id, ...f }) => ({ id, fields: { ...f, ofs_workhourtemplate: tpl } })))],
  ["ofs_fieldservicesetting", [(({ id, ...f }) => ({ id, fields: f }))(FIELD_SERVICE_SETTINGS)]],
];

for (const [name, records] of DATA) {
  for (const r of records) for (const [k, v] of Object.entries(r.fields)) {
    if (v === undefined || v === null) throw new Error(`${name} ${r.id}: ${k} has no value`);
  }
}

// data_schema.xml: the tables and columns the data uses.
const schema = DATA.map(([name, records]) => {
  const t = table(name);
  const used = [...new Set(records.flatMap((r) => Object.keys(r.fields)))].map((k) => column(t, k));
  const fields = [`      <field displayname="${esc(t.display)}" name="${name}id" type="guid" primaryKey="true" />`,
    ...used.map((c) => `      <field displayname="${esc(c.display)}" name="${c.name}" type="${TYPE[c.type] ?? "string"}"${c.type === "lookup" ? ` lookupType="${c.target}"` : ""} customfield="true" />`)];
  return `  <entity name="${name}" displayname="${esc(t.display)}" primaryidfield="${name}id" primarynamefield="${t.primary.name}" disableplugins="false">\n    <fields>\n${fields.join("\n")}\n    </fields>\n    <relationships />\n  </entity>`;
}).join("\n");

// data.xml: the records, with their fixed ids.
const data = DATA.map(([name, records]) => {
  const t = table(name);
  const rows = records.map((r) => {
    const fields = Object.entries(r.fields).map(([k, v]) => {
      const c = column(t, k);
      if (c.type === "lookup") return `        <field name="${k}" value="${v.id}" lookupentity="${c.target}" lookupentityname="${esc(v.ofs_name)}" />`;
      return `        <field name="${k}" value="${esc(value(c, v))}" />`;
    });
    return `      <record id="${r.id}">\n${fields.join("\n")}\n      </record>`;
  });
  return `  <entity name="${name}" displayname="${esc(t.display)}">\n    <records>\n${rows.join("\n")}\n    </records>\n    <m2mrelationships />\n  </entity>`;
}).join("\n");

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}data_schema.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<entities>\n${schema}\n</entities>\n`);
writeFileSync(`${OUT}data.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<entities xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n${data}\n</entities>\n`);
writeFileSync(`${OUT}[Content_Types].xml`, `<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/octet-stream" /></Types>\n`);
// Logic/StartingData.cs: the same records for the Set up action, in the same order.
const cs = (c, v) => {
  switch (c.type) {
    case "string": case "memo": return JSON.stringify(String(v));
    case "choice": return `new OptionSetValue(${Number(v)})`;
    case "bool": return v ? "true" : "false";
    case "int": return String(Number(v));
    case "lookup": return `new EntityReference("${c.target}", new Guid("${v.id}"))`;
    case "datetime": {
      const [d, t = "00:00:00"] = String(v).split("T");
      const [y, mo, da] = d.split("-").map(Number), [h, mi, se] = t.split(":").map(Number);
      return `new DateTime(${y}, ${mo}, ${da}, ${h}, ${mi}, ${se || 0}, DateTimeKind.Unspecified)`;
    }
    default: throw new Error(`Column ${c.name}: type ${c.type} isn't handled for the plugins`);
  }
};
const records = DATA.flatMap(([name, list]) => {
  const t = table(name);
  return list.map((r) => {
    const fields = Object.entries(r.fields).map(([k, v]) => `                [${JSON.stringify(k)}] = ${cs(column(t, k), v)},`);
    return `            yield return new Entity("${name}", new Guid("${r.id}"))\n            {\n${fields.join("\n")}\n            };`;
  });
});
writeFileSync(PLUGIN_OUT, `// Written by scripts/package/starting-data.mjs from scripts/data/starting-data.mjs. Don't edit by hand.
using System;
using System.Collections.Generic;
using Microsoft.Xrm.Sdk;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>The starting data, the same records and ids the package imports, in import order.</summary>
    internal static class StartingData
    {
        public static IEnumerable<Entity> Records()
        {
${records.join("\n")}
        }
    }
}
`);

console.log(`Wrote starting data to ${OUT}: ${DATA.map(([n, r]) => `${r.length} ${n}`).join(", ")}.`);
