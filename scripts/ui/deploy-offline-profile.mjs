// The technician app's mobile offline profile (04-components/mobile-offline-profile.md, D26).
// Rebuilds the profile's tables, filters and relationships from the definition below, links it
// to the technician app and adds it to the solution. Safe to run again.
//
// How Dataverse stores a profile (as the app designer writes it):
//   - one item per table; recorddistributioncriteria 0 = related rows only, 2 = organization rows
//     (with recordsownedbyme for "user's rows"), 3 = custom filter (profileitementityfilter);
//   - an association on the item of the table rows are reached FROM, naming the relationship that
//     leads to the related table (selectedrelationshipsschema -1).
// Tables must allow mobile offline first (schema/offline.mjs). Filters on related tables must use link-type "any".
//
// Run: node ui/deploy-offline-profile.mjs

import { get, post, patch, del, q, log, addAppComponents } from "../lib/dataverse.mjs";

const NAME = "Open Field Service Mobile - Offline Profile";
const OLD_NAMES = ["Open Field Service Mobile Profile"];
const DESCRIPTION = "Technician app offline data (04-components/mobile-offline-profile.md). Mirrors Microsoft's Field Service Mobile - Offline Profile. Adjust tables, filters and sync intervals in Power Apps.";
const MOBILE_APP = "ofs_OpenFieldServiceMobile";
const SYNC_MINUTES = 5; // as in Microsoft's profile

const fetch = (table, inner) => `<fetch version="1.0" mapping="logical"><entity name="${table}">${inner}</entity></fetch>`;
const active = `<condition attribute="statecode" operator="eq" value="0" />`;
const activeRows = (table) => ({ table, criteria: 3, filter: fetch(table, `<filter type="and">${active}</filter>`) });
const related = (table) => ({ table, criteria: 0 });

// Today or within the next seven days, as Microsoft's default, and since D52 the past 14 days, for My work's Overview (BL21.16).
const window = (column) => `<condition attribute="${column}" operator="last-x-days" value="14" /><condition attribute="${column}" operator="today" /><condition attribute="${column}" operator="next-x-days" value="7" />`;

const TABLES = [
  // Active bookings of the current user's resource that start or end in the past 14 days, today or within the next 7 days.
  { table: "ofs_bookableresourcebooking", criteria: 3,
    filter: fetch("ofs_bookableresourcebooking", `<filter type="and">${active}<filter type="or">${window("ofs_starttime")}${window("ofs_endtime")}</filter></filter>`
      + `<link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_resource" link-type="any"><filter type="and"><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity>`) },
  related("ofs_workorder"),
  related("ofs_workorderincident"), related("ofs_workorderproduct"), related("ofs_workorderservice"), related("ofs_workorderservicetask"),
  // Inspections (D42, BL17.6): the answers and photos of the technician's tasks, and all active templates and versions.
  related("ofs_inspectionresponse"), related("ofs_inspectionattachment"),
  related("annotation"),
  related("ofs_timeentry"),
  // The user's own resource's time off that ends today or later.
  { table: "ofs_timeoffrequest", criteria: 3,
    filter: fetch("ofs_timeoffrequest", `<filter type="and">${active}<filter type="or"><condition attribute="ofs_endtime" operator="today" /><condition attribute="ofs_endtime" operator="next-x-years" value="50" /></filter></filter>`
      + `<link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_resource" link-type="any"><filter type="and"><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity>`) },
  related("account"), related("contact"), related("ofs_functionallocation"), related("ofs_customerasset"),
  // The user's own resource.
  { table: "ofs_bookableresource", criteria: 3, filter: fetch("ofs_bookableresource", `<filter type="and">${active}<condition attribute="ofs_userid" operator="eq-userid" /></filter>`) },
  // D52: the requirements assigned to the user's resource, for My work's job list, as well as those of their bookings.
  { table: "ofs_resourcerequirement", criteria: 3,
    filter: fetch("ofs_resourcerequirement", `<filter type="and">${active}</filter>`
      + `<link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_assignedto" link-type="any"><filter type="and"><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity>`) },
  // D52: the user's own work hours, and the user (a Resource Address start location), for My work's plan (BL21.6, BL21.11).
  { table: "ofs_workhourassignment", criteria: 3,
    filter: fetch("ofs_workhourassignment", `<filter type="and">${active}</filter>`
      + `<link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_resource" link-type="any"><filter type="and"><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity>`) },
  { table: "systemuser", criteria: 3, filter: fetch("systemuser", `<filter type="and"><condition attribute="systemuserid" operator="eq-userid" /></filter>`) },
  ...["ofs_bookingstatus", "ofs_bookingsetupmetadata", "ofs_priority", "ofs_workordertype", "ofs_workordersubstatus", "ofs_incidenttype",
    "ofs_incidenttypeproduct", "ofs_incidenttypeservice", "ofs_incidenttypeservicetask", "ofs_servicetasktype", "ofs_product", "ofs_uom", "ofs_uomschedule", "ofs_warehouse",
    "ofs_inspection", "ofs_inspectiondefinition",
    "ofs_workhourtemplate", "ofs_calendarrule", "ofs_businessclosure", "ofs_requirementstatus", "ofs_fieldservicesetting", "ofs_organizationalunit",
    // D53: all active knowledge articles and their categories, for the incident type's articles panel (BL22.14).
    "ofs_knowledgearticle", "ofs_casecategory"].map(activeRows),
  // D53: the case a booked work order came from, read-only.
  related("ofs_case"),
];

// From table → relationship that leads to a related-only table.
const LINKS = [
  ["ofs_bookableresourcebooking", "ofs_bookableresourcebooking_workorder"],
  ["ofs_bookableresourcebooking", "ofs_bookableresourcebooking_resourcerequirement"],
  // D52: an assigned job's work order, for its customer, address and location.
  ["ofs_resourcerequirement", "ofs_resourcerequirement_workorder"],
  ["ofs_bookableresourcebooking", "ofs_timeentry_bookableresourcebooking"],
  ["ofs_workorder", "ofs_workorderincident_workorder"],
  ["ofs_workorder", "ofs_workorderproduct_workorder"],
  ["ofs_workorder", "ofs_workorderservice_workorder"],
  ["ofs_workorder", "ofs_workorderservicetask_workorder"],
  ["ofs_workorder", "ofs_workorder_Annotations"],
  ["ofs_workorder", "ofs_workorder_serviceaccount"],
  ["ofs_workorder", "ofs_workorder_reportedbycontact"],
  ["ofs_workorder", "ofs_workorder_functionallocation"],
  ["ofs_workorder", "ofs_workorder_customerasset"],
  ["ofs_workorder", "ofs_workorder_servicerequest"],
  ["ofs_workorderincident", "ofs_workorderincident_customerasset"],
  ["ofs_workorderincident", "ofs_workorderincident_functionallocation"],
  ["ofs_workorderservicetask", "ofs_workorderservicetask_inspectionresponseid"],
  ["ofs_inspectionresponse", "ofs_inspectionattachment_inspectionresponseid"],
  ["ofs_inspectionattachment", "ofs_inspectionattachment_Annotations"],
];

// Microsoft's limit: at most 15 related-only tables in a profile.
const relatedCount = TABLES.filter((t) => t.criteria === 0).length;
if (relatedCount > 15) throw new Error(`${relatedCount} related-only tables; the limit is 15.`);

// Profile
let profile = (await get(`mobileofflineprofiles?$select=mobileofflineprofileid,name&$filter=${[NAME, ...OLD_NAMES].map((n) => `name eq ${q(n)}`).join(" or ")}`)).value[0];
let profileId = profile?.mobileofflineprofileid;
if (profileId) await patch(`mobileofflineprofiles(${profileId})`, { name: NAME, description: DESCRIPTION });
else profileId = (await post("mobileofflineprofiles", { name: NAME, description: DESCRIPTION }, { solution: true })).entityId;

// Items: rebuilt from the definition (deleting an item deletes its associations).
for (const old of (await get(`mobileofflineprofileitems?$select=mobileofflineprofileitemid&$filter=_regardingobjectid_value eq ${profileId}`)).value) {
  await del(`mobileofflineprofileitems(${old.mobileofflineprofileitemid})`);
}
const items = new Map();
for (const t of TABLES) {
  const display = (await get(`EntityDefinitions(LogicalName=${q(t.table)})?$select=DisplayName`)).DisplayName?.UserLocalizedLabel?.Label ?? t.table;
  const body = { name: display, selectedentitytypecode: t.table, recorddistributioncriteria: t.criteria, syncintervalinminutes: SYNC_MINUTES,
    recordsownedbyme: false, getrelatedentityrecords: false, "regardingobjectid@odata.bind": `/mobileofflineprofiles(${profileId})` };
  if (t.filter) body.profileitementityfilter = t.filter;
  items.set(t.table, (await post("mobileofflineprofileitems", body)).entityId);
  log("table", t.table, t.criteria === 0 ? "related rows" : "custom filter");
}
for (const [from, schema] of LINKS) {
  const rel = (await get(`RelationshipDefinitions?$select=MetadataId,SchemaName&$filter=SchemaName eq ${q(schema)}`)).value[0];
  if (!rel) throw new Error(`Relationship ${schema} not found.`);
  await post("mobileofflineprofileitemassociations", { name: schema, relationshipdisplayname: schema, relationshipid: rel.MetadataId, selectedrelationshipsschema: -1,
    "regardingobjectid@odata.bind": `/mobileofflineprofileitems(${items.get(from)})` });
  log("related", from, "→", schema);
}

// Solution and app
await post("AddSolutionComponent", { ComponentId: profileId, ComponentType: 161, SolutionUniqueName: "OpenFieldService", AddRequiredComponents: false });
const app = (await get(`appmodules?$select=appmoduleid&$filter=uniquename eq ${q(MOBILE_APP)}`)).value[0];
const linked = (await get(`RetrieveAppComponents(AppModuleId=${app.appmoduleid})`)).value.some((c) => c.objectid === profileId);
if (!linked) await addAppComponents(app.appmoduleid, [{ logicalName: "mobileofflineprofile", id: profileId }]);
// The profile has a published and an unpublished copy, like other customizations: devices and
// solution exports use the published one, so the profile is published together with the app.
await post("PublishXml", { ParameterXml: `<importexportxml><mobileofflineprofiles><mobileofflineprofile>{${profileId}}</mobileofflineprofile></mobileofflineprofiles><appmodules><appmodule>{${app.appmoduleid}}</appmodule></appmodules></importexportxml>` });
const published = await get(`mobileofflineprofiles(${profileId})?$select=name`);
if (published.name !== NAME) throw new Error(`The offline profile was not published (published name: ${published.name}).`);
log(`Done: ${TABLES.length} tables (${relatedCount} related only), ${LINKS.length} relationships, linked to the technician app.`);
