// Builds FormXml from forms.mjs and writes it to each table's main form (renamed to
// Field Service's form name) and quick create form. Column labels and control types come
// from the live metadata, so a form always matches the schema. Safe to run again.
//
// Every tab, section, cell, control, script library and handler keeps the id it has on the form
// already (lib/form-ids.mjs), so a company's own changes to our forms survive our updates.
//
// Run: node ui/deploy-forms.mjs [table ...]

import { idKeeper } from "../lib/form-ids.mjs";
import { get, post, patch, getAll, q, log, request } from "../lib/dataverse.mjs";
import { MAIN_FORMS, QUICK_CREATE, QUICK_VIEWS, LOOKUP_VIEWS, LOOKUP_FILTERS, FIELD_CONTROLS, STANDARD_FORM_TABS } from "./forms.mjs";

const only = new Set(process.argv.slice(2));
const CLASS = {
  String: "{4273EDBD-AC1D-40d3-9FB2-095C621B552D}", Memo: "{E0DECE4B-6FC8-4a8f-A065-082708572369}",
  Integer: "{C6D124CA-7EDA-4a60-AEA9-7FB8D318B68F}", Duration: "{AA987274-CE4E-4271-A803-66164311A958}", TimeZone: "{7C624A0B-F59E-493D-9583-638D34759266}",
  Decimal: "{C3EFE0C3-0EC6-42be-8349-CBD9079DFD8E}", Double: "{0D2C745A-E5A8-4c8f-BA63-C6D3BB604660}", Money: "{533B9E00-756B-4312-95A0-DC888637AC78}",
  Boolean: "{67FAC785-CD58-4f9f-ABB3-4B7DDC6ED5ED}", DateTime: "{5B773807-9FB2-42db-97C3-7A91EFF8ADFF}",
  Picklist: "{3EF39988-22BB-4f0b-BBBE-64B5A3748AEE}", State: "{3EF39988-22BB-4f0b-BBBE-64B5A3748AEE}", Status: "{3EF39988-22BB-4f0b-BBBE-64B5A3748AEE}",
  Lookup: "{270BD3DB-D9AF-4782-9025-509E298DEC0A}", Owner: "{270BD3DB-D9AF-4782-9025-509E298DEC0A}", Customer: "{270BD3DB-D9AF-4782-9025-509E298DEC0A}",
  Grid: "{E7A81278-8635-4d9e-8D4D-59480B391C5B}", Timeline: "{06375649-C143-495E-A496-C962E5B4488E}",
  QuickView: "{5C5600E0-1D6E-4205-A272-BE80DA87FD42}",
};

/** The id of an element on the form being built, by key (lib/form-ids.mjs); set for each form. */
let idFor = idKeeper("", "");
/** True while the header's cells are built: they have keys of their own. */
let inHeader = false;
/** Sections met so far on the form, by name, so a second section of the same name has its own key. */
let sectionsSeen = new Map();
const at = (kind, control) => idFor(`${inHeader ? "header:" : ""}${kind}:${control}`);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lbl = (text) => `<labels><label description="${esc(text)}" languagecode="1033" /></labels>`;

const metaCache = new Map();
async function columns(table) {
  if (!metaCache.has(table)) {
    const attrs = (await get(`EntityDefinitions(LogicalName=${q(table)})/Attributes?$select=LogicalName,AttributeType,DisplayName,AttributeOf`)).value;
    const ints = (await get(`EntityDefinitions(LogicalName=${q(table)})/Attributes/Microsoft.Dynamics.CRM.IntegerAttributeMetadata?$select=LogicalName,Format`)).value;
    const fmt = new Map(ints.map((a) => [a.LogicalName, a.Format]));
    metaCache.set(table, new Map(attrs.filter((a) => !a.AttributeOf).map((a) => [a.LogicalName, {
      type: a.AttributeType, format: fmt.get(a.LogicalName), label: a.DisplayName?.UserLocalizedLabel?.Label ?? a.LogicalName,
    }])));
  }
  return metaCache.get(table);
}

const viewCache = new Map();
async function associatedView(table) {
  if (!viewCache.has(table)) {
    const views = (await get(`savedqueries?$select=savedqueryid,querytype,isdefault&$filter=returnedtypecode eq ${q(table)} and (querytype eq 2 or querytype eq 0)`)).value;
    const v = views.find((x) => x.querytype === 2) ?? views.find((x) => x.querytype === 0 && x.isdefault) ?? views[0];
    viewCache.set(table, v?.savedqueryid);
  }
  return viewCache.get(table);
}

const relName = (table, lookup) => `ofs_${table.replace(/^ofs_/, "")}_${lookup.replace(/^ofs_/, "")}`;
const missing = [];
let controlDescriptions = [];
let readOnly = new Set();
/** Form components on the current form, so each gets its own control id (ids must be unique on a form). */
let formComponents = 0;
/** How often each column is shown again by a PCF control on the current form. */
let copies = new Map();

async function cellFor(table, item, meta) {
  if (typeof item === "string") {
    const m = meta.get(item);
    if (!m) { missing.push(`${table}.${item}`); return null; }
    const classid = m.type === "Integer" ? (m.format === "Duration" ? CLASS.Duration : m.format === "TimeZone" ? CLASS.TimeZone : CLASS.Integer) : CLASS[m.type];
    if (!classid) throw new Error(`No control for ${table}.${item} (${m.type})`);
    let params = "";
    const onlyView = LOOKUP_VIEWS[`${table}.${item}`];
    if (onlyView) {
      const target = (await get(`EntityDefinitions(LogicalName=${q(table)})/Attributes(LogicalName=${q(item)})/Microsoft.Dynamics.CRM.LookupAttributeMetadata?$select=Targets`)).Targets[0];
      const view = (await get(`savedqueries?$select=savedqueryid&$filter=returnedtypecode eq ${q(target)} and name eq ${q(onlyView)}`)).value[0];
      if (!view) throw new Error(`View "${onlyView}" not found: run ui/deploy-views.mjs first.`);
      params += `<DefaultViewId>{${view.savedqueryid}}</DefaultViewId><AvailableViewIds>{${view.savedqueryid}}</AvailableViewIds><DisableViewPicker>true</DisableViewPicker>`;
    }
    // Related records filtering (LOOKUP_FILTERS), written as the form designer writes it: the other column as table.column.
    const filter = LOOKUP_FILTERS[`${table}.${item}`];
    if (filter) params += `<FilterRelationshipName>${filter.relationship}</FilterRelationshipName><DependentAttributeName>${table}.${filter.dependsOn}</DependentAttributeName><DependentAttributeType>${filter.dependsOnTable}</DependentAttributeType><AllowFilterOff>false</AllowFilterOff>`;
    if (params) params = `<parameters>${params}</parameters>`;
    const disabled = readOnly.has(item) ? "true" : "false";
    // A PCF control in the ordinary, labelled cell, such as Time Only (FIELD_CONTROLS).
    const custom = FIELD_CONTROLS[`${table}.${item}`];
    let unique = "";
    if (custom) {
      const uniqueid = at("control", item);
      unique = ` uniqueid="${uniqueid}"`;
      controlDescriptions.push(`<controlDescription forControl="${uniqueid}">${(custom.formFactors ?? [0, 1, 2]).map((ff) => `<customControl formFactor="${ff}" name="${custom.customControl}"><parameters><${custom.property}>${item}</${custom.property}></parameters></customControl>`).join("")}</controlDescription>`);
    }
    const control = params ? `<control id="${item}" classid="${classid}" datafieldname="${item}" disabled="${disabled}"${unique}>${params}</control>` : `<control id="${item}" classid="${classid}" datafieldname="${item}" disabled="${disabled}"${unique} />`;
    return { span: m.type === "Memo" ? 2 : 1, xml: `<cell id="${at("cell", item)}" showlabel="true" locklevel="0"${m.type === "Memo" ? ' colspan="2"' : ""}>${lbl(m.label)}${control}</cell>` };
  }
  if (item.kind === "timeline") {
    return { span: 2, rows: 12, xml: `<cell id="${at("cell", "notescontrol")}" showlabel="false" colspan="2" rowspan="12" locklevel="0">${lbl("Timeline")}<control id="notescontrol" classid="${CLASS.Timeline}"><parameters><DefaultTabId>NotesTab</DefaultTabId>${item.startWith ? `<UClientDefaultFilterJSON>${JSON.stringify(item.startWith)}</UClientDefaultFilterJSON>` : ""}</parameters></control></cell>` };
  }
  if (item.kind === "grid") {
    const view = await associatedView(item.table);
    const id = `grid_${item.table.replace(/^ofs_/, "")}_${item.lookup.replace(/^ofs_/, "")}`;
    const uniqueid = at("control", id);
    const rows = item.rows ?? 8;
    if (item.customControl) {
      // A PCF dataset control in place of the subgrid, on every form factor (web, tablet, phone).
      const ds = `<data-set name="${item.dataSet}"><ViewId>{${view}}</ViewId><IsUserView>false</IsUserView><RelationshipName>${relName(item.table, item.lookup)}</RelationshipName><TargetEntityType>${item.table}</TargetEntityType><FilteredViewIds /><EnableViewPicker>false</EnableViewPicker></data-set>`;
      // Static input properties of the control, such as Work Order Lines' kind and editable column.
      const statics = Object.entries(item.params ?? {}).map(([p, { type, value }]) => `<${p} static="true" type="${type}">${value}</${p}>`).join("");
      controlDescriptions.push(`<controlDescription forControl="${uniqueid}">${[0, 1, 2].map((ff) => `<customControl formFactor="${ff}" name="${item.customControl}"><parameters>${ds}${statics}</parameters></customControl>`).join("")}</controlDescription>`);
    }
    return { span: 2, rows, xml: `<cell id="${at("cell", id)}" showlabel="${item.customControl && !item.showLabel ? "false" : "true"}" colspan="2" rowspan="${rows}" auto="false" locklevel="0">${lbl(item.label)}<control id="${id}" classid="${CLASS.Grid}" indicationOfSubgrid="true" uniqueid="${uniqueid}"><parameters><ViewId>{${view}}</ViewId><IsUserView>false</IsUserView><RelationshipName>${relName(item.table, item.lookup)}</RelationshipName><TargetEntityType>${item.table}</TargetEntityType><AutoExpand>Fixed</AutoExpand><EnableQuickFind>false</EnableQuickFind><EnableViewPicker>false</EnableViewPicker><ViewIds /><EnableJumpBar>false</EnableJumpBar><ChartGridMode>Grid</ChartGridMode><VisualizationId /><IsUserChart>false</IsUserChart><EnableChartPicker>false</EnableChartPicker><RecordsPerPage>10</RecordsPerPage></parameters></control></cell>` };
  }
  if (item.kind === "formComponent") {
    // D24: the lookup a second time, shown by the form component control with one of the related
    // table's main forms in edit mode, so the timeline on it saves notes to that row.
    const form = (await get(`systemforms?$select=formid&$filter=objecttypecode eq ${q(item.table)} and type eq 2 and name eq ${q(item.formName)}`)).value[0];
    if (!form) throw new Error(`Form "${item.formName}" on ${item.table} not found: list it before the forms that embed it.`);
    const control = `${item.column}${++formComponents}`;
    const uniqueid = at("control", control);
    const rows = item.rows ?? 12;
    // The "Form Component Control" (MscrmControls.ModelForm.ModelFormControl). QuickForms is a fixed text input
    // (usage "input", SingleLine.Text in the control's manifest), so it is marked static; its value is the
    // documented XML, outer QuickForms element included, with the form id written without braces. Without the
    // static mark the platform reads the text as a column name and falls back to the app's first form.
    const quickForms = `&lt;QuickForms&gt;&lt;QuickFormIds&gt;&lt;QuickFormId entityname="${item.table}"&gt;${form.formid}&lt;/QuickFormId&gt;&lt;/QuickFormIds&gt;&lt;/QuickForms&gt;`;
    controlDescriptions.push(`<controlDescription forControl="${uniqueid}">${[0, 1, 2].map((ff) => `<customControl formFactor="${ff}" name="MscrmControls.ModelForm.ModelFormControl"><parameters><value>${item.column}</value><QuickForms static="true" type="SingleLine.Text">${quickForms}</QuickForms></parameters></customControl>`).join("")}</controlDescription>`);
    return { span: 2, rows, xml: `<cell id="${at("cell", control)}" showlabel="false" colspan="2" rowspan="${rows}" auto="false" locklevel="0">${lbl(item.label)}<control id="${control}" classid="${CLASS.Lookup}" datafieldname="${item.column}" disabled="false" uniqueid="${uniqueid}" /></cell>` };
  }
  if (item.kind === "quickView") {
    // D53: Microsoft's quick view control on the lookup, showing one of the related table's quick view forms (QUICK_VIEWS) read-only.
    const form = (await get(`systemforms?$select=formid&$filter=objecttypecode eq ${q(item.table)} and type eq 6 and name eq ${q(item.formName)}`)).value[0];
    if (!form) throw new Error(`Quick view form "${item.formName}" on ${item.table} not found.`);
    const control = `${item.column}_${item.formName.toLowerCase().replace(/[^a-z0-9]+/g, "")}`;
    const rows = item.rows ?? 6;
    const quickForms = `&lt;QuickFormIds&gt;&lt;QuickFormId entityname="${item.table}"&gt;${form.formid}&lt;/QuickFormId&gt;&lt;/QuickFormIds&gt;`;
    return { span: 2, rows, xml: `<cell id="${at("cell", control)}" showlabel="false" colspan="2" rowspan="${rows}" auto="false" locklevel="0">${lbl(item.label)}<control id="${control}" classid="${CLASS.QuickView}" datafieldname="${item.column}" disabled="false" uniqueid="${at("control", control)}"><parameters><QuickForms>${quickForms}</QuickForms><ControlMode>Edit</ControlMode></parameters></control></cell>` };
  }
  if (item.kind === "fieldControl") {
    // The column a second time, shown by a PCF control on every form factor. Each further copy of a
    // column needs its own control id, such as "ofs_timezone1" and "ofs_ticketnumber2".
    copies.set(item.column, (copies.get(item.column) ?? 0) + 1);
    const copy = `${item.column}${copies.get(item.column)}`;
    const m = meta.get(item.column);
    if (!m) { missing.push(`${table}.${item.column}`); return null; }
    const classid = m.type === "Integer" ? (m.format === "Duration" ? CLASS.Duration : m.format === "TimeZone" ? CLASS.TimeZone : CLASS.Integer) : CLASS[m.type];
    const uniqueid = at("control", copy);
    const rows = item.rows ?? 8;
    const more = Object.entries(item.more ?? {}).map(([p, c]) => `<${p}>${c}</${p}>`).join("");
    controlDescriptions.push(`<controlDescription forControl="${uniqueid}">${[0, 1, 2].map((ff) => `<customControl formFactor="${ff}" name="${item.customControl}"><parameters><${item.property}>${item.column}</${item.property}>${more}</parameters></customControl>`).join("")}</controlDescription>`);
    return { span: 2, rows, xml: `<cell id="${at("cell", copy)}" showlabel="false" colspan="2" rowspan="${rows}" auto="false" locklevel="0">${lbl(item.label)}<control id="${copy}" classid="${classid}" datafieldname="${item.column}" disabled="false" uniqueid="${uniqueid}" /></cell>` };
  }
  throw new Error(`Unknown form item ${JSON.stringify(item)}`);
}

async function sectionXml(table, s, meta) {
  const cells = (await Promise.all(s.items.map((i) => cellFor(table, i, meta)))).filter(Boolean);
  const rows = [];
  let row = [];
  for (const c of cells) {
    if (s.columns === 1 || c.span === 2) {
      if (row.length) { rows.push(`<row>${row.join("")}</row>`); row = []; }
      rows.push(`<row>${c.xml.replace(/ colspan="2"/, s.columns === 1 ? "" : ' colspan="2"')}</row>`);
      for (let i = 1; i < (c.rows ?? 1); i++) rows.push("<row />");
      continue;
    }
    row.push(c.xml);
    if (row.length === s.columns) { rows.push(`<row>${row.join("")}</row>`); row = []; }
  }
  if (row.length) rows.push(`<row>${row.join("")}</row>`);
  const name = `section_${s.label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const n = (sectionsSeen.get(name) ?? 0) + 1;
  sectionsSeen.set(name, n);
  // A section holding only a subgrid, the timeline or a form component hides its heading: the subgrid and the
  // timeline show their own title, and a form component shows the embedded form's own sections (no doubled titles).
  const solo = s.items.length === 1 && typeof s.items[0] === "object" && ["grid", "timeline", "formComponent", "quickView"].includes(s.items[0].kind);
  return `<section name="${name}" showlabel="${solo ? "false" : "true"}" showbar="false" locklevel="0" id="${idFor(`section:${name}${n > 1 ? `#${n}` : ""}`)}" IsUserDefined="0" layout="varwidth" columns="${s.columns === 1 ? 1 : 2}" labelwidth="115" celllabelalignment="Left" celllabelposition="Left">${lbl(s.label)}<rows>${rows.join("")}</rows></section>`;
}

// `order` is the form order: the app opens a table's forms in this order, so the main form comes
// first and forms only used inside other forms (such as Booking - Work Order) come last.
// `current` is the form's XML as it is in the environment, whose ids are kept; `seed` names the form
// for the ids of new elements.
async function formXml(def, order, current, seed) {
  idFor = idKeeper(current, seed);
  sectionsSeen = new Map();
  inHeader = false;
  controlDescriptions = [];
  readOnly = new Set(def.readOnly ?? []);
  formComponents = 0;
  copies = new Map();
  const meta = await columns(def.table);
  const tabs = [];
  for (const t of def.tabs) {
    const sections = [];
    for (const s of t.sections) sections.push(await sectionXml(def.table, s, meta));
    const tab = `tab_${t.label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
    tabs.push(`<tab name="${tab}" id="${idFor(`tab:${tab}`)}" IsUserDefined="0" locklevel="0" showlabel="true" expanded="true" verticallayout="true"${t.hideOnPhone ? ' availableforphone="false"' : ""}>${lbl(t.label)}<columns><column width="100%"><sections>${sections.join("")}</sections></column></columns></tab>`);
  }
  let header = "";
  if (def.header?.length) {
    inHeader = true;
    const cells = (await Promise.all(def.header.map((c) => cellFor(def.table, c, meta)))).filter(Boolean).map((c) => c.xml.replace(/ colspan="2"/, ""));
    inHeader = false;
    header = `<header id="${idFor("header")}" celllabelposition="Top" columns="${"1".repeat(cells.length)}" labelwidth="115" celllabelalignment="Left"><rows><row>${cells.join("")}</row></rows></header>`;
  }
  const libs = def.libraries?.length ? `<formLibraries>${def.libraries.map((l) => `<Library name="${l}" libraryUniqueId="${idFor(`library:${l}`)}" />`).join("")}</formLibraries>` : "";
  const handler = (event) => (h) => `<Handler functionName="${h.fn}" libraryName="${h.lib}" handlerUniqueId="${idFor(`handler:${event}:${h.lib}:${h.fn}`)}" enabled="true" parameters="" passExecutionContext="true" />`;
  const events = [];
  if (def.onLoad?.length) events.push(`<event name="onload" application="false" active="false"><Handlers>${def.onLoad.map(handler("onload:")).join("")}</Handlers></event>`);
  for (const [column, hs] of Object.entries(Object.groupBy(def.onChange ?? [], (h) => h.column))) {
    events.push(`<event name="onchange" application="false" active="false" attribute="${column}"><Handlers>${hs.map(handler(`onchange:${column}`)).join("")}</Handlers></event>`);
  }
  const descriptions = controlDescriptions.length ? `<controlDescriptions>${controlDescriptions.join("")}</controlDescriptions>` : "";
  const display = order === undefined ? "" : `<DisplayConditions Order="${order}" FallbackForm="${order === 0}"><Everyone /></DisplayConditions>`;
  return `<form><tabs>${tabs.join("")}</tabs>${header}${libs}${events.length ? `<events>${events.join("")}</events>` : ""}${display}${descriptions}</form>`;
}

async function findForm(table, type, name, primary = true) {
  const forms = (await get(`systemforms?$select=formid,name,type,isdefault,formxml&$filter=objecttypecode eq ${q(table)} and type eq ${type}`)).value;
  // The table's first form takes over the form Dataverse made with the table; extra forms are only ever matched by name.
  return forms.find((f) => f.name === name) ?? (primary ? forms.find((f) => f.name === "Information") ?? forms[0] : undefined);
}

async function saveForm(table, type, name, xml, description, existing) {
  if (existing) {
    await patch(`systemforms(${existing.formid})`, { name, formxml: xml, description });
    return existing.formid;
  }
  // formpresentation 1 is the modern presentation, as on the form Dataverse makes with a table.
  const res = await post("systemforms", { name, objecttypecode: table, type, formxml: xml, description, formactivationstate: 1, ...(type === 2 ? { formpresentation: 1 } : {}) }, { solution: true });
  return res.entityId;
}

const touched = new Set();
// Quick view forms first: main forms show them (D53).
for (const def of QUICK_VIEWS) {
  if (only.size && !only.has(def.table)) continue;
  const existing = await findForm(def.table, 6, def.name, false);
  const xml = await formXml(def, undefined, existing?.formxml, `${def.table}|quickview|${def.name}`);
  await saveForm(def.table, 6, def.name, xml, def.description, existing);
  touched.add(def.table);
  log("quick view  ", def.table, `"${def.name}"`);
}
const formCount = new Map();
for (const def of MAIN_FORMS) {
  // A form on a standard table (def.standard, such as Case Queue on queue) is matched by name only and is never
  // the table's default: Microsoft's own forms stay as they are.
  const order = def.standard ? undefined : formCount.get(def.table) ?? 0;
  if (!def.standard) formCount.set(def.table, order + 1);
  const primary = order === 0;
  if (only.size && !only.has(def.table)) continue;
  const existing = await findForm(def.table, 2, def.name, primary);
  const xml = await formXml(def, order, existing?.formxml, `${def.table}|main|${def.name}`);
  const formId = await saveForm(def.table, 2, def.name, xml, def.description ?? `${def.name} main form (Open Field Service).`, existing);
  // The table's first form is its default, so a second form (such as Technician) is never opened by chance.
  if (primary) await patch(`systemforms(${formId})`, { isdefault: true });
  touched.add(def.table);
  log("main form   ", def.table, `"${def.name}"`);
}
for (const [table, cols] of QUICK_CREATE) {
  if (only.size && !only.has(table)) continue;
  const ent = await get(`EntityDefinitions(LogicalName=${q(table)})?$select=MetadataId,IsQuickCreateEnabled`);
  if (!ent.IsQuickCreateEnabled) {
    const full = await get(`EntityDefinitions(${ent.MetadataId})`);
    full.IsQuickCreateEnabled = true;
    await request("PUT", `EntityDefinitions(${ent.MetadataId})`, full, { solution: true, headers: { "MSCRM.MergeLabels": "true" } });
  }
  // The quick create form runs the main form's scripts (such as BL08.3's unit default), for the columns it shows.
  const main = MAIN_FORMS.find((d) => d.table === table) ?? {};
  const scripts = { libraries: main.libraries, onLoad: main.onLoad, onChange: main.onChange?.filter((h) => cols.includes(h.column)), readOnly: main.readOnly };
  const existing = await findForm(table, 7, "Quick Create");
  const xml = await formXml({ table, ...scripts, tabs: [{ label: "General", sections: [{ label: "General", columns: 1, items: cols }] }] }, undefined, existing?.formxml, `${table}|quickcreate`);
  await saveForm(table, 7, "Quick Create", xml, "Quick create form (Open Field Service).", existing);
  touched.add(table);
  log("quick create", table);
}
// Tabs on standard tables' own forms (account, territory): the rest of the form stays as it is.
for (const def of STANDARD_FORM_TABS) {
  if (only.size && !only.has(def.table)) continue;
  const form = (await get(`systemforms?$select=formid,formxml&$filter=objecttypecode eq ${q(def.table)} and type eq 2 and name eq ${q(def.form)}`)).value[0];
  if (!form) throw new Error(`Form "${def.form}" on ${def.table} not found.`);
  const name = `ofs_tab_${def.tab.label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const existing = new RegExp(`<tab name="${name}"[\\s\\S]*?</tab>`);
  // Only our tab's ids are kept: Microsoft's form around it has elements of the same keys.
  idFor = idKeeper(existing.exec(form.formxml)?.[0], `${def.table}|${def.form}|${name}`);
  sectionsSeen = new Map();
  inHeader = false;
  controlDescriptions = [];
  readOnly = new Set();
  const meta = await columns(def.table);
  const sections = [];
  for (const s of def.tab.sections) sections.push(await sectionXml(def.table, s, meta));
  const tabXml = `<tab name="${name}" id="${idFor(`tab:${name}`)}" IsUserDefined="1" locklevel="0" showlabel="true" expanded="true" verticallayout="true">${lbl(def.tab.label)}<columns><column width="100%"><sections>${sections.join("")}</sections></column></columns></tab>`;
  const xml = existing.test(form.formxml) ? form.formxml.replace(existing, tabXml) : form.formxml.replace(/<\/tabs>/, `${tabXml}</tabs>`);
  await patch(`systemforms(${form.formid})`, { formxml: xml });
  await post("AddSolutionComponent", { ComponentId: form.formid, ComponentType: 60, SolutionUniqueName: "OpenFieldService", AddRequiredComponents: false, DoNotIncludeSubcomponents: false });
  touched.add(def.table);
  log("tab on form ", def.table, `"${def.form}" → ${def.tab.label}`);
}
if (missing.length) log("Columns not found (skipped):", missing.join(", "));
const xml = `<importexportxml><entities>${[...touched].map((t) => `<entity>${t}</entity>`).join("")}</entities></importexportxml>`;
await post("PublishXml", { ParameterXml: xml });
log(`Published ${touched.size} table(s).`);
