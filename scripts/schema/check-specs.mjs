// Compares the schema definitions (tables.mjs) with the approved table specifications
// (architecture/02-data-model/tables/*.md): every specified column must be defined,
// with the same kind of type and requirement, and nothing extra may be defined (D21).
//
// Run: node schema/check-specs.mjs

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { TABLES, CALCULATED } from "./tables.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const specDir = join(here, "..", "..", "architecture", "02-data-model", "tables");
const SKIP_TABLES = new Set(["ofs_organizationalunit"]); // Not in the first version (D25)
// Documented but not built yet: none at the moment.
const PLANNED_TABLES = new Set();
const PLANNED_COLUMNS = new Set();
// Requirement levels that differ from the spec's Required column on purpose.
const KNOWN_REQUIREMENT = {
  "ofs_bookableresourcebooking.ofs_bookingstatus": "BL05.1: the plugin fills it; only requirement, resource, start and end are business required",
  "ofs_bookableresourcebooking.ofs_duration": "BL05.1: the plugin calculates it",
  "ofs_workorder.ofs_name": "Autonumber: Dataverse fills it when the row is created, so the form must not require it",
  "ofs_invoice.ofs_invoicenumber": "Autonumber: Dataverse fills it when the row is created, so the form must not require it",
  "ofs_agreement.ofs_name": "Autonumber: Dataverse fills it when the row is created, so the form must not require it",
};
const SYSTEM = new Set(["ownerid", "statecode", "statuscode", "createdon", "modifiedon", "statecode / statuscode", "ownerid, statecode / statuscode", "createdon / modifiedon"]);

function specColumns(md) {
  const b = md.match(/^## B\.[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m);
  const rows = (b ? b[1] : "").split("\n").filter((l) => l.startsWith("|"));
  const header = rows[0].split("|").slice(1, -1).map((c) => c.trim());
  const idx = (n) => header.findIndex((h) => h.toLowerCase().startsWith(n));
  const iName = idx("logical name"), iType = Math.max(idx("type"), idx("data type")), iReq = idx("required");
  const out = [];
  for (const r of rows.slice(2)) {
    const c = r.split("|").slice(1, -1).map((x) => x.trim());
    for (const name of c[iName].split("/").map((s) => s.trim()).filter(Boolean)) out.push({ name, type: c[iType], req: c[iReq] });
  }
  return out;
}

function family(specType) {
  const t = specType.toLowerCase();
  if (t.startsWith("guid")) return "id";
  if (t.includes("calculated") || t.includes("formula column")) return "calculated"; // formulas.mjs builds both kinds of computed column
  if (t.startsWith("lookup")) return "lookup";
  if (t.startsWith("customer")) return "customer";
  if (t.startsWith("choice")) return "choice";
  if (t.startsWith("yes/no")) return "bool";
  if (t.startsWith("currency")) return "money";
  if (t.includes("multiline")) return "memo";
  if (t.includes("text")) return "string";
  if (t.startsWith("whole number")) return "int";
  if (t.startsWith("decimal")) return "decimal";
  if (t.includes("floating")) return "double";
  if (t.includes("date")) return "datetime";
  return "?";
}

let problems = 0;
const report = (msg) => { problems++; console.log("  ✗", msg); };
const defs = new Map(TABLES.map((t) => [t.name, t]));
const specFiles = readdirSync(specDir).filter((f) => f.startsWith("ofs_") && f.endsWith(".md")).map((f) => f.slice(0, -3)).filter((n) => !SKIP_TABLES.has(n) && !PLANNED_TABLES.has(n));

for (const name of specFiles) {
  const def = defs.get(name);
  if (!def) { report(`${name}: specified but not defined`); continue; }
  const cols = specColumns(readFileSync(join(specDir, `${name}.md`), "utf8"));
  const defCols = new Map([[def.primary.name, { type: def.primary.autoNumber ? "string" : "string", required: def.primary.required }], ...def.columns.map((c) => [c.name, c])]);
  for (const c of CALCULATED.filter((x) => x.table === name)) defCols.set(c.name, { type: "calculated" });
  const seen = new Set();
  for (const sc of cols) {
    if (SYSTEM.has(sc.name) || /ownerid|statecode|statuscode/.test(sc.name) || family(sc.type) === "id") continue;
    seen.add(sc.name);
    if (PLANNED_COLUMNS.has(`${name}.${sc.name}`) && !defCols.has(sc.name)) continue;
    const dc = defCols.get(sc.name);
    if (!dc) { report(`${name}.${sc.name}: in the spec (${sc.type}) but not defined`); continue; }
    const fam = family(sc.type);
    const defFam = dc.type === "money" ? "money" : dc.type;
    if (fam !== "?" && fam !== defFam) report(`${name}.${sc.name}: spec type "${sc.type}" vs defined ${dc.type}`);
    const specReq = /^yes\b/i.test(sc.req) || /^both/i.test(sc.req) || /^at creation/i.test(sc.req);
    const defReq = dc.required === "required";
    if (specReq !== defReq && !(dc.type === "calculated") && !KNOWN_REQUIREMENT[`${name}.${sc.name}`]) report(`  · ${name}.${sc.name}: spec requirement "${sc.req}" vs defined "${dc.required}"`);
  }
  for (const n of defCols.keys()) if (!seen.has(n)) report(`${name}.${n}: defined but not in the spec`);
}
for (const n of defs.keys()) if (!specFiles.includes(n)) report(`${n}: defined but has no spec`);
console.log(problems ? `${problems} problem(s).` : "Definitions match the specifications.");
process.exitCode = problems ? 1 : 0;
