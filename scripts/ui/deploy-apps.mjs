// Creates or updates the two model-driven apps from apps.mjs: site map, tables, security
// roles that can open each app, then validates and publishes them. Safe to run again.
//
// Run: node ui/deploy-apps.mjs

import { get, post, patch, q, log, API, addAppComponents, removeAppComponents } from "../lib/dataverse.mjs";
import { APPS } from "./apps.mjs";

const DEFAULT_ICON = "953b9fac-1e5e-e611-80d6-00155ded156f"; // Microsoft's default app icon web resource
const APP_ROLES = {
  ofs_OpenFieldService: ["Open Field Service - Administrator", "Open Field Service - Dispatcher", "Open Field Service - Customer Service"],
  ofs_OpenFieldServiceMobile: ["Open Field Service - Resource", "Open Field Service - Administrator"],
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const id = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_");

function siteMapXml(app, views = new Map()) {
  const areas = app.areas.map((a) => `<Area Id="area_${id(a.title)}" ShowGroups="true"><Titles><Title LCID="1033" Title="${esc(a.title)}" /></Titles>${
    a.groups.map((g) => `<Group Id="grp_${id(a.title)}_${id(g.title)}" IsProfile="false"><Titles><Title LCID="1033" Title="${esc(g.title)}" /></Titles>${
      g.items.map((i) => i.list
        // A table's list on one view: a link to the list page with the view's id.
        ? `<SubArea Id="sub_${id(g.title)}_${id(i.title)}" Url="/main.aspx?pagetype=entitylist&amp;etn=${i.list}&amp;viewid=${views.get(`${i.list}|${i.viewName}`)}&amp;viewType=1039" AvailableOffline="true" PassParams="false"><Titles><Title LCID="1033" Title="${esc(i.title)}" /></Titles></SubArea>`
        : i.page
        // A custom page, as the app designer writes it; the board is online only.
        ? `<SubArea Id="sub_${id(g.title)}_${i.page}" Page="${i.page}" AvailableOffline="false" PassParams="false"><Titles><Title LCID="1033" Title="${esc(i.title)}" /></Titles></SubArea>`
        : `<SubArea Id="sub_${id(g.title)}_${i.table}" Entity="${i.table}" AvailableOffline="true" PassParams="false"><Titles><Title LCID="1033" Title="${esc(i.title)}" /></Titles></SubArea>`).join("")
    }</Group>`).join("")}</Area>`).join("");
  return `<SiteMap IntroducedVersion="7.0.0.0">${areas}</SiteMap>`;
}

for (const app of APPS) {
  // Custom pages must exist first: they are built in Power Apps Studio, not by this script.
  const pages = new Map();
  for (const name of app.areas.flatMap((a) => a.groups.flatMap((g) => g.items.filter((i) => i.page).map((i) => i.page)))) {
    const found = (await get(`canvasapps?$select=canvasappid&$filter=name eq ${q(name)}`)).value[0];
    if (!found) throw new Error(`Custom page ${name} not found: import the solution or build the page in Power Apps first.`);
    pages.set(name, found.canvasappid);
  }
  // Views that list items open on must exist first (ui/deploy-views.mjs).
  const listViews = new Map();
  for (const i of app.areas.flatMap((a) => a.groups.flatMap((g) => g.items.filter((x) => x.list)))) {
    const found = (await get(`savedqueries?$select=savedqueryid&$filter=returnedtypecode eq ${q(i.list)} and querytype eq 0 and name eq ${q(i.viewName)}`)).value[0];
    if (!found) throw new Error(`View "${i.viewName}" on ${i.list} not found: run ui/deploy-views.mjs first.`);
    listViews.set(`${i.list}|${i.viewName}`, found.savedqueryid);
  }
  const xml = siteMapXml(app, listViews);
  // Site map
  let siteMap = (await get(`sitemaps?$select=sitemapid&$filter=sitemapnameunique eq ${q(app.uniqueName)}`)).value[0];
  let siteMapId = siteMap?.sitemapid;
  if (siteMapId) await patch(`sitemaps(${siteMapId})`, { sitemapxml: xml, sitemapname: app.name });
  else siteMapId = (await post("sitemaps", { sitemapname: app.name, sitemapnameunique: app.uniqueName, sitemapxml: xml, isappaware: true }, { solution: true })).entityId;

  // App
  let appRow = (await get(`appmodules?$select=appmoduleid&$filter=uniquename eq ${q(app.uniqueName)}`)).value[0];
  let appId = appRow?.appmoduleid;
  if (appId) await patch(`appmodules(${appId})`, { name: app.name, description: app.description });
  else {
    appId = (await post("appmodules", { name: app.name, uniquename: app.uniqueName, description: app.description, webresourceid: DEFAULT_ICON, clienttype: 4, navigationtype: 0 }, { solution: true })).entityId;
    log("Created app", app.name);
  }

  // Custom pages join the app as app elements; without one the site map item says the page doesn't
  // exist in this app.
  for (const [name, canvasAppId] of pages) {
    const uniqueName = `ofs_${app.uniqueName}_canvasappid_${name}`;
    if ((await get(`appelements?$select=appelementid&$filter=uniquename eq ${q(uniqueName)}`)).value[0]) continue;
    await post("appelements", { uniquename: uniqueName, name: uniqueName, "parentappmoduleid@odata.bind": `/appmodules(${appId})`, "canvasappid@odata.bind": `/canvasapps(${canvasAppId})` }, { solution: true });
    log("Added page", name, "to", app.name);
  }

  // Components: site map and every table it shows or reaches. Tables go through the SOAP endpoint
  // with each table's own logical name: through the Web API every table is stored as the "entity"
  // table itself, so the app wouldn't really include its tables (quick create forms then don't open).
  const tables = [...new Set([...app.areas.flatMap((a) => a.groups.flatMap((g) => g.items.filter((i) => i.table || i.list).map((i) => i.table ?? i.list))), ...app.extraTables])];
  await post("AddAppComponents", { AppId: appId, Components: [{ "@odata.type": "Microsoft.Dynamics.CRM.sitemap", sitemapid: siteMapId }] });
  const refs = [];
  for (const t of tables) refs.push({ logicalName: t, id: (await get(`EntityDefinitions(LogicalName=${q(t)})?$select=MetadataId`)).MetadataId });
  await addAppComponents(appId, refs);
  // Forms: where an app lists a table's main forms, only those open there. The table's quick create,
  // quick view and card forms are listed too, so quick create and phone lists keep working.
  const formRefs = [];
  for (const [table, names] of Object.entries(app.forms ?? {})) {
    const forms = (await get(`systemforms?$select=formid,name,type&$filter=objecttypecode eq ${q(table)} and formactivationstate eq 1`)).value;
    for (const n of names) {
      const f = forms.find((x) => x.type === 2 && x.name === n);
      if (!f) throw new Error(`Form "${n}" on ${table} not found: run ui/deploy-forms.mjs first.`);
      formRefs.push({ logicalName: "systemform", id: f.formid });
    }
    for (const f of forms.filter((x) => [6, 7, 11].includes(x.type))) formRefs.push({ logicalName: "systemform", id: f.formid });
  }
  if (formRefs.length) await addAppComponents(appId, formRefs);
  // Forms of those tables that are no longer listed leave the app.
  const listedTables = Object.keys(app.forms ?? {});
  if (listedTables.length) {
    const wanted = new Set(formRefs.map((r) => r.id));
    const inApp = (await get(`RetrieveAppComponents(AppModuleId=${appId})`)).value.filter((c) => c.componenttype === 60);
    const stale = [];
    for (const c of inApp) {
      if (wanted.has(c.objectid)) continue;
      const f = await get(`systemforms(${c.objectid})?$select=objecttypecode`).catch(() => null);
      if (!f || listedTables.includes(f.objecttypecode)) stale.push({ logicalName: "systemform", id: c.objectid });
    }
    if (stale.length) await removeAppComponents(appId, stale);
  }
  // Views: where an app lists a table's views, its lists offer only those. The table's lookup,
  // quick find, advanced find and associated views are listed too, so lookups and subgrids keep working.
  const viewRefs = [];
  for (const [table, names] of Object.entries(app.views ?? {})) {
    const views = (await get(`savedqueries?$select=savedqueryid,name,querytype&$filter=returnedtypecode eq ${q(table)} and statecode eq 0`)).value;
    for (const n of names) {
      const v = views.find((x) => x.querytype === 0 && x.name === n);
      if (!v) throw new Error(`View "${n}" on ${table} not found: run ui/deploy-views.mjs first.`);
      viewRefs.push({ logicalName: "savedquery", id: v.savedqueryid });
    }
    for (const v of views.filter((x) => [1, 2, 4, 64].includes(x.querytype))) viewRefs.push({ logicalName: "savedquery", id: v.savedqueryid });
  }
  if (viewRefs.length) await addAppComponents(appId, viewRefs);
  const viewTables = Object.keys(app.views ?? {});
  if (viewTables.length) {
    const wanted = new Set(viewRefs.map((r) => r.id));
    const inApp = (await get(`RetrieveAppComponents(AppModuleId=${appId})`)).value.filter((c) => c.componenttype === 26);
    const stale = [];
    for (const c of inApp) {
      if (wanted.has(c.objectid)) continue;
      const v = await get(`savedqueries(${c.objectid})?$select=returnedtypecode`).catch(() => null);
      if (!v || viewTables.includes(v.returnedtypecode)) stale.push({ logicalName: "savedquery", id: c.objectid });
    }
    if (stale.length) await removeAppComponents(appId, stale);
  }
  const entityTable = (await get(`EntityDefinitions(LogicalName=${q("entity")})?$select=MetadataId`)).MetadataId;
  const current = (await get(`RetrieveAppComponents(AppModuleId=${appId})`)).value;
  if (current.some((c) => c.componenttype === 1 && c.objectid === entityTable)) await removeAppComponents(appId, [{ logicalName: "entity", id: entityTable }]);

  // Roles that can open the app.
  for (const roleName of APP_ROLES[app.uniqueName] ?? []) {
    const role = (await get(`roles?$select=roleid&$filter=name eq ${q(roleName)}`)).value[0];
    if (!role) { log("  role not found yet:", roleName); continue; }
    try { await post(`appmodules(${appId})/appmoduleroles_association/$ref`, { "@odata.id": `${API}/roles(${role.roleid})` }); }
    catch (e) { if (!/duplicate|already/i.test(e.message)) throw e; }
  }

  const validation = await get(`ValidateApp(AppModuleId=${appId})`);
  const issues = validation.AppValidationResponse?.ValidationIssueList ?? [];
  // Messages without text list components a listed form uses, such as a subgrid's associated view;
  // tables without listed views show all their views, so those views are available anyway.
  for (const i of issues) log(`  ${i.ErrorType}: ${i.Message ?? `${i.DisplayName} uses ${(i.RequiredComponents ?? []).map((c) => c.DisplayName).join(", ")}`}`);
  await post("PublishXml", { ParameterXml: `<importexportxml><appmodules><appmodule>{${appId}}</appmodule></appmodules><sitemaps><sitemap>{${siteMapId}}</sitemap></sitemaps></importexportxml>` });
  // Check that every table really is in the app now.
  const inApp = new Set((await get(`RetrieveAppComponents(AppModuleId=${appId})`)).value.filter((c) => c.componenttype === 1).map((c) => c.objectid));
  const missing = refs.filter((r) => !inApp.has(r.id)).map((r) => r.logicalName);
  if (missing.length) throw new Error(`Tables not in ${app.name}: ${missing.join(", ")}`);
  log(`Published app ${app.name} (${tables.length} tables, all in the app; ${issues.length} validation message(s)).`);
}
