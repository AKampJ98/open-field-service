// Applies views.mjs: the columns of each table's standard views, and the additional views
// named by logic specifications (created or updated by name). Publishes the tables.
//
// Run: node ui/deploy-views.mjs [table ...]

import { get, post, patch, q, log } from "../lib/dataverse.mjs";
import { VIEW_COLUMNS, EXTRA_VIEWS } from "./views.mjs";

const only = new Set(process.argv.slice(2));
const touched = new Set();
const otcCache = new Map();
async function objectTypeCode(table) {
  if (!otcCache.has(table)) otcCache.set(table, (await get(`EntityDefinitions(LogicalName=${q(table)})?$select=ObjectTypeCode,PrimaryIdAttribute`)));
  return otcCache.get(table);
}
const existsCache = new Map();
async function hasColumn(table, column) {
  if (!existsCache.has(table)) existsCache.set(table, new Set((await get(`EntityDefinitions(LogicalName=${q(table)})/Attributes?$select=LogicalName`)).value.map((a) => a.LogicalName)));
  return existsCache.get(table).has(column);
}

const width = (c) => (/name$|description$/.test(c) || c.includes(".") ? 200 : 125);
const layout = (otc, primaryId, jump, cols, control) =>
  `<grid name="resultset" object="${otc}" jump="${jump}" select="1" icon="1" preview="1"><row name="result" id="${primaryId}">${cols.map((c) => `<cell name="${c}" width="${width(c)}" />`).join("")}</row>${control ? controlXml(control) : ""}</grid>`;

/** A code component in place of the grid, for this view only, on web, tablet and phone. The first control is the standard grid every list starts with. */
const controlXml = ({ name, dataSet }) => `<controlDescriptions><controlDescription><customControl id="{E7A81278-8635-4d9e-8D4D-59480B391C5B}"><parameters /></customControl>`
  + [0, 1, 2].map((f) => `<customControl formFactor="${f}" name="${name}"><parameters><data-set name="${dataSet}"><columnsDefaultView /></data-set></parameters></customControl>`).join("")
  + `</controlDescription></controlDescriptions>`;

async function standardViews(table, def) {
  const { ObjectTypeCode: otc, PrimaryIdAttribute: pid } = await objectTypeCode(table);
  const cols = [];
  // Columns of a linked table (def.links) are named alias.column, as in EXTRA_VIEWS.
  for (const c of def.cols) if (c.includes(".") || await hasColumn(table, c)) cols.push(c); else log("  (column not yet there, skipped)", `${table}.${c}`);
  const own = cols.filter((c) => !c.includes("."));
  const views = (await get(`savedqueries?$select=savedqueryid,name,querytype,fetchxml&$filter=returnedtypecode eq ${q(table)} and (querytype eq 0 or querytype eq 1 or querytype eq 2 or querytype eq 4 or querytype eq 64)`)).value;
  const attrs = own.map((c) => `<attribute name="${c}" />`).join("");
  // Lines and service tasks are listed in their Line Order, as in Field Service; others by def.order, else the first column.
  const orderBy = `${(await hasColumn(table, "ofs_lineorder")) ? `<order attribute="ofs_lineorder" descending="false" />` : ""}<order attribute="${def.order ?? own[0]}" descending="false" />`;
  for (const v of views) {
    if (EXTRA_VIEWS.some((x) => x.table === table && x.name === v.name)) continue;
    // Dataverse rejects API changes to a Quick Find view's query, so its search columns
    // ("find" in views.mjs) are set in the maker portal's view designer.
    if (v.querytype === 4) continue;
    const filters = (v.fetchxml.match(/<filter[\s\S]*<\/filter>/) ?? [""])[0];
    const inner = `${filters}${def.links ?? ""}${orderBy}`;
    const fetchxml = `<fetch version="1.0" mapping="logical"><entity name="${table}"><attribute name="${pid}" />${attrs}${inner}</entity></fetch>`;
    await patch(`savedqueries(${v.savedqueryid})`, { fetchxml, layoutxml: layout(otc, pid, own[0], cols) });
  }
  touched.add(table);
  log("standard views", table, `(${views.length})`);
}

async function extraView(v) {
  const { ObjectTypeCode: otc, PrimaryIdAttribute: pid } = await objectTypeCode(v.table);
  const own = v.cols.filter((c) => !c.includes("."));
  // "control": the view opens in this code component. Without it in the environment the view is a plain list.
  const pushed = v.control && (await get(`customcontrols?$select=customcontrolid&$filter=name eq ${q(v.control.name)}`)).value[0];
  if (v.control && !pushed) log("  (control not pushed yet, a plain list for now)", v.control.name);
  const control = pushed ? v.control : null;
  const fetchxml = `<fetch version="1.0" mapping="logical"><entity name="${v.table}"><attribute name="${pid}" />${own.map((c) => `<attribute name="${c}" />`).join("")}${v.fetch}</entity></fetch>`;
  const body = { name: v.name, description: v.description, returnedtypecode: v.table, querytype: 0, fetchxml, layoutxml: layout(otc, pid, own[0] ?? pid, v.cols, control) };
  const existing = (await get(`savedqueries?$select=savedqueryid&$filter=returnedtypecode eq ${q(v.table)} and name eq ${q(v.name)}`)).value[0];
  if (existing) await patch(`savedqueries(${existing.savedqueryid})`, body);
  else await post("savedqueries", body, { solution: true });
  touched.add(v.table);
  log(existing ? "updated view " : "created view ", v.table, `"${v.name}"`);
}

for (const [table, def] of Object.entries(VIEW_COLUMNS)) if (!only.size || only.has(table)) await standardViews(table, def);
for (const v of EXTRA_VIEWS) if (!only.size || only.has(v.table)) await extraView(v);
await post("PublishXml", { ParameterXml: `<importexportxml><entities>${[...touched].map((t) => `<entity>${t}</entity>`).join("")}</entities></importexportxml>` });
log(`Published views for ${touched.size} table(s).`);
