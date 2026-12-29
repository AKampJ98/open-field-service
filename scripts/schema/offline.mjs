// Switches on mobile offline ("Can be taken offline", IsOfflineInMobileClient) and change
// tracking for the tables in the technician app's offline profile
// (04-components/mobile-offline-profile.md). Mobile offline needs both; IsAvailableOffline
// alone is the older Outlook offline setting. Safe to run again.
//
// Run: node schema/offline.mjs

import { get, request, q, log, publishAll } from "../lib/dataverse.mjs";

export const OFFLINE_TABLES = [
  "ofs_bookableresourcebooking", "ofs_workorder", "ofs_workorderincident", "ofs_workorderproduct", "ofs_workorderservice",
  "ofs_workorderservicetask", "ofs_timeentry", "ofs_timeoffrequest", "ofs_functionallocation", "ofs_customerasset",
  "ofs_bookableresource", "ofs_resourcerequirement", "ofs_bookingstatus", "ofs_bookingsetupmetadata", "ofs_priority",
  "ofs_workordertype", "ofs_workordersubstatus", "ofs_incidenttype", "ofs_incidenttypeproduct", "ofs_incidenttypeservice",
  "ofs_incidenttypeservicetask", "ofs_servicetasktype", "ofs_product", "ofs_uom", "ofs_uomschedule", "ofs_warehouse",
  "account", "contact", "annotation",
  // Inspections (D42): the checklist, its versions, answers and photos work offline (BL17.6).
  "ofs_inspection", "ofs_inspectiondefinition", "ofs_inspectionresponse", "ofs_inspectionattachment",
  // Flexible planning (D52): My work plans the technician's jobs offline from their work hours and start location (BL21.6).
  "ofs_workhourassignment", "ofs_workhourtemplate", "ofs_calendarrule", "ofs_businessclosure", "ofs_requirementstatus",
  "ofs_fieldservicesetting", "ofs_organizationalunit", "systemuser",
  // Cases (D53): the case behind a booked work order, and the knowledge articles, read offline (BL22.14).
  "ofs_case", "ofs_knowledgearticle", "ofs_casecategory",
];

for (const t of OFFLINE_TABLES) {
  const e = await get(`EntityDefinitions(LogicalName=${q(t)})?$select=MetadataId,IsAvailableOffline,IsOfflineInMobileClient,ChangeTrackingEnabled,IsCustomEntity`);
  if (e.IsAvailableOffline && e.IsOfflineInMobileClient?.Value && e.ChangeTrackingEnabled) { log("already", t); continue; }
  const full = await get(`EntityDefinitions(${e.MetadataId})`);
  full.IsAvailableOffline = true;
  full.IsOfflineInMobileClient = { ...full.IsOfflineInMobileClient, Value: true };
  full.ChangeTrackingEnabled = true;
  await request("PUT", `EntityDefinitions(${e.MetadataId})`, full, { solution: e.IsCustomEntity, headers: { "MSCRM.MergeLabels": "true" } });
  log("enabled", t);
}
await publishAll();
log("Done.");
