// The sample customer solution for the upgrade test before every release (build plan, "Our rules
// for safe updates"): what a company typically puts on top of Open Field Service, in an unmanaged
// solution of its own, SampleCustomer, with its own publisher (prefix smc):
//   - an extra column on the work order, smc_customerreference;
//   - a changed form: the column added to the Work Order form;
//   - a changed view: the column added to Active Work Orders;
//   - a copied role: Sample Customer - Dispatcher, a copy of Open Field Service - Dispatcher;
//   - a plugin of its own: tests/sample-customer, which fills the column on a new work order.
//
// Use it in the test environment only, around an upgrade of Open Field Service:
//   OFS_ENV_URL=<test> node tests/customer-solution.mjs create   adds it all
//   OFS_ENV_URL=<test> node tests/customer-solution.mjs check    checks it's all there and works
//   OFS_ENV_URL=<test> node tests/customer-solution.mjs remove   takes it all away again
// Build the plugin first: dotnet build -c Release in tests/sample-customer/SampleCustomer.Plugins.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { get, post, patch, del, label, q, log, bind, ENV_URL } from "../lib/dataverse.mjs";

const PUBLISHER = { uniquename: "samplecustomer", friendlyname: "Sample Customer", customizationprefix: "smc", customizationoptionvalueprefix: 74123 };
const SOLUTION = "SampleCustomer";
const IN_SOLUTION = { headers: { "MSCRM.SolutionUniqueName": SOLUTION } };
const TABLE = "ofs_workorder";
const COLUMN = "smc_customerreference";
const FORM_NAME = "Work Order";
const VIEW_NAME = "Active Work Orders";
const ROLE_FROM = "Open Field Service - Dispatcher";
const ROLE = "Sample Customer - Dispatcher";
const PACKAGE = "smc_SampleCustomer.Plugins";
const PLUGIN_TYPE = "SampleCustomer.Plugins.FillCustomerReference";
const STEP = "Sample Customer: fill the customer reference on a new work order";
const PLUGIN_VALUE = "Set by the sample customer's plugin";
const PLUGIN_DIR = fileURLToPath(new URL("./sample-customer/SampleCustomer.Plugins/bin/Release/", import.meta.url));

const one = async (path) => (await get(path)).value[0];
const form = () => one(`systemforms?$select=formid,formxml&$filter=objecttypecode eq ${q(TABLE)} and type eq 2 and name eq ${q(FORM_NAME)}`);
const view = () => one(`savedqueries?$select=savedqueryid,layoutxml,fetchxml&$filter=returnedtypecode eq ${q(TABLE)} and name eq ${q(VIEW_NAME)}`);
const role = (name) => one(`roles?$select=roleid,name,description&$filter=name eq ${q(name)} and _parentroleid_value eq null`);
const column = async () => (await get(`EntityDefinitions(LogicalName=${q(TABLE)})/Attributes?$select=LogicalName&$filter=LogicalName eq ${q(COLUMN)}`)).value[0];
const privileges = async (roleId) => (await get(`RetrieveRolePrivilegesRole(RoleId=${roleId})`)).RolePrivileges;
const publish = () => post("PublishXml", { ParameterXml: `<importexportxml><entities><entity>${TABLE}</entity></entities></importexportxml>` });
const addToSolution = (id, type) => post("AddSolutionComponent", { ComponentId: id, ComponentType: type, SolutionUniqueName: SOLUTION, AddRequiredComponents: false, DoNotIncludeSubcomponents: false });

async function create() {
  log("Environment", ENV_URL);
  let publisher = await one(`publishers?$select=publisherid&$filter=uniquename eq ${q(PUBLISHER.uniquename)}`);
  if (!publisher) publisher = { publisherid: (await post("publishers", PUBLISHER)).entityId };
  if (!(await one(`solutions?$select=solutionid&$filter=uniquename eq ${q(SOLUTION)}`)))
    await post("solutions", { uniquename: SOLUTION, friendlyname: "Sample Customer", version: "1.0.0.0", "publisherid@odata.bind": `/publishers(${publisher.publisherid})` });
  log("Solution", SOLUTION);

  if (!(await column())) {
    await post(`EntityDefinitions(LogicalName=${q(TABLE)})/Attributes`, {
      "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata", SchemaName: "smc_CustomerReference",
      DisplayName: label("Customer Reference"), Description: label("The sample customer's own column (upgrade test)."),
      RequiredLevel: { Value: "None" }, MaxLength: 100, FormatName: { Value: "Text" },
    }, IN_SOLUTION);
  }
  log("Column", COLUMN);

  const f = await form();
  if (!f.formxml.includes(`datafieldname="${COLUMN}"`)) {
    const at = f.formxml.indexOf("<rows>", f.formxml.indexOf("<section ")) + "<rows>".length;
    const row = `<row><cell id="{${crypto.randomUUID()}}"><labels><label description="Customer Reference" languagecode="1033" /></labels>` +
      `<control id="${COLUMN}" classid="{4273EDBD-AC1D-40d3-9FB2-095C621B552D}" datafieldname="${COLUMN}" disabled="false" /></cell></row>`;
    await patch(`systemforms(${f.formid})`, { formxml: f.formxml.slice(0, at) + row + f.formxml.slice(at) });
  }
  await addToSolution(f.formid, 60);
  log("Form", FORM_NAME, "with the column");

  const v = await view();
  if (!v.layoutxml.includes(`name="${COLUMN}"`)) {
    await patch(`savedqueries(${v.savedqueryid})`, {
      layoutxml: v.layoutxml.replace("</row>", `<cell name="${COLUMN}" width="150" /></row>`),
      fetchxml: v.fetchxml.replace(/(<entity name="ofs_workorder">)/, `$1<attribute name="${COLUMN}" />`),
    });
  }
  await addToSolution(v.savedqueryid, 26);
  log("View", VIEW_NAME, "with the column");
  await publish();

  if (!(await role(ROLE))) {
    const from = await role(ROLE_FROM);
    const privs = await privileges(from.roleid);
    const root = await one("businessunits?$select=businessunitid&$filter=_parentbusinessunitid_value eq null");
    const id = (await post("roles", { name: ROLE, "businessunitid@odata.bind": `/businessunits(${root.businessunitid})` }, IN_SOLUTION)).entityId;
    await post(`roles(${id})/Microsoft.Dynamics.CRM.AddPrivilegesRole`, {
      Privileges: privs.map((p) => ({ "@odata.type": "Microsoft.Dynamics.CRM.RolePrivilege", PrivilegeId: p.PrivilegeId, Depth: p.Depth, BusinessUnitId: root.businessunitid })),
    });
    // A new role also gets a few basic privileges from Dataverse, so count the copy itself.
    await patch(`roles(${id})`, { description: `Copy of ${ROLE_FROM} with ${(await privileges(id)).length} privileges.` });
  }
  log("Role", ROLE);

  let pkg = await one(`pluginpackages?$select=pluginpackageid&$filter=uniquename eq ${q(PACKAGE)}`);
  if (!pkg) {
    const file = readdirSync(PLUGIN_DIR).find((n) => n.endsWith(".nupkg"));
    if (!file) throw new Error(`Build the plugin first: no .nupkg in ${PLUGIN_DIR}`);
    pkg = { pluginpackageid: (await post("pluginpackages", { name: PACKAGE, uniquename: PACKAGE, version: "1.0.0", content: readFileSync(PLUGIN_DIR + file).toString("base64") }, IN_SOLUTION)).entityId };
  }
  const assembly = await one(`pluginassemblies?$select=pluginassemblyid&$filter=_packageid_value eq ${pkg.pluginpackageid}`);
  const type = await one(`plugintypes?$select=plugintypeid&$filter=_pluginassemblyid_value eq ${assembly.pluginassemblyid} and typename eq ${q(PLUGIN_TYPE)}`);
  if (!(await one(`sdkmessageprocessingsteps?$select=sdkmessageprocessingstepid&$filter=name eq ${q(STEP)}`))) {
    const message = await one("sdkmessages?$select=sdkmessageid&$filter=name eq 'Create'");
    const filter = await one(`sdkmessagefilters?$select=sdkmessagefilterid&$filter=_sdkmessageid_value eq ${message.sdkmessageid} and primaryobjecttypecode eq ${q(TABLE)}`);
    await post("sdkmessageprocessingsteps", {
      name: STEP, description: "The sample customer's own plugin (upgrade test).", stage: 20, mode: 0, rank: 1, supporteddeployment: 0,
      "sdkmessageid@odata.bind": `/sdkmessages(${message.sdkmessageid})`,
      "sdkmessagefilterid@odata.bind": `/sdkmessagefilters(${filter.sdkmessagefilterid})`,
      "eventhandler_plugintype@odata.bind": `/plugintypes(${type.plugintypeid})`,
    }, IN_SOLUTION);
  }
  log("Plugin", PACKAGE, "on Create of a work order");
}

let passed = 0, failed = 0;
function ok(name, good, detail = "") {
  good ? passed++ : failed++;
  console.log(`  ${good ? "✓" : "✗"} ${name}${detail ? ": " + detail : ""}`);
}

async function check() {
  const ofs = await one("solutions?$select=version&$filter=uniquename eq 'OpenFieldService'");
  const sample = await one(`solutions?$select=solutionid&$filter=uniquename eq ${q(SOLUTION)}`);
  console.log(`Sample customer solution over Open Field Service ${ofs?.version}`);
  ok("the SampleCustomer solution is there", !!sample);
  ok("the extra column is there", !!(await column()));

  const f = await form();
  ok("the Work Order form has the customer's column", f.formxml.includes(`datafieldname="${COLUMN}"`));
  ok("the Work Order form still has Open Field Service's columns", ["ofs_serviceaccount", "ofs_workordertype", "ofs_systemstatus"].every((c) => f.formxml.includes(`datafieldname="${c}"`)));
  const v = await view();
  ok("the Active Work Orders view has the customer's column", v.layoutxml.includes(`name="${COLUMN}"`) && v.fetchxml.includes(`name="${COLUMN}"`));
  for (const [what, id, kind] of [["form", f.formid, "SystemForm"], ["view", v.savedqueryid, "SavedQuery"]]) {
    const layers = (await get(`msdyn_componentlayers?$select=msdyn_solutionname,msdyn_order&$filter=msdyn_componentid eq '${id}' and msdyn_solutioncomponentname eq '${kind}'`)).value
      .sort((a, b) => b.msdyn_order - a.msdyn_order).map((l) => l.msdyn_solutionname);
    ok(`the ${what}'s customer layer is on top of Open Field Service`, layers[0] === "Active" && layers.includes("OpenFieldService"), layers.join(" over "));
  }

  const r = await role(ROLE);
  const expected = Number(r?.description?.match(/with (\d+) privileges/)?.[1]);
  const have = r ? (await privileges(r.roleid)).length : 0;
  ok("the copied role keeps its privileges", !!r && have === expected, `${have} of ${expected}`);

  // The plugin: a new work order gets the customer's value, and Open Field Service's own plugins still run.
  const made = [];
  try {
    const type = (await post("ofs_workordertypes", { ofs_name: "OFS TEST Sample customer", ofs_requireserviceaccount: false })).entityId; made.push(["ofs_workordertypes", type]);
    const account = (await post("accounts", { name: "OFS TEST Sample customer" })).entityId; made.push(["accounts", account]);
    const wo = (await post("ofs_workorders", { ...(await bind(TABLE, "ofs_workordertype", type)), ...(await bind(TABLE, "ofs_serviceaccount", account)) })).entityId; made.push(["ofs_workorders", wo]);
    const row = await get(`ofs_workorders(${wo})?$select=${COLUMN},ofs_name`);
    ok("the customer's plugin fills its column on a new work order", row[COLUMN] === PLUGIN_VALUE, row[COLUMN] ?? "empty");
    const reqs = (await get(`ofs_resourcerequirements?$select=ofs_resourcerequirementid&$filter=_ofs_workorder_value eq ${wo}`)).value;
    reqs.forEach((x) => made.push(["ofs_resourcerequirements", x.ofs_resourcerequirementid]));
    ok("Open Field Service's plugins still run on the same save", !!row.ofs_name && reqs.length === 1, `${row.ofs_name}, ${reqs.length} requirement`);
  } finally {
    for (const [set, id] of made.reverse()) await del(`${set}(${id})`).catch((e) => console.log(`  could not remove ${set}(${id}): ${e.message}`));
  }
  console.log(`\n${passed} passed, ${failed} failed.`);
  process.exitCode = failed ? 1 : 0;
}

async function remove() {
  log("Environment", ENV_URL);
  const step = await one(`sdkmessageprocessingsteps?$select=sdkmessageprocessingstepid&$filter=name eq ${q(STEP)}`);
  if (step) await del(`sdkmessageprocessingsteps(${step.sdkmessageprocessingstepid})`);
  const pkg = await one(`pluginpackages?$select=pluginpackageid&$filter=uniquename eq ${q(PACKAGE)}`);
  if (pkg) await del(`pluginpackages(${pkg.pluginpackageid})`);
  log("Removed the plugin");
  const r = await role(ROLE);
  if (r) await del(`roles(${r.roleid})`);
  log("Removed the role");
  // Back to Open Field Service's own form and view: remove the customer's layer.
  const f = await form(), v = await view();
  await post("RemoveActiveCustomization", { LogicalName: "systemform", Id: f.formid });
  await post("RemoveActiveCustomization", { LogicalName: "savedquery", Id: v.savedqueryid });
  await publish();
  log("Removed the form and view changes");
  if (await column()) await del(`EntityDefinitions(LogicalName=${q(TABLE)})/Attributes(LogicalName=${q(COLUMN)})`);
  log("Removed the column");
  const s = await one(`solutions?$select=solutionid&$filter=uniquename eq ${q(SOLUTION)}`);
  if (s) await del(`solutions(${s.solutionid})`);
  const p = await one(`publishers?$select=publisherid&$filter=uniquename eq ${q(PUBLISHER.uniquename)}`);
  if (p) await del(`publishers(${p.publisherid})`);
  log("Removed the solution and its publisher");
}

const mode = process.argv[2];
if (mode === "create") await create();
else if (mode === "check") await check();
else if (mode === "remove") await remove();
else { console.log("Usage: node tests/customer-solution.mjs create|check|remove"); process.exitCode = 2; }
