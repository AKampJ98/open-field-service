// Applies the starting data to a development environment. Creates missing records with
// their fixed ids and leaves existing ones alone, so it never overwrites changes made
// in the environment (the package behaves the same on first install).
//
// Run: node data/seed.mjs

import { get, post, bind, entitySet, log } from "../lib/dataverse.mjs";
import { BOOKING_STATUSES, REQUIREMENT_STATUSES, BOOKING_SETUP_METADATA, WORK_HOUR_TEMPLATES, FIELD_SERVICE_SETTINGS } from "./starting-data.mjs";

async function ensure(table, record, describe) {
  const { id, ...fields } = record;
  const set = await entitySet(table);
  const found = (await get(`${set}?$select=${table}id&$filter=${table}id eq ${id}`)).value;
  if (found.length) { log("exists ", describe); return id; }
  await post(set, { [`${table}id`]: id, ...fields });
  log("created", describe);
  return id;
}

const ids = new Map();
for (const s of BOOKING_STATUSES) ids.set(`b:${s.ofs_name}`, await ensure("ofs_bookingstatus", s, `booking status ${s.ofs_name}`));
for (const s of REQUIREMENT_STATUSES) ids.set(`r:${s.ofs_name}`, await ensure("ofs_requirementstatus", s, `requirement status ${s.ofs_name}`));

const m = BOOKING_SETUP_METADATA;
const T = "ofs_bookingsetupmetadata";
await ensure(T, {
  id: m.id,
  ofs_entitylogicalname: m.ofs_entitylogicalname,
  ...(await bind(T, "ofs_defaultbookingcommittedstatus", ids.get(`b:${m.committed}`))),
  ...(await bind(T, "ofs_defaultbookingcanceledstatus", ids.get(`b:${m.canceled}`))),
  ...(await bind(T, "ofs_defaultbookingcompletedstatus", ids.get(`b:${m.completed}`))),
  ...(await bind(T, "ofs_defaultrequirementactivestatus", ids.get(`r:${m.requirementActive}`))),
  ...(await bind(T, "ofs_defaultrequirementcompletedstatus", ids.get(`r:${m.requirementCompleted}`))),
  ...(await bind(T, "ofs_defaultrequirementcanceledstatus", ids.get(`r:${m.requirementCanceled}`))),
  ...(m.ofs_defaultbookingduration ? { ofs_defaultbookingduration: m.ofs_defaultbookingduration } : {}),
}, "booking setup metadata for ofs_workorder");

for (const t of WORK_HOUR_TEMPLATES) {
  const { rules, ...tpl } = t;
  const tid = await ensure("ofs_workhourtemplate", tpl, `work hour template ${t.ofs_name}`);
  for (const r of rules) await ensure("ofs_calendarrule", { ...r, ...(await bind("ofs_calendarrule", "ofs_workhourtemplate", tid)) }, `calendar rule ${r.ofs_name}`);
}

const { ofs_startnowstatus: startNow, ...settings } = FIELD_SERVICE_SETTINGS;
await ensure("ofs_fieldservicesetting", { ...settings, ofs_agreementrecordgeneration: `${settings.ofs_agreementrecordgeneration}Z`,
  ...(await bind("ofs_fieldservicesetting", "ofs_startnowstatus", ids.get(`b:${startNow.ofs_name}`))) }, "field service settings");
