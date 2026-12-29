// Modern command buttons: Generate Work Order on the agreement booking date form in the back-office
// app (BL16.11), Crew planner on the back-office resources lists (BL20.8), Geocode Missing on the
// Field Service Settings form (BL21.10) and Convert to Work Order, Resolve Case and Cancel Case on the
// case form (BL22.3, BL22.4). Creates or updates the
// commands (appaction rows), removes ones no longer listed, and publishes both apps. Safe to run again.
// Scan product (BL08.12) was a command on the work order's products until 10 December 2026; it is now
// a button in the Work Order Lines control (D49), so its command is removed.
//
// JavaScript parameters use the command designer's codes, read from Microsoft's own commands:
// 4 = FirstPrimaryItemId, 5 = PrimaryControl, 12 = SelectedControl.
//
// Commands created this way on a list or subgrid show only while no row is selected (tested
// 1 December 2026). That doesn't suit a button that acts on chosen rows, so Generate Work Order is on
// the form only.
//
// Run: node ui/deploy-commands.mjs

import { get, post, patch, del, q, log } from "../lib/dataverse.mjs";

const LOCATION = { form: 0, mainGrid: 1, subGrid: 2 };
const REMOVED = ["ofs_GenerateWorkOrder_MainGrid", "ofs_GenerateWorkOrder_SubGrid", "ofs_ScanProduct_SubGrid"];
const APPS = ["ofs_OpenFieldService", "ofs_OpenFieldServiceMobile"];
const FORM_PARAMS = [{ type: 4, value: null }];

const COMMANDS = [
  { uniqueName: "ofs_GenerateWorkOrder_Form", app: "ofs_OpenFieldService", library: "ofs_/scripts/agreement.js", table: "ofs_agreementbookingdate",
    location: LOCATION.form, fn: "OFS.Agreement.generateFromForm", params: FORM_PARAMS, label: "Generate Work Order", rule: "BL16.11", icon: "$clientsvg:Add",
    tooltip: "Generate the work order of this booking date now, whatever the agreement's timing says (BL16.11)." },
  // BL20.8: on the Crews list. A list command shows on every view of its table, so it shows on the
  // Resources list too.
  { uniqueName: "ofs_CrewPlanner_MainGrid", app: "ofs_OpenFieldService", library: "ofs_/scripts/bookableresource.js", table: "ofs_bookableresource",
    location: LOCATION.mainGrid, fn: "OFS.Resource.openCrewPlanner", params: [], label: "Crew planner", rule: "BL20.8", icon: "$clientsvg:People",
    tooltip: "Open the crew planner: which resources are in each crew, day by day (BL20.8)." },
  // BL21.10 (D52): on the Field Service Settings form, for addresses saved before geocoding was on.
  { uniqueName: "ofs_GeocodeMissing_Form", app: "ofs_OpenFieldService", library: "ofs_/scripts/fieldservicesetting.js", table: "ofs_fieldservicesetting",
    location: LOCATION.form, fn: "OFS.Settings.geocodeMissing", params: [{ type: 5, value: null }], label: "Geocode Missing", rule: "BL21.10", icon: "$clientsvg:Pin",
    tooltip: "Look up the coordinates of saved addresses that have none, through Azure Maps (BL21.10)." },
  // Cases (D53): on the case form in the back-office app.
  { uniqueName: "ofs_ConvertToWorkOrder_Form", app: "ofs_OpenFieldService", library: "ofs_/scripts/case.js", table: "ofs_case",
    location: LOCATION.form, fn: "OFS.Case.convertToWorkOrder", params: [{ type: 5, value: null }], label: "Convert to Work Order", rule: "BL22.4", icon: "$clientsvg:Add",
    tooltip: "Open a new work order filled from this case. Saving it adds the case's ticked assets as incidents (BL22.4, BL22.6)." },
  { uniqueName: "ofs_ResolveCase_Form", app: "ofs_OpenFieldService", library: "ofs_/scripts/case.js", table: "ofs_case",
    location: LOCATION.form, fn: "OFS.Case.resolve", params: [{ type: 5, value: null }], label: "Resolve Case", rule: "BL22.3", icon: "$clientsvg:Accept",
    tooltip: "Close the case as Problem Solved, once Resolution says how (BL22.3)." },
  { uniqueName: "ofs_CancelCase_Form", app: "ofs_OpenFieldService", library: "ofs_/scripts/case.js", table: "ofs_case",
    location: LOCATION.form, fn: "OFS.Case.cancel", params: [{ type: 5, value: null }], label: "Cancel Case", rule: "BL22.3", icon: "$clientsvg:Cancel",
    tooltip: "Close the case as Canceled (BL22.3)." },
];

const apps = new Map();
for (const c of COMMANDS) {
  const app = (await get(`appmodules?$select=appmoduleid&$filter=uniquename eq ${q(c.app)}`)).value[0];
  if (!app) throw new Error(`App ${c.app} not found: run ui/deploy-apps.mjs first.`);
  apps.set(c.app, app.appmoduleid);
  const library = (await get(`webresourceset?$select=webresourceid&$filter=name eq ${q(c.library)}`)).value[0];
  if (!library) throw new Error(`Web resource ${c.library} not found: run webresources/deploy.mjs first.`);
  const entity = (await get(`entities?$select=entityid&$filter=logicalname eq ${q(c.table)}`)).value[0];
  const body = {
    name: c.uniqueName,
    buttonlabeltext: c.label,
    buttontooltiptitle: c.label,
    buttontooltipdescription: c.tooltip,
    buttonaccessibilitytext: c.label,
    context: 1,
    contextvalue: c.table,
    "ContextEntity@odata.bind": `/entities(${entity.entityid})`,
    "AppModuleId@odata.bind": `/appmodules(${app.appmoduleid})`,
    location: c.location,
    type: 0,
    sequence: 10,
    fonticon: c.icon,
    hidden: false,
    visibilitytype: 0,
    onclickeventtype: 2,
    "OnClickEventJavaScriptWebResourceId@odata.bind": `/webresourceset(${library.webresourceid})`,
    onclickeventjavascriptfunctionname: c.fn,
    onclickeventjavascriptparameters: JSON.stringify(c.params),
  };
  const existing = (await get(`appactions?$select=appactionid&$filter=uniquename eq ${q(c.uniqueName)}`)).value[0];
  if (existing) { await patch(`appactions(${existing.appactionid})`, body); log("updated command", c.uniqueName); }
  else { await post("appactions", { uniquename: c.uniqueName, ...body }, { solution: true }); log("created command", c.uniqueName); }
}
for (const name of REMOVED) {
  const old = (await get(`appactions?$select=appactionid&$filter=uniquename eq ${q(name)}`)).value[0];
  if (old) { await del(`appactions(${old.appactionid})`); log("removed command", name); }
}
// Both apps, so a removed command also leaves the app it was in.
for (const name of APPS) {
  const app = (await get(`appmodules?$select=appmoduleid&$filter=uniquename eq ${q(name)}`)).value[0];
  if (app) apps.set(name, app.appmoduleid);
}
await post("PublishXml", { ParameterXml: `<importexportxml><appmodules>${[...apps.values()].map((id) => `<appmodule>{${id}}</appmodule>`).join("")}</appmodules></importexportxml>` });
log(`Published ${apps.size} app(s) with ${COMMANDS.length} command(s).`);
