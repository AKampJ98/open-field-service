// Demo data for trying the app: a small Danish service company with customers, sites,
// assets, a product catalog, incident types with templates, resources with work hours
// and a few work orders. Not part of the package; development and test environments only.
// Records are matched by name, so it can be run again.
//
// Run: node data/demo.mjs

import { get, post, patch, bind, entitySet, q, log } from "../lib/dataverse.mjs";
import { OPTION_PREFIX as P } from "../schema/model.mjs";

async function ensure(table, nameColumn, body) {
  const set = await entitySet(table);
  const found = (await get(`${set}?$select=${table === "account" ? "accountid" : table === "contact" ? "contactid" : table + "id"}&$filter=${nameColumn} eq ${q(body[nameColumn])}`)).value[0];
  const idCol = table === "account" ? "accountid" : table === "contact" ? "contactid" : `${table}id`;
  if (found) return found[idCol];
  const res = await post(set, body);
  log("created", table, body[nameColumn]);
  return res.entityId;
}
const b = (t, c, id) => bind(t, c, id);

// Customers and sites
const nordic = await ensure("account", "name", { name: "Nordic Pumps A/S", accountnumber: "10001", address1_line1: "Industrivej 12", address1_city: "Aarhus", address1_postalcode: "8000", address1_country: "Denmark", address1_latitude: 56.15674, address1_longitude: 10.21076 });
const city = await ensure("account", "name", { name: "City Lifts ApS", accountnumber: "10002", address1_line1: "Vestergade 4", address1_city: "Vejle", address1_postalcode: "7100", address1_country: "Denmark" });
const hansen = await ensure("contact", "fullname", { firstname: "Mette", lastname: "Hansen", fullname: "Mette Hansen", address1_line1: "Skovvej 3", address1_city: "Silkeborg", address1_postalcode: "8600", address1_country: "Denmark" });
const plant = await ensure("ofs_functionallocation", "ofs_name", { ofs_name: "Nordic Pumps – Plant 1", ofs_address1: "Industrivej 12", ofs_city: "Aarhus", ofs_postalcode: "8000", ofs_country: "Denmark", ofs_latitude: 56.15674, ofs_longitude: 10.21076 });
const pumpRoom = await ensure("ofs_functionallocation", "ofs_name", { ofs_name: "Plant 1 – Pump room", ...(await b("ofs_functionallocation", "ofs_parentfunctionallocation", plant)) });
const pump = await ensure("ofs_customerasset", "ofs_name", { ofs_name: "Pump P-101", ofs_assettag: "P-101", ...(await b("ofs_customerasset", "ofs_account", nordic)), ...(await b("ofs_customerasset", "ofs_functionallocation", pumpRoom)) });
await ensure("ofs_customerasset", "ofs_name", { ofs_name: "Pump P-101 motor", ofs_assettag: "P-101-M", ...(await b("ofs_customerasset", "ofs_parentasset", pump)) });

// Configuration
const repair = await ensure("ofs_workordertype", "ofs_name", { ofs_name: "Repair", ofs_requireserviceaccount: true });
const inspection = await ensure("ofs_workordertype", "ofs_name", { ofs_name: "Inspection", ofs_requireserviceaccount: false });
const urgent = await ensure("ofs_priority", "ofs_name", { ofs_name: "Urgent", ofs_priorityvalue: 90, ofs_levelofimportance: P + 9, ofs_prioritycolor: "#C50F1F" });
await ensure("ofs_priority", "ofs_name", { ofs_name: "Normal", ofs_priorityvalue: 50, ofs_levelofimportance: P + 4, ofs_prioritycolor: "#0F6CBD" });
await ensure("ofs_priority", "ofs_name", { ofs_name: "Low", ofs_priorityvalue: 10, ofs_levelofimportance: P, ofs_prioritycolor: "#8A8886" });
await ensure("ofs_workordersubstatus", "ofs_name", { ofs_name: "Waiting for parts", ofs_systemstatus: P, ofs_defaultsubstatus: false });

// Units and products (Product ID = ERP item number, D35)
const pieces = await ensure("ofs_uomschedule", "ofs_name", { ofs_name: "Pieces", ofs_baseuomname: "PCS" });
const time = await ensure("ofs_uomschedule", "ofs_name", { ofs_name: "Time", ofs_baseuomname: "HOUR" });
const unitOf = async (group) => (await get(`ofs_uoms?$select=ofs_uomid&$filter=_ofs_uomscheduleid_value eq ${group} and ofs_isschedulebaseuom eq true`)).value[0]?.ofs_uomid;
const pcs = await unitOf(pieces), hour = await unitOf(time);
const seal = await ensure("ofs_product", "ofs_name", { ofs_name: "Mechanical seal 40 mm", ofs_productnumber: "1000-40", ofs_quantitydecimal: 0, ofs_price: 450, ofs_fieldserviceproducttype: P,
  ...(await b("ofs_product", "ofs_defaultuomscheduleid", pieces)), ...(await b("ofs_product", "ofs_defaultuomid", pcs)) });
const bearing = await ensure("ofs_product", "ofs_name", { ofs_name: "Bearing 6205", ofs_productnumber: "1000-62", ofs_quantitydecimal: 0, ofs_price: 120, ofs_fieldserviceproducttype: P,
  ...(await b("ofs_product", "ofs_defaultuomscheduleid", pieces)), ...(await b("ofs_product", "ofs_defaultuomid", pcs)) });
const labour = await ensure("ofs_product", "ofs_name", { ofs_name: "Service technician", ofs_productnumber: "SVC-TECH", ofs_quantitydecimal: 2, ofs_price: 795, ofs_fieldserviceproducttype: P + 2,
  ...(await b("ofs_product", "ofs_defaultuomscheduleid", time)), ...(await b("ofs_product", "ofs_defaultuomid", hour)) });

// Tasks, characteristics, incident types with templates (D11, D36)
const check = await ensure("ofs_servicetasktype", "ofs_name", { ofs_name: "Check pressure and flow", ofs_estimatedduration: 20, ofs_description: "Measure pressure and flow before and after the repair." });
const replaceSeal = await ensure("ofs_servicetasktype", "ofs_name", { ofs_name: "Replace seal", ofs_estimatedduration: 40 });
const pumpCert = await ensure("ofs_characteristic", "ofs_name", { ofs_name: "Pump service certificate", ofs_characteristictype: P + 1 });
await ensure("ofs_characteristic", "ofs_name", { ofs_name: "Lift inspection", ofs_characteristictype: P });
const pumpFailure = await ensure("ofs_incidenttype", "ofs_name", { ofs_name: "Pump leaking", ofs_description: "The pump leaks at the shaft seal.", ...(await b("ofs_incidenttype", "ofs_defaultworkordertype", repair)) });
const existingLines = (await get(`ofs_incidenttypeproducts?$select=ofs_incidenttypeproductid&$filter=_ofs_incidenttype_value eq ${pumpFailure}`)).value.length;
if (!existingLines) {
  await post("ofs_incidenttypeproducts", { ofs_name: "Mechanical seal 40 mm", ofs_quantity: 1, ofs_lineorder: 1, ...(await b("ofs_incidenttypeproduct", "ofs_incidenttype", pumpFailure)), ...(await b("ofs_incidenttypeproduct", "ofs_product", seal)), ...(await b("ofs_incidenttypeproduct", "ofs_unit", pcs)) });
  await post("ofs_incidenttypeservices", { ofs_name: "Service technician", ofs_duration: 90, ofs_lineorder: 1, ...(await b("ofs_incidenttypeservice", "ofs_incidenttype", pumpFailure)), ...(await b("ofs_incidenttypeservice", "ofs_service", labour)), ...(await b("ofs_incidenttypeservice", "ofs_unit", hour)) });
  await post("ofs_incidenttypeservicetasks", { ofs_lineorder: 1, ...(await b("ofs_incidenttypeservicetask", "ofs_incidenttype", pumpFailure)), ...(await b("ofs_incidenttypeservicetask", "ofs_tasktype", replaceSeal)), ofs_estimatedduration: 40 });
  await post("ofs_incidenttypeservicetasks", { ofs_lineorder: 2, ...(await b("ofs_incidenttypeservicetask", "ofs_incidenttype", pumpFailure)), ...(await b("ofs_incidenttypeservicetask", "ofs_tasktype", check)), ofs_estimatedduration: 20 });
  await post("ofs_incidenttypecharacteristics", { ...(await b("ofs_incidenttypecharacteristic", "ofs_incidenttype", pumpFailure)), ...(await b("ofs_incidenttypecharacteristic", "ofs_characteristic", pumpCert)) });
  log("created template lines for Pump leaking");
}
await ensure("ofs_incidenttype", "ofs_name", { ofs_name: "Annual lift inspection", ofs_estimatedduration: 60, ...(await b("ofs_incidenttype", "ofs_defaultworkordertype", inspection)) });

// Holidays and resources with work hours (D03)
const dk = await ensure("ofs_businessclosurecalendar", "ofs_name", { ofs_name: "Denmark", ofs_description: "Danish public holidays." });
for (const [name, start, end] of [["Christmas Eve", "2026-12-24T00:00:00Z", "2026-12-25T00:00:00Z"], ["Christmas Day", "2026-12-25T00:00:00Z", "2026-12-26T00:00:00Z"], ["Boxing Day", "2026-12-26T00:00:00Z", "2026-12-27T00:00:00Z"], ["New Year's Day", "2027-01-01T00:00:00Z", "2027-01-02T00:00:00Z"]]) {
  await ensure("ofs_businessclosure", "ofs_name", { ofs_name: name, ofs_starttime: start, ofs_endtime: end, ...(await b("ofs_businessclosure", "ofs_businessclosurecalendar", dk)) });
}
const standard = (await get(`ofs_workhourtemplates?$select=ofs_workhourtemplateid&$filter=ofs_name eq 'Standard week'`)).value[0].ofs_workhourtemplateid;
const dkWeek = await ensure("ofs_workhourtemplate", "ofs_name", { ofs_name: "Standard week DK", ofs_description: "Monday to Friday 07:00–15:00, Danish holidays.", ofs_repeateverydays: 7, ofs_cyclestart: "2026-01-05", ...(await b("ofs_workhourtemplate", "ofs_businessclosurecalendar", dk)) });
if (!(await get(`ofs_calendarrules?$select=ofs_calendarruleid&$filter=_ofs_workhourtemplate_value eq ${dkWeek}`)).value.length) {
  await post("ofs_calendarrules", { ofs_name: "Day 1–5 07:00–15:00", ofs_startday: 1, ofs_endday: 5, ofs_starttime: P + 420, ofs_endtime: P + 900, ...(await b("ofs_calendarrule", "ofs_workhourtemplate", dkWeek)) });
}
const me = (await get("WhoAmI")).UserId;
const anna = await ensure("ofs_bookableresource", "ofs_name", { ofs_name: "Anna Berg", ofs_resourcetype: P, ofs_timezone: 105 });
const ben = await ensure("ofs_bookableresource", "ofs_name", { ofs_name: "Ben Holm", ofs_resourcetype: P, ofs_timezone: 105 });
const meRes = await ensure("ofs_bookableresource", "ofs_name", { ofs_name: "Me (demo technician)", ofs_resourcetype: P + 2, ofs_timezone: 105, ...(await b("ofs_bookableresource", "ofs_userid", me)) });
for (const r of [anna, ben, meRes]) {
  if (!(await get(`ofs_workhourassignments?$select=ofs_workhourassignmentid&$filter=_ofs_resource_value eq ${r}`)).value.length) {
    await post("ofs_workhourassignments", { ofs_startdate: "2026-01-05", ...(await b("ofs_workhourassignment", "ofs_resource", r)), ...(await b("ofs_workhourassignment", "ofs_workhourtemplate", r === meRes ? standard : dkWeek)) });
  }
}
if (!(await get(`ofs_bookableresourcecharacteristics?$select=ofs_bookableresourcecharacteristicid&$filter=_ofs_resource_value eq ${anna}`)).value.length) {
  await post("ofs_bookableresourcecharacteristics", { ...(await b("ofs_bookableresourcecharacteristic", "ofs_resource", anna)), ...(await b("ofs_bookableresourcecharacteristic", "ofs_characteristic", pumpCert)) });
}

// Territories (D44), a crew (D46) and a preferred technician (D45)
const aarhus = await ensure("territory", "name", { name: "Aarhus", description: "Aarhus and Silkeborg." });
const vejle = await ensure("territory", "name", { name: "Vejle" });
for (const [code, territory] of [["8000", aarhus], ["8600", aarhus], ["7100", vejle]]) {
  await ensure("ofs_postalcode", "ofs_name", { ofs_name: code, ofs_country: "Denmark", ...(await bind("ofs_postalcode", "ofs_serviceterritory", territory, "territory")) });
}
if (!(await get(`accounts(${city})?$select=_ofs_serviceterritory_value`))._ofs_serviceterritory_value) {
  await patch(`accounts(${city})`, { ...(await bind("account", "ofs_serviceterritory", vejle, "territory")) });
  log("City Lifts ApS is in Vejle");
}
for (const [label, resource, territory] of [["Anna Berg – Aarhus", anna, aarhus], ["Ben Holm – Aarhus", ben, aarhus], ["Ben Holm – Vejle", ben, vejle], ["Me – Vejle", meRes, vejle]]) {
  await ensure("ofs_resourceterritory", "ofs_name", { ofs_name: label, ...(await b("ofs_resourceterritory", "ofs_resource", resource)), ...(await bind("ofs_resourceterritory", "ofs_territory", territory, "territory")) });
}
const crew = await ensure("ofs_bookableresource", "ofs_name", { ofs_name: "Install team 1", ofs_resourcetype: P + 6, ofs_timezone: 105 });
await ensure("ofs_resourceterritory", "ofs_name", { ofs_name: "Install team 1 – Aarhus", ...(await b("ofs_resourceterritory", "ofs_resource", crew)), ...(await bind("ofs_resourceterritory", "ofs_territory", aarhus, "territory")) });
for (const [label, member, leader] of [["Install team 1 – Anna Berg", anna, true], ["Install team 1 – Ben Holm", ben, false]]) {
  await ensure("ofs_bookableresourcegroup", "ofs_name", { ofs_name: label, ofs_fromdate: "2026-12-01", ofs_crewmembertype: leader ? P : P + 1,
    ...(await b("ofs_bookableresourcegroup", "ofs_parentresource", crew)), ...(await b("ofs_bookableresourcegroup", "ofs_childresource", member)) });
}
await ensure("ofs_requirementresourcepreference", "ofs_name", { ofs_name: "City Lifts ApS – Ben Holm", ...(await b("ofs_requirementresourcepreference", "ofs_bookableresource", ben)), ...(await b("ofs_requirementresourcepreference", "ofs_account", city)) });
if (!(await get(`ofs_workorders?$select=ofs_workorderid&$filter=ofs_workordersummary eq 'Install a heat pump (two installers).'`)).value.length) {
  await post("ofs_workorders", { ofs_workordersummary: "Install a heat pump (two installers).", ...(await b("ofs_workorder", "ofs_workordertype", repair)), ...(await b("ofs_workorder", "ofs_serviceaccount", nordic)),
    ofs_address1: "Industrivej 12", ofs_city: "Aarhus", ofs_postalcode: "8000", ofs_country: "Denmark" });
  log("created the demo crew work order");
}

// Work orders
const woCount = (await get(`ofs_workorders?$select=ofs_workorderid&$filter=_ofs_serviceaccount_value eq ${nordic}`)).value.length;
if (!woCount) {
  await post("ofs_workorders", { ofs_workordersummary: "Pump P-101 is leaking at the shaft.", ...(await b("ofs_workorder", "ofs_workordertype", repair)), ...(await b("ofs_workorder", "ofs_serviceaccount", nordic)),
    ...(await b("ofs_workorder", "ofs_functionallocation", pumpRoom)), ...(await b("ofs_workorder", "ofs_primaryincidenttype", pumpFailure)), ...(await b("ofs_workorder", "ofs_customerasset", pump)), ...(await b("ofs_workorder", "ofs_priority", urgent)),
    ofs_address1: "Industrivej 12", ofs_city: "Aarhus", ofs_postalcode: "8000", ofs_country: "Denmark" });
  await post("ofs_workorders", { ofs_workordersummary: "Yearly inspection of the passenger lift.", ...(await b("ofs_workorder", "ofs_workordertype", inspection)), ...(await b("ofs_workorder", "ofs_serviceaccount", city)),
    ofs_address1: "Vestergade 4", ofs_city: "Vejle", ofs_postalcode: "7100", ofs_country: "Denmark" });
  await post("ofs_workorders", { ofs_workordersummary: "Household: heat pump makes noise.", ...(await b("ofs_workorder", "ofs_workordertype", inspection)), ...(await b("ofs_workorder", "ofs_reportedbycontact", hansen)),
    ofs_address1: "Skovvej 3", ofs_city: "Silkeborg", ofs_postalcode: "8600", ofs_country: "Denmark" });
  log("created 3 demo work orders");
}
void bearing;
log("Demo data ready.");
