// Scenario tests for the server-side logic (plugins), using the examples in the logic
// specifications. Creates its own records, named "OFS TEST", checks the outcome of each
// rule, and removes the records afterwards (keep them with --keep).
//
// Run: node tests/scenarios.mjs [--keep] [--only=name,name]

import { get, post, patch, del, bind, entitySet, getAll, log, DataverseError, API } from "../lib/dataverse.mjs";
import { OPTION_PREFIX as P } from "../schema/model.mjs";
import { BOOKING_STATUSES, REQUIREMENT_STATUSES, BOOKING_SETUP_METADATA, WORK_HOUR_TEMPLATES, FIELD_SERVICE_SETTINGS } from "../data/starting-data.mjs";

const args = process.argv.slice(2);
const keep = args.includes("--keep");
const only = (args.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);

const SYS = { Unscheduled: P, Scheduled: P + 1, InProgress: P + 2, Completed: P + 3, Posted: P + 4, Canceled: P + 5 };
const LINE = { Estimated: P, Used: P + 1 };
const STATUS = Object.fromEntries(BOOKING_STATUSES.map((s) => [s.ofs_name, s.id]));
const created = []; // [table, id] in creation order, for cleanup
let passed = 0, failed = 0;
const failures = [];

async function create(table, body) {
  const set = await entitySet(table);
  const res = await post(set, body);
  created.push([table, res.entityId]);
  return res.entityId;
}
async function read(table, id, select) { return get(`${await entitySet(table)}(${id})?$select=${select}`); }
async function update(table, id, body) { return patch(`${await entitySet(table)}(${id})`, body); }
async function list(table, filter, select) { return (await get(`${await entitySet(table)}?$select=${select}&$filter=${filter}`)).value; }
const b = (table, lookup, id, target) => bind(table, lookup, id, target);
const lk = (col) => `_${col}_value`;

function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? passed++ : failed++;
  if (!ok) failures.push(name);
  console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`);
}
async function expectError(name, fn, textPart) {
  try { await fn(); check(name, "saved", `blocked (${textPart})`); }
  catch (e) {
    const msg = e instanceof DataverseError ? e.message : String(e);
    check(name, msg.includes(textPart) ? "blocked" : msg, "blocked");
  }
}
async function waitFor(name, fn, timeoutMs = 120000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 3000));
  }
  return null;
}
const minutesBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);
const iso = (d) => new Date(d).toISOString();

// ---------------- Test data ----------------
async function setup() {
  log("Setting up test data…");
  const d = {};
  d.unitGroup = await create("ofs_uomschedule", { ofs_name: "OFS TEST Units", ofs_baseuomname: "Each" });
  d.timeGroup = await create("ofs_uomschedule", { ofs_name: "OFS TEST Time", ofs_baseuomname: "Hour" });
  const each = await waitFor("base unit", async () => (await list("ofs_uom", `_ofs_uomscheduleid_value eq ${d.unitGroup} and ofs_isschedulebaseuom eq true`, "ofs_uomid,ofs_name"))[0], 30000);
  const hour = (await list("ofs_uom", `_ofs_uomscheduleid_value eq ${d.timeGroup}`, "ofs_uomid"))[0];
  d.each = each?.ofs_uomid; d.hour = hour?.ofs_uomid;
  if (each) created.push(["ofs_uom", d.each]);
  if (hour) created.push(["ofs_uom", d.hour]);

  d.product = await create("ofs_product", { ofs_name: "OFS TEST Pump seal", ofs_productnumber: "OFS-TEST-1", ofs_quantitydecimal: 2, ofs_price: 100, ofs_fieldserviceproducttype: P,
    ...(await b("ofs_product", "ofs_defaultuomscheduleid", d.unitGroup)), ...(await b("ofs_product", "ofs_defaultuomid", d.each)) });
  d.service = await create("ofs_product", { ofs_name: "OFS TEST Labour", ofs_productnumber: "OFS-TEST-2", ofs_quantitydecimal: 2, ofs_price: 600, ofs_fieldserviceproducttype: P + 2,
    ...(await b("ofs_product", "ofs_defaultuomscheduleid", d.timeGroup)), ...(await b("ofs_product", "ofs_defaultuomid", d.hour)) });
  d.taskType = await create("ofs_servicetasktype", { ofs_name: "OFS TEST Check pressure", ofs_estimatedduration: 30 });
  d.characteristic = await create("ofs_characteristic", { ofs_name: "OFS TEST Gas safety", ofs_characteristictype: P + 1 });
  d.incidentType = await create("ofs_incidenttype", { ofs_name: "OFS TEST Pump failure", ofs_description: "Pump does not start." });
  d.incidentType2 = await create("ofs_incidenttype", { ofs_name: "OFS TEST Annual inspection", ofs_estimatedduration: 45 });
  await create("ofs_incidenttypeproduct", { ofs_quantity: 2, ofs_lineorder: 1, ...(await b("ofs_incidenttypeproduct", "ofs_incidenttype", d.incidentType)), ...(await b("ofs_incidenttypeproduct", "ofs_product", d.product)), ...(await b("ofs_incidenttypeproduct", "ofs_unit", d.each)) });
  await create("ofs_incidenttypeservice", { ofs_duration: 60, ofs_lineorder: 1, ...(await b("ofs_incidenttypeservice", "ofs_incidenttype", d.incidentType)), ...(await b("ofs_incidenttypeservice", "ofs_service", d.service)), ...(await b("ofs_incidenttypeservice", "ofs_unit", d.hour)) });
  await create("ofs_incidenttypeservicetask", { ofs_estimatedduration: 30, ofs_lineorder: 1, ...(await b("ofs_incidenttypeservicetask", "ofs_incidenttype", d.incidentType)), ...(await b("ofs_incidenttypeservicetask", "ofs_tasktype", d.taskType)) });
  await create("ofs_incidenttypecharacteristic", { ...(await b("ofs_incidenttypecharacteristic", "ofs_incidenttype", d.incidentType)), ...(await b("ofs_incidenttypecharacteristic", "ofs_characteristic", d.characteristic)) });
  d.woType = await create("ofs_workordertype", { ofs_name: "OFS TEST Repair", ofs_requireserviceaccount: false });
  d.account = await create("account", { name: "OFS TEST Nordic Pumps", accountnumber: "C-1001" });
  d.priority = await create("ofs_priority", { ofs_name: "OFS TEST Urgent", ofs_priorityvalue: 90 });
  d.priority2 = await create("ofs_priority", { ofs_name: "OFS TEST Normal", ofs_priorityvalue: 50 });
  d.resource = await create("ofs_bookableresource", { ofs_name: "OFS TEST Anna", ofs_resourcetype: P, ofs_timezone: 105 });
  d.resource2 = await create("ofs_bookableresource", { ofs_name: "OFS TEST Ben", ofs_resourcetype: P, ofs_timezone: 105 });
  return d;
}

async function newWorkOrder(d, extra = {}) {
  return create("ofs_workorder", { ...(await b("ofs_workorder", "ofs_workordertype", d.woType)), ...(await b("ofs_workorder", "ofs_serviceaccount", d.account)), ...extra });
}
async function primaryRequirement(woId) {
  return (await list("ofs_resourcerequirement", `_ofs_workorder_value eq ${woId} and ofs_isprimary eq true`, "ofs_resourcerequirementid,ofs_name,ofs_duration,_ofs_status_value,_ofs_priority_value,ofs_worklocation"))[0];
}
async function newBooking(d, reqId, resourceId, startHour, hours = 2) {
  const start = new Date(Date.UTC(2026, 11, 7, startHour, 0, 0));
  const end = new Date(start.getTime() + hours * 3600000);
  return create("ofs_bookableresourcebooking", { ofs_starttime: iso(start), ofs_endtime: iso(end),
    ...(await b("ofs_bookableresourcebooking", "ofs_resourcerequirement", reqId)), ...(await b("ofs_bookableresourcebooking", "ofs_resource", resourceId)) });
}
const setBooking = async (id, statusName, extra = {}) => update("ofs_bookableresourcebooking", id, { ...(await b("ofs_bookableresourcebooking", "ofs_bookingstatus", STATUS[statusName])), ...extra });
const woStatus = async (id) => (await read("ofs_workorder", id, "ofs_systemstatus")).ofs_systemstatus;
const reqStatusName = async (woId) => { const r = await primaryRequirement(woId); return (await read("ofs_requirementstatus", r[lk("ofs_status")], "ofs_name")).ofs_name; };

// ---------------- Scenarios ----------------
const SCENARIOS = {
  async startingData() {
    console.log("Starting data and the Set up action (D48)");
    const res = await post("ofs_SetUp", {});
    check("Set Up adds nothing when Booking Setup Metadata exists (D48)", [res.AlreadySetUp, res.RecordsCreated], [true, 0]);
    // Whichever way it was added (package, setup flow or seed script), the data is data/starting-data.mjs.
    const differences = [];
    const compare = async (table, rec) => {
      const fields = Object.entries(rec).filter(([k, v]) => k.startsWith("ofs_") && v !== null && typeof v !== "object");
      const row = await read(table, rec.id, fields.map(([k]) => k).join(",")).catch(() => null);
      if (!row) { differences.push(`${table} ${rec.id} missing`); return; }
      for (const [k, v] of fields) if (!String(row[k]).startsWith(String(v))) differences.push(`${table}.${k}: ${row[k]}`);
    };
    for (const r of BOOKING_STATUSES) await compare("ofs_bookingstatus", r);
    for (const r of REQUIREMENT_STATUSES) await compare("ofs_requirementstatus", r);
    for (const t of WORK_HOUR_TEMPLATES) { await compare("ofs_workhourtemplate", t); for (const r of t.rules) await compare("ofs_calendarrule", r); }
    const { ofs_startnowstatus: startNow, ...settings } = FIELD_SERVICE_SETTINGS;
    await compare("ofs_fieldservicesetting", settings);
    const startRow = await read("ofs_fieldservicesetting", FIELD_SERVICE_SETTINGS.id, lk("ofs_startnowstatus")).catch(() => null);
    if (startRow && startRow[lk("ofs_startnowstatus")] !== startNow.id) differences.push("ofs_fieldservicesetting.ofs_startnowstatus");
    const m = BOOKING_SETUP_METADATA, id = (list, name) => list.find((x) => x.ofs_name === name).id;
    const lookups = { ofs_defaultbookingcommittedstatus: id(BOOKING_STATUSES, m.committed), ofs_defaultbookingcanceledstatus: id(BOOKING_STATUSES, m.canceled), ofs_defaultbookingcompletedstatus: id(BOOKING_STATUSES, m.completed),
      ofs_defaultrequirementactivestatus: id(REQUIREMENT_STATUSES, m.requirementActive), ofs_defaultrequirementcompletedstatus: id(REQUIREMENT_STATUSES, m.requirementCompleted), ofs_defaultrequirementcanceledstatus: id(REQUIREMENT_STATUSES, m.requirementCanceled) };
    const meta = await read("ofs_bookingsetupmetadata", m.id, ["ofs_entitylogicalname", ...Object.keys(lookups).map(lk)].join(",")).catch(() => null);
    if (!meta) differences.push("ofs_bookingsetupmetadata missing");
    else for (const [k, v] of Object.entries(lookups)) if (meta[lk(k)] !== v) differences.push(`ofs_bookingsetupmetadata.${k}`);
    check("the starting data matches data/starting-data.mjs (D48)", differences, []);
  },

  async unitsAndCatalog(d) {
    console.log("Unit group base unit, incident type duration (D23, BL03.10)");
    const each = await read("ofs_uom", d.each, "ofs_name,ofs_quantity,ofs_isschedulebaseuom,_ofs_baseuom_value");
    check("base unit created with the group's Base Unit Name", each.ofs_name, "Each");
    check("base unit is the schedule base, quantity 1, its own base", [each.ofs_isschedulebaseuom, Number(each.ofs_quantity), each[lk("ofs_baseuom")]], [true, 1, d.each]);
    const it = await read("ofs_incidenttype", d.incidentType, "ofs_estimatedduration");
    check("incident type duration = sum of its task durations", it.ofs_estimatedduration, 30);
  },

  async intakeAndRequirement(d) {
    console.log("Work order intake and primary requirement (BL01.7, BL04.1, BL04.2, BL04.3)");
    const wo = await newWorkOrder(d, { ...(await b("ofs_workorder", "ofs_priority", d.priority)) });
    const w = await read("ofs_workorder", wo, "ofs_name");
    check("work order number from the autonumber", /^WO-\d{6}$/.test(w.ofs_name), true);
    const req = await primaryRequirement(wo);
    check("one primary requirement is created", !!req, true);
    check("requirement name = work order number, Onsite, Active", [req?.ofs_name, req?.ofs_worklocation, await reqStatusName(wo)], [w.ofs_name, P, "Active"]);
    check("requirement takes the work order's priority", req?.[lk("ofs_priority")], d.priority);
    await update("ofs_workorder", wo, { ...(await b("ofs_workorder", "ofs_priority", d.priority2)) });
    check("priority change is copied to the requirement (BL04.2)", (await primaryRequirement(wo))[lk("ofs_priority")], d.priority2);
    const all = await list("ofs_resourcerequirement", `_ofs_workorder_value eq ${wo}`, "ofs_resourcerequirementid");
    check("exactly one requirement", all.length, 1);
    const svc = await create("ofs_workorderservice", { ofs_name: "OFS TEST Labour", ofs_estimateduration: 90, ofs_duration: 90, ofs_linestatus: LINE.Estimated,
      ...(await b("ofs_workorderservice", "ofs_workorder", wo)), ...(await b("ofs_workorderservice", "ofs_service", d.service)), ...(await b("ofs_workorderservice", "ofs_unit", d.hour)) });
    check("a service's Estimate Duration counts towards the requirement (BL04.3)", (await primaryRequirement(wo)).ofs_duration, 90);
    await update("ofs_workorderservice", svc, { ofs_estimateduration: 120 });
    check("changing it updates the requirement (BL04.2)", (await primaryRequirement(wo)).ofs_duration, 120);
  },

  async incidentsAndTemplates(d) {
    console.log("Incidents and templates (BL03.1–BL03.5, BL03.2, D36)");
    const wo = await newWorkOrder(d, { ...(await b("ofs_workorder", "ofs_primaryincidenttype", d.incidentType)) });
    const incidents = await list("ofs_workorderincident", `_ofs_workorder_value eq ${wo}`, "ofs_workorderincidentid,ofs_isprimary,ofs_name,ofs_description,ofs_estimatedduration,_ofs_resourcerequirement_value");
    check("primary incident type creates a primary incident", incidents.length === 1 && incidents[0].ofs_isprimary, true);
    check("incident takes the type's name, description and duration", [incidents[0]?.ofs_name, incidents[0]?.ofs_description, incidents[0]?.ofs_estimatedduration], ["OFS TEST Pump failure", "Pump does not start.", 30]);
    const req = await primaryRequirement(wo);
    check("incident points at the primary requirement", incidents[0]?.[lk("ofs_resourcerequirement")], req.ofs_resourcerequirementid);
    const w = await read("ofs_workorder", wo, "ofs_primaryincidentdescription,ofs_primaryincidentestimatedduration");
    check("primary incident is mirrored onto the work order (BL03.4)", [w.ofs_primaryincidentdescription, w.ofs_primaryincidentestimatedduration], ["Pump does not start.", 30]);
    check("requirement duration = incident duration (BL04.3)", req.ofs_duration, 30);

    const lines = await waitFor("template copy", async () => {
      const p = await list("ofs_workorderproduct", `_ofs_workorder_value eq ${wo}`, "ofs_quantity,ofs_estimatequantity,ofs_linestatus,ofs_name,ofs_unitamount,_ofs_workorderincident_value");
      const s = await list("ofs_workorderservice", `_ofs_workorder_value eq ${wo}`, "ofs_duration,ofs_estimateduration,ofs_linestatus,ofs_unitamount");
      const t = await list("ofs_workorderservicetask", `_ofs_workorder_value eq ${wo}`, "ofs_estimatedduration,ofs_name");
      const c = await list("ofs_requirementcharacteristic", `_ofs_resourcerequirement_value eq ${req.ofs_resourcerequirementid}`, "ofs_name");
      return p.length && s.length && t.length && c.length ? { p, s, t, c } : null;
    });
    check("template lines are copied in the background (BL03.5)", !!lines, true);
    if (lines) {
      check("product copied as Estimated with quantity 2", [lines.p.length, Number(lines.p[0].ofs_quantity), Number(lines.p[0].ofs_estimatequantity), lines.p[0].ofs_linestatus, lines.p[0].ofs_name], [1, 2, 2, LINE.Estimated, "OFS TEST Pump seal"]);
      check("product line linked to the incident", lines.p[0][lk("ofs_workorderincident")], incidents[0].ofs_workorderincidentid);
      check("copied lines take the List Price as Unit Amount (BL08.9)", [Number(lines.p[0].ofs_unitamount), Number(lines.s[0].ofs_unitamount)], [100, 600]);
      check("service copied as Estimated with 60 minutes", [lines.s.length, lines.s[0].ofs_duration, lines.s[0].ofs_estimateduration, lines.s[0].ofs_linestatus], [1, 60, 60, LINE.Estimated]);
      check("task copied with the task type's name and 30 minutes", [lines.t.length, lines.t[0].ofs_name, lines.t[0].ofs_estimatedduration], [1, "OFS TEST Check pressure", 30]);
      check("characteristic copied to the requirement (D36)", [lines.c.length, lines.c[0].ofs_name], [1, "OFS TEST Gas safety"]);
      const reqAfter = await primaryRequirement(wo);
      check("requirement duration = incident 30 + service estimate 60 (BL04.3)", reqAfter.ofs_duration, 90);
    }

    await update("ofs_workorder", wo, { ...(await b("ofs_workorder", "ofs_primaryincidenttype", d.incidentType2)) });
    const after = await list("ofs_workorderincident", `_ofs_workorder_value eq ${wo}`, "ofs_isprimary,_ofs_incidenttype_value");
    const primaries = after.filter((i) => i.ofs_isprimary);
    check("changing the type adds a new primary incident and keeps the old one (BL03.2)", [after.length, primaries.length, primaries[0]?.[lk("ofs_incidenttype")]], [2, 1, d.incidentType2]);
  },

  async primaryIncidentSync(d) {
    console.log("Primary incident fields on the work order, and a deleted or deactivated primary incident (BL03.12, BL03.13)");
    const asset = await create("ofs_customerasset", { ofs_name: "OFS TEST Lift motor" });
    const wo = await newWorkOrder(d, { ...(await b("ofs_workorder", "ofs_primaryincidenttype", d.incidentType2)) });
    const primaryOf = async () => (await list("ofs_workorderincident", `_ofs_workorder_value eq ${wo} and ofs_isprimary eq true and statecode eq 0`,
      "ofs_workorderincidentid,ofs_description,ofs_estimatedduration,_ofs_customerasset_value,_ofs_incidenttype_value"))[0];
    const first = await primaryOf();
    check("the work order starts with its primary incident", !!first, true);

    await update("ofs_workorder", wo, { ofs_primaryincidentdescription: "Inspect the lift doors too.", ofs_primaryincidentestimatedduration: 60, ...(await b("ofs_workorder", "ofs_customerasset", asset)) });
    const synced = await primaryOf();
    check("work order edits reach the primary incident (BL03.12)", [synced?.ofs_description, synced?.ofs_estimatedduration, synced?.[lk("ofs_customerasset")]], ["Inspect the lift doors too.", 60, asset]);
    check("the new duration reaches the requirement (BL04.2)", (await primaryRequirement(wo)).ofs_duration, 60);
    const w1 = await read("ofs_workorder", wo, "ofs_primaryincidentdescription,ofs_primaryincidentestimatedduration");
    check("the work order keeps what was typed", [w1.ofs_primaryincidentdescription, w1.ofs_primaryincidentestimatedduration], ["Inspect the lift doors too.", 60]);

    const addIncident = async (description, type) => {
      const id = await create("ofs_workorderincident", { ofs_description: description,
        ...(await b("ofs_workorderincident", "ofs_workorder", wo)), ...(await b("ofs_workorderincident", "ofs_incidenttype", type)) });
      // Let its template copy (in the background) finish before incidents are deleted.
      await waitFor("template copy", async () => (await list("ofs_workorderservicetask", `_ofs_workorderincident_value eq ${id}`, "ofs_name")).length > 0);
      return id;
    };
    const second = await addIncident("Second issue", d.incidentType);
    const third = await addIncident("Third issue", d.incidentType);
    await update("ofs_workorderincident", first.ofs_workorderincidentid, { statecode: 1, statuscode: 2 });
    const afterDeactivate = await primaryOf();
    const w2 = await read("ofs_workorder", wo, "_ofs_primaryincidenttype_value,ofs_primaryincidentdescription");
    check("deactivating the primary incident makes the oldest other one primary and copies it to the work order (BL03.13)",
      [afterDeactivate?.ofs_workorderincidentid, w2[lk("ofs_primaryincidenttype")], w2.ofs_primaryincidentdescription], [second, d.incidentType, "Second issue"]);

    await del(`${await entitySet("ofs_workorderincident")}(${second})`);
    const afterDelete = await primaryOf();
    check("deleting the primary incident makes the remaining active one primary (BL03.13)",
      [afterDelete?.ofs_workorderincidentid, (await read("ofs_workorder", wo, "ofs_primaryincidentdescription")).ofs_primaryincidentdescription], [third, "Third issue"]);

    // The deactivated first incident is never promoted again.
    await del(`${await entitySet("ofs_workorderincident")}(${third})`);
    const w3 = await read("ofs_workorder", wo, "_ofs_primaryincidenttype_value,ofs_primaryincidentdescription,ofs_primaryincidentestimatedduration,_ofs_customerasset_value");
    check("with no incident left the work order's primary incident fields are cleared (BL03.13)",
      [w3[lk("ofs_primaryincidenttype")], w3.ofs_primaryincidentdescription ?? null, w3.ofs_primaryincidentestimatedduration ?? null, w3[lk("ofs_customerasset")]], [null, null, null, null]);
  },

  async bookingsAndStatus(d) {
    console.log("Bookings and work order status (BL05.1, BL05.4, BL06, BL04.5)");
    const wo = await newWorkOrder(d);
    const req = await primaryRequirement(wo);
    await expectError("End before Start is rejected (BL05.1)", async () => {
      await create("ofs_bookableresourcebooking", { ofs_starttime: iso(Date.UTC(2026, 11, 7, 10)), ofs_endtime: iso(Date.UTC(2026, 11, 7, 9)),
        ...(await b("ofs_bookableresourcebooking", "ofs_resourcerequirement", req.ofs_resourcerequirementid)), ...(await b("ofs_bookableresourcebooking", "ofs_resource", d.resource)) });
    }, "End Time must be after Start Time");
    const bk = await newBooking(d, req.ofs_resourcerequirementid, d.resource, 8, 2);
    const bkRow = await read("ofs_bookableresourcebooking", bk, "ofs_name,ofs_duration,_ofs_workorder_value,_ofs_bookingstatus_value");
    const w = await read("ofs_workorder", wo, "ofs_name,ofs_systemstatus");
    check("booking takes the work order, name, Scheduled and 120 minutes (BL05.1)", [bkRow[lk("ofs_workorder")], bkRow.ofs_name, bkRow[lk("ofs_bookingstatus")], bkRow.ofs_duration], [wo, w.ofs_name, STATUS.Scheduled, 120]);
    check("work order becomes Scheduled (BL06)", w.ofs_systemstatus, SYS.Scheduled);
    await update("ofs_bookableresourcebooking", bk, { ofs_endtime: iso(Date.UTC(2026, 11, 7, 11)) });
    check("moving the end recalculates Duration (BL05.4)", (await read("ofs_bookableresourcebooking", bk, "ofs_duration")).ofs_duration, 180);
    await setBooking(bk, "In Progress");
    check("In Progress → work order In Progress", await woStatus(wo), SYS.InProgress);
    await setBooking(bk, "Completed", { ofs_actualendtime: iso(Date.UTC(2026, 11, 7, 10, 45)) });
    const done = await read("ofs_workorder", wo, "ofs_systemstatus,ofs_completedon");
    check("Completed → work order Completed", done.ofs_systemstatus, SYS.Completed);
    check("Completed On = the booking's Actual End Time (BL06.3)", iso(done.ofs_completedon), iso(Date.UTC(2026, 11, 7, 10, 45)));
    check("requirement becomes Completed (BL04.5, BL04.10)", await reqStatusName(wo), "Completed");
    const bk2 = await newBooking(d, req.ofs_resourcerequirementid, d.resource2, 12, 1);
    check("adding a booking reopens the work order to In Progress (D34)", await woStatus(wo), SYS.InProgress);
    check("and the requirement returns to Active (BL04.5)", await reqStatusName(wo), "Active");
    await setBooking(bk2, "Canceled");
    check("canceling it completes the work order again", await woStatus(wo), SYS.Completed);
  },

  async followUp(d) {
    console.log("Follow-up required (D10, BL06, BL04.5)");
    const wo = await newWorkOrder(d);
    const req = await primaryRequirement(wo);
    const bk = await newBooking(d, req.ofs_resourcerequirementid, d.resource, 8);
    await setBooking(bk, "Follow-up required");
    check("only a Follow-up required booking → Unscheduled", await woStatus(wo), SYS.Unscheduled);
    check("requirement stays Active for the return visit", await reqStatusName(wo), "Active");
  },

  async cancelAndReopen(d) {
    console.log("Cancel and reopen (BL07.1, BL07.2, BL07.3, BL07.5, BL04.6, BL04.7)");
    const wo = await newWorkOrder(d);
    const req = await primaryRequirement(wo);
    const bk = await newBooking(d, req.ofs_resourcerequirementid, d.resource, 8);
    await setBooking(bk, "In Progress");
    await expectError("canceling with a booking in progress is blocked (BL07.1)", () => update("ofs_workorder", wo, { ofs_systemstatus: SYS.Canceled }), "in progress");
    await setBooking(bk, "Scheduled");
    const bk2 = await newBooking(d, req.ofs_resourcerequirementid, d.resource2, 10);
    await update("ofs_workorder", wo, { ofs_systemstatus: SYS.Canceled });
    const w = await read("ofs_workorder", wo, "ofs_systemstatus,ofs_timeclosed,_ofs_closedby_value");
    check("work order Canceled with Closed By and Closed On (BL07.2)", [w.ofs_systemstatus, !!w.ofs_timeclosed, !!w[lk("ofs_closedby")]], [SYS.Canceled, true, true]);
    const statuses = await list("ofs_bookableresourcebooking", `_ofs_workorder_value eq ${wo}`, "_ofs_bookingstatus_value");
    check("its Scheduled bookings get the Canceled status (BL07.1)", statuses.every((s) => s[lk("ofs_bookingstatus")] === STATUS.Canceled), true);
    check("requirement Canceled (BL04.6)", await reqStatusName(wo), "Canceled");
    await setBooking(bk2, "Scheduled");
    check("a booking change keeps the work order Canceled (BL07.3)", await woStatus(wo), SYS.Canceled);
    await update("ofs_workorder", wo, { ofs_systemstatus: SYS.Scheduled });
    const re = await read("ofs_workorder", wo, "ofs_systemstatus,ofs_timeclosed,_ofs_closedby_value");
    check("reopening goes to Unscheduled and clears Closed By/On (BL07.5)", [re.ofs_systemstatus, re.ofs_timeclosed ?? null, re[lk("ofs_closedby")] ?? null], [SYS.Unscheduled, null, null]);
    check("requirement back to Active (BL04.7)", await reqStatusName(wo), "Active");
  },

  async completeByHand(d) {
    console.log("Complete by hand (BL07.4, BL04.10)");
    const wo = await newWorkOrder(d);
    const req = await primaryRequirement(wo);
    const bk = await newBooking(d, req.ofs_resourcerequirementid, d.resource, 8);
    await update("ofs_workorder", wo, { ofs_systemstatus: SYS.Completed });
    const w = await read("ofs_workorder", wo, "ofs_systemstatus,ofs_completedon");
    check("work order Completed with Completed On", [w.ofs_systemstatus, !!w.ofs_completedon], [SYS.Completed, true]);
    check("open booking gets the Completed status", (await read("ofs_bookableresourcebooking", bk, "_ofs_bookingstatus_value"))[lk("ofs_bookingstatus")], STATUS.Completed);
    const bkTimes = await read("ofs_bookableresourcebooking", bk, "ofs_actualendtime");
    check("actual times are not filled in (D16)", bkTimes.ofs_actualendtime ?? null, null);
    check("requirement Completed (BL04.10)", await reqStatusName(wo), "Completed");
  },

  async postingAndInvoice(d) {
    console.log("Posting and the invoice basis (BL14)");
    const wo = await newWorkOrder(d);
    await expectError("only a Completed work order can be posted (BL14.1)", () => update("ofs_workorder", wo, { ofs_systemstatus: SYS.Posted }), "Only a completed work order");
    const prod = await create("ofs_workorderproduct", { ofs_name: "OFS TEST Pump seal", ofs_quantity: 3, ofs_qtytobill: 2, ofs_unitamount: 100, ofs_discountpercent: 10, ofs_linestatus: LINE.Used, ofs_lineorder: 1,
      ...(await b("ofs_workorderproduct", "ofs_workorder", wo)), ...(await b("ofs_workorderproduct", "ofs_product", d.product)), ...(await b("ofs_workorderproduct", "ofs_unit", d.each)) });
    await create("ofs_workorderproduct", { ofs_name: "Warranty part", ofs_quantity: 1, ofs_qtytobill: 0, ofs_linestatus: LINE.Used,
      ...(await b("ofs_workorderproduct", "ofs_workorder", wo)), ...(await b("ofs_workorderproduct", "ofs_product", d.product)), ...(await b("ofs_workorderproduct", "ofs_unit", d.each)) });
    await create("ofs_workorderproduct", { ofs_name: "Estimated only", ofs_quantity: 5, ofs_linestatus: LINE.Estimated,
      ...(await b("ofs_workorderproduct", "ofs_workorder", wo)), ...(await b("ofs_workorderproduct", "ofs_product", d.product)), ...(await b("ofs_workorderproduct", "ofs_unit", d.each)) });
    await create("ofs_workorderservice", { ofs_name: "OFS TEST Labour", ofs_duration: 90, ofs_unitamount: 600, ofs_linestatus: LINE.Used,
      ...(await b("ofs_workorderservice", "ofs_workorder", wo)), ...(await b("ofs_workorderservice", "ofs_service", d.service)), ...(await b("ofs_workorderservice", "ofs_unit", d.hour)) });
    const prodRow = await read("ofs_workorderproduct", prod, "ofs_totalamount");
    check("product Total Amount = 100 × 2 to bill × 90% (BL08.10)", Number(prodRow.ofs_totalamount), 180);
    const svcRow = (await list("ofs_workorderservice", `_ofs_workorder_value eq ${wo}`, "ofs_totalamount"))[0];
    check("service Total Amount = 600 × 1.5 hours (BL08.10)", Number(svcRow.ofs_totalamount), 900);
    const noPrice = (await list("ofs_workorderproduct", `_ofs_workorder_value eq ${wo} and ofs_name eq 'Warranty part'`, "ofs_totalamount"))[0];
    check("no Unit Amount → Total Amount empty", noPrice.ofs_totalamount ?? null, null);
    await update("ofs_workorder", wo, { ofs_systemstatus: SYS.Completed });
    await update("ofs_workorder", wo, { ofs_systemstatus: SYS.Posted });
    const w = await read("ofs_workorder", wo, "ofs_name,ofs_systemstatus,ofs_timeclosed");
    check("work order Posted with Closed On", [w.ofs_systemstatus, !!w.ofs_timeclosed], [SYS.Posted, true]);
    const inv = (await list("ofs_invoice", `_ofs_workorder_value eq ${wo}`, "ofs_invoiceid,ofs_name,ofs_invoicenumber,_ofs_customerid_value,ofs_datedelivered,statuscode"))[0];
    check("one invoice, named by the work order, customer = service account", [!!inv, inv?.ofs_name, inv?.[lk("ofs_customerid")]], [true, w.ofs_name, d.account]);
    check("invoice ID from the autonumber, status New", [/^INV-\d{6}$/.test(inv?.ofs_invoicenumber ?? ""), inv?.statuscode], [true, 1]);
    check("Date Delivered is set", !!inv?.ofs_datedelivered, true);
    if (inv) {
      created.push(["ofs_invoice", inv.ofs_invoiceid]);
      const lines = (await list("ofs_invoicedetail", `_ofs_invoiceid_value eq ${inv.ofs_invoiceid}`, "ofs_lineitemnumber,ofs_quantity,ofs_priceperunit,ofs_manualdiscountamount,_ofs_productid_value"))
        .sort((x, y) => x.ofs_lineitemnumber - y.ofs_lineitemnumber);
      check("two lines: used product, then service; warranty and estimated lines left out", lines.map((l) => [l.ofs_lineitemnumber, l[lk("ofs_productid")]]), [[1, d.product], [2, d.service]]);
      check("product: quantity to bill 2, price 100, discount 10% = 20", [Number(lines[0]?.ofs_quantity), Number(lines[0]?.ofs_priceperunit), Number(lines[0]?.ofs_manualdiscountamount)], [2, 100, 20]);
      check("service: 90 minutes = 1.5 hours at 600", [Number(lines[1]?.ofs_quantity), Number(lines[1]?.ofs_priceperunit), Number(lines[1]?.ofs_manualdiscountamount)], [1.5, 600, 0]);
      const ext = (await list("ofs_invoicedetail", `_ofs_invoiceid_value eq ${inv.ofs_invoiceid}`, "ofs_lineitemnumber,ofs_extendedamount")).sort((x, y) => x.ofs_lineitemnumber - y.ofs_lineitemnumber);
      check("Extended Amount = price × quantity − discount (BL14.4)", ext.map((l) => Number(l.ofs_extendedamount)), [180, 900]);
    }
    await expectError("a posted work order can't change status (BL14.5)", () => update("ofs_workorder", wo, { ofs_systemstatus: SYS.Completed }), "posted");
    void prod;
  },

  async assets(d) {
    console.log("Asset hierarchy (BL12.1)");
    const root = await create("ofs_customerasset", { ofs_name: "OFS TEST Chiller" });
    const mid = await create("ofs_customerasset", { ofs_name: "OFS TEST Compressor", ...(await b("ofs_customerasset", "ofs_parentasset", root)) });
    const leaf = await create("ofs_customerasset", { ofs_name: "OFS TEST Valve", ...(await b("ofs_customerasset", "ofs_parentasset", mid)) });
    check("child and grandchild get the root as Top-Level Asset", [(await read("ofs_customerasset", mid, "_ofs_masterasset_value"))[lk("ofs_masterasset")], (await read("ofs_customerasset", leaf, "_ofs_masterasset_value"))[lk("ofs_masterasset")]], [root, root]);
    const newRoot = await create("ofs_customerasset", { ofs_name: "OFS TEST Plant" });
    await update("ofs_customerasset", root, { ...(await b("ofs_customerasset", "ofs_parentasset", newRoot)) });
    check("moving the tree updates every descendant", [(await read("ofs_customerasset", root, "_ofs_masterasset_value"))[lk("ofs_masterasset")], (await read("ofs_customerasset", leaf, "_ofs_masterasset_value"))[lk("ofs_masterasset")]], [newRoot, newRoot]);
  },

  async agreements(d) {
    console.log("Agreements: booking dates, generated work orders and bookings (BL16)");
    const AGR = { Estimate: P, Active: P + 1, Expired: P + 2, Canceled: P + 3 };
    const DATE = { Active: P, Processed: P + 1, Canceled: P + 2 };
    const day = (offset) => { const t = new Date(); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + offset)); };
    const ymd = (dt) => dt.toISOString().slice(0, 10);
    const mdy = (dt) => `${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${String(dt.getUTCDate()).padStart(2, "0")}/${dt.getUTCFullYear()}`;
    const weekly = (days, start) => `<root><pattern><period>weekly</period><option>every</option><weeks every='1'>${days.map((n) => `<days>${n}</days>`).join("")}</weeks></pattern><range><start>${mdy(start)}</start><option>noEnd</option><end></end></range><datas/></root>`;
    // The pattern's days between two dates, as the plugin works them out.
    const expected = (days, from, to) => { const out = []; for (let t = from.getTime(); t <= to.getTime(); t += 86400000) { const x = new Date(t); if (days.includes(x.getUTCDay())) out.push(ymd(x)); } return out; };
    const datesOf = async (setup, filter = "") => (await list("ofs_agreementbookingdate", `_ofs_bookingsetup_value eq ${setup}${filter}`, "ofs_agreementbookingdateid,ofs_bookingdate,ofs_earliestdate,ofs_latestdate,ofs_status,_ofs_workorder_value,_ofs_resource_value"))
      .sort((a, x) => a.ofs_bookingdate.localeCompare(x.ofs_bookingdate));
    const generate = async (dateId) => (await post(`${await entitySet("ofs_agreementbookingdate")}(${dateId})/Microsoft.Dynamics.CRM.ofs_GenerateAgreementWorkOrder`, {})).WorkOrderId;
    const processRun = async () => post("ofs_ProcessAgreements", {});

    await update("ofs_incidenttype", d.incidentType, { ofs_copyincidentitemstoagreement: true });
    const start = day(-10), end = day(60);
    const agreement = await create("ofs_agreement", { ofs_startdate: ymd(start), ofs_enddate: ymd(end),
      ...(await b("ofs_agreement", "ofs_serviceaccount", d.account)), ...(await b("ofs_agreement", "ofs_billingaccount", d.account)) });
    const a0 = await read("ofs_agreement", agreement, "ofs_name,ofs_systemstatus");
    check("a new agreement is an Estimate with an AGR number (BL16.1)", [a0.ofs_systemstatus, /^AGR-\d{6}$/.test(a0.ofs_name)], [AGR.Estimate, true]);

    const dow1 = day(2).getUTCDay(), dow2 = day(4).getUTCDay();
    const setup = await create("ofs_agreementbookingsetup", { ofs_name: "OFS TEST Weekly check", ofs_workordersummary: "Weekly pump check.",
      ofs_recurrencesettings: weekly([dow1], start), ofs_autogeneratewo: true, ofs_generatewodaysinadvance: 7, ofs_prebookingflexibility: 2, ofs_postbookingflexibility: 3,
      ofs_autogeneratebooking: true, ofs_preferredstarttime: "2000-01-01T09:00:00Z", ofs_estimatedduration: 90,
      ...(await b("ofs_agreementbookingsetup", "ofs_agreement", agreement)), ...(await b("ofs_agreementbookingsetup", "ofs_workordertype", d.woType)),
      ...(await b("ofs_agreementbookingsetup", "ofs_priority", d.priority)), ...(await b("ofs_agreementbookingsetup", "ofs_preferredresource", d.resource)) });
    check("an Estimate agreement has no booking dates", (await datesOf(setup)).length, 0);

    // BL16.4: incidents added to the setup; the first type copies its lines onto the agreement.
    const inc1 = await create("ofs_agreementbookingincident", { ...(await b("ofs_agreementbookingincident", "ofs_agreementbookingsetup", setup)), ...(await b("ofs_agreementbookingincident", "ofs_incidenttype", d.incidentType)) });
    const inc2 = await create("ofs_agreementbookingincident", { ...(await b("ofs_agreementbookingincident", "ofs_agreementbookingsetup", setup)), ...(await b("ofs_agreementbookingincident", "ofs_incidenttype", d.incidentType2)) });
    const i1 = await read("ofs_agreementbookingincident", inc1, "ofs_name,ofs_description,_ofs_agreement_value,ofs_incidentitemscopied");
    check("an incident takes the setup's agreement and its type's name and description (BL16.4)", [i1[lk("ofs_agreement")], i1.ofs_name, i1.ofs_description], [agreement, "OFS TEST Pump failure", "Pump does not start."]);
    const copied = async (table) => list(table, `_ofs_agreementbookingincident_value eq ${inc1} and ofs_iscopied eq true`, `${table}id`);
    const [cp, cs, ct] = [await copied("ofs_agreementbookingproduct"), await copied("ofs_agreementbookingservice"), await copied("ofs_agreementbookingservicetask")];
    check("Copy Incident Items to Agreement = Yes copies the type's product, service and task onto the agreement (BL16.4)", [cp.length, cs.length, ct.length, i1.ofs_incidentitemscopied], [1, 1, 1, true]);
    const p1 = await read("ofs_agreementbookingproduct", cp[0].ofs_agreementbookingproductid, "ofs_quantity,ofs_unitamount,_ofs_agreement_value,_ofs_agreementbookingsetup_value");
    check("the copied product keeps its quantity, List Price and the agreement", [Number(p1.ofs_quantity), Number(p1.ofs_unitamount), p1[lk("ofs_agreement")], p1[lk("ofs_agreementbookingsetup")]], [2, 100, agreement, setup]);
    const i2 = await read("ofs_agreementbookingincident", inc2, "ofs_incidentitemscopied");
    check("a type with Copy Incident Items to Agreement = No copies nothing", [i2.ofs_incidentitemscopied, (await list("ofs_agreementbookingproduct", `_ofs_agreementbookingincident_value eq ${inc2}`, "ofs_name")).length], [false, 0]);

    // BL16.5: activation creates the booking dates from today.
    await update("ofs_agreement", agreement, { ofs_systemstatus: AGR.Active });
    let dates = await datesOf(setup);
    check("activating creates a booking date for each day of the recurrence from today (BL16.5)", dates.map((x) => x.ofs_bookingdate), expected([dow1], day(0), end));
    check("each date has Earliest and Latest from the flexibility, and is Active", [dates[0].ofs_earliestdate, dates[0].ofs_latestdate, dates[0].ofs_status], [ymd(new Date(Date.parse(dates[0].ofs_bookingdate) - 2 * 86400000)), ymd(new Date(Date.parse(dates[0].ofs_bookingdate) + 3 * 86400000)), DATE.Active]);

    // BL16.6: a changed recurrence rebuilds the dates.
    await update("ofs_agreementbookingsetup", setup, { ofs_recurrencesettings: weekly([dow1, dow2], start) });
    dates = await datesOf(setup);
    check("a changed recurrence rebuilds the dates not yet generated (BL16.6)", dates.map((x) => x.ofs_bookingdate), expected([dow1, dow2], day(0), end));

    // BL16.11: Generate Work Order by hand.
    const first = dates.find((x) => x.ofs_bookingdate === ymd(day(2)));
    const wo = await generate(first.ofs_agreementbookingdateid);
    created.push(["ofs_workorder", wo]);
    const w = await read("ofs_workorder", wo, "_ofs_workordertype_value,_ofs_priority_value,ofs_workordersummary,_ofs_serviceaccount_value,_ofs_billingaccount_value,_ofs_agreement_value,_ofs_primaryincidenttype_value,ofs_systemstatus");
    check("the work order gets the setup's type, priority and summary and the agreement's accounts (BL16.9)",
      [w[lk("ofs_workordertype")], w[lk("ofs_priority")], w.ofs_workordersummary, w[lk("ofs_serviceaccount")], w[lk("ofs_billingaccount")], w[lk("ofs_agreement")]],
      [d.woType, d.priority, "Weekly pump check.", d.account, d.account, agreement]);
    const incidents = (await list("ofs_workorderincident", `_ofs_workorder_value eq ${wo}`, "ofs_workorderincidentid,ofs_isprimary,_ofs_incidenttype_value,_ofs_agreementbookingincident_value,createdon")).sort((a, x) => a.createdon.localeCompare(x.createdon));
    check("one incident per agreement incident; the first is primary and is the work order's Primary Incident Type",
      [incidents.length, incidents[0]?.ofs_isprimary, incidents[0]?.[lk("ofs_agreementbookingincident")], w[lk("ofs_primaryincidenttype")]], [2, true, inc1, d.incidentType]);
    const req = await primaryRequirement(wo);
    const reqDates = await read("ofs_resourcerequirement", req.ofs_resourcerequirementid, "ofs_fromdate,ofs_todate");
    check("the requirement's From and To Date are the booking date's Earliest and Latest (BL16.9)", [reqDates.ofs_fromdate, reqDates.ofs_todate], [first.ofs_earliestdate, first.ofs_latestdate]);
    const bookings = await list("ofs_bookableresourcebooking", `_ofs_workorder_value eq ${wo}`, "ofs_starttime,ofs_endtime,_ofs_resource_value,_ofs_bookingstatus_value");
    const expectedStart = new Date(Date.parse(`${ymd(day(2))}T09:00:00Z`) - 60 * 60000).toISOString().replace(".000Z", "Z"); // 09:00 in Copenhagen (code 105), winter time
    check("the automatic booking is for the preferred resource at 09:00 in its time zone, for the Estimated Duration (BL16.10)",
      [bookings.length, bookings[0]?.[lk("ofs_resource")], bookings[0]?.ofs_starttime, minutesBetween(bookings[0]?.ofs_starttime, bookings[0]?.ofs_endtime), bookings[0]?.[lk("ofs_bookingstatus")]],
      [1, d.resource, expectedStart, 90, STATUS.Scheduled]);
    check("the work order is Scheduled by its booking (BL06)", await woStatus(wo), SYS.Scheduled);
    const firstAfter = await read("ofs_agreementbookingdate", first.ofs_agreementbookingdateid, "ofs_status,_ofs_workorder_value,_ofs_resource_value");
    check("the booking date is Processed, with its work order and resource", [firstAfter.ofs_status, firstAfter[lk("ofs_workorder")], firstAfter[lk("ofs_resource")]], [DATE.Processed, wo, d.resource]);
    check("Generate Work Order again returns the same work order: never two per date (BL16.12)", [await generate(first.ofs_agreementbookingdateid), (await list("ofs_workorder", `_ofs_agreement_value eq ${agreement}`, "ofs_name")).length], [wo, 1]);
    // The agreement already holds the first incident's lines, so its template isn't copied again; characteristics still are (BL03.5).
    await waitFor("characteristic copy", async () => (await list("ofs_requirementcharacteristic", `_ofs_resourcerequirement_value eq ${req.ofs_resourcerequirementid}`, "ofs_name")).length > 0, 60000);
    await new Promise((r) => setTimeout(r, 5000));
    const lines = async (table) => (await list(table, `_ofs_workorder_value eq ${wo}`, `${table}id`)).length;
    check("lines come from the agreement, once, linked back: 1 product, 1 service, 1 task (BL16.9, BL03.5)",
      [await lines("ofs_workorderproduct"), await lines("ofs_workorderservice"), await lines("ofs_workorderservicetask")], [1, 1, 1]);
    const wop = (await list("ofs_workorderproduct", `_ofs_workorder_value eq ${wo}`, "ofs_linestatus,ofs_estimatequantity,ofs_quantity,_ofs_agreementbookingproduct_value,_ofs_workorderincident_value"))[0];
    check("the work order product is Estimated with the agreement's quantity, linked to its incident and agreement line",
      [wop.ofs_linestatus, Number(wop.ofs_estimatequantity), Number(wop.ofs_quantity), wop[lk("ofs_agreementbookingproduct")], wop[lk("ofs_workorderincident")]],
      [LINE.Estimated, 2, 2, cp[0].ofs_agreementbookingproductid, incidents[0].ofs_workorderincidentid]);

    // BL16.8: the hourly run hands due dates over; a background job generates each one.
    const run1 = await processRun();
    const dueDays = expected([dow1, dow2], day(0), day(7)).filter((x) => x !== ymd(day(2)));
    // Where the clock flow is on (D41), its own hourly run can hand the dates over first.
    const byClock = run1.DatesHandedOver < dueDays.length
      ? (await datesOf(setup, " and ofs_processstartedon ne null")).filter((x) => dueDays.includes(x.ofs_bookingdate)).length - run1.DatesHandedOver : 0;
    if (byClock > 0) console.log(`    (the clock flow's own run handed over ${byClock} of them first)`);
    check("the hourly run hands over the dates due within 7 days (BL16.8)", run1.DatesHandedOver + byClock, dueDays.length);
    const run2 = await processRun();
    check("a date handed over less than an hour ago isn't handed over again", run2.DatesHandedOver, 0);
    const generated = await waitFor("background generation", async () => {
      const due = (await datesOf(setup)).filter((x) => dueDays.includes(x.ofs_bookingdate));
      return due.every((x) => x.ofs_status === DATE.Processed && x[lk("ofs_workorder")]) ? due : null;
    }, 180000);
    for (const g of generated ?? []) created.push(["ofs_workorder", g[lk("ofs_workorder")]]);
    check("each handed-over date gets its work order in its own background job (BL16.9)", (generated ?? []).length, dueDays.length);

    // BL16.6: a shorter agreement removes the dates after its new End Date.
    const newEnd = day(20);
    await update("ofs_agreement", agreement, { ofs_enddate: ymd(newEnd) });
    dates = await datesOf(setup);
    check("a changed End Date rebuilds the dates; processed ones stay (BL16.6)", dates.map((x) => x.ofs_bookingdate), expected([dow1, dow2], day(0), newEnd));

    // BL16.8 step 1: an agreement past its End Date expires.
    const old = await create("ofs_agreement", { ofs_startdate: ymd(day(-30)), ofs_enddate: ymd(day(-1)), ...(await b("ofs_agreement", "ofs_serviceaccount", d.account)) });
    await update("ofs_agreement", old, { ofs_systemstatus: AGR.Active });
    const run3 = await processRun();
    check("the hourly run expires an agreement past its End Date (BL16.8)", [(await read("ofs_agreement", old, "ofs_systemstatus")).ofs_systemstatus, run3.AgreementsExpired >= 1], [AGR.Expired, true]);

    // BL16.13: canceling cancels the remaining dates and leaves generated work orders alone.
    await update("ofs_agreement", agreement, { ofs_systemstatus: AGR.Canceled });
    dates = await datesOf(setup);
    const processedCount = 1 + dueDays.length;
    check("canceling cancels the dates not yet generated, sets Date Canceled and keeps the work orders (BL16.13)",
      [dates.filter((x) => x.ofs_status === DATE.Canceled).length, dates.filter((x) => x.ofs_status === DATE.Processed).length, (await read("ofs_agreement", agreement, "ofs_datecanceled")).ofs_datecanceled, await woStatus(wo)],
      [dates.length - processedCount, processedCount, ymd(day(0)), SYS.Scheduled]);
    const canceledDate = dates.find((x) => x.ofs_status === DATE.Canceled);
    if (canceledDate) await expectError("a canceled date can't be generated by hand (BL16.11)", () => generate(canceledDate.ofs_agreementbookingdateid), "canceled");

    // BL16.14 and BL16.5: back to Estimate removes the ungenerated dates; activating again starts afresh.
    await update("ofs_agreement", agreement, { ofs_systemstatus: AGR.Estimate });
    check("back to Estimate removes the dates without a work order (BL16.14)", (await datesOf(setup)).map((x) => x.ofs_status), Array(processedCount).fill(DATE.Processed));
    await update("ofs_agreement", agreement, { ofs_systemstatus: AGR.Active });
    dates = await datesOf(setup);
    check("activating again recreates the other dates as Active, beside the processed ones (BL16.5)",
      [dates.map((x) => x.ofs_bookingdate), dates.filter((x) => x.ofs_status === DATE.Active).length], [expected([dow1, dow2], day(0), newEnd), expected([dow1, dow2], day(0), newEnd).length - processedCount]);
  },

  async agreementRecurrence(d) {
    console.log("Agreement recurrence patterns (BL16.17)");
    const day = (offset) => { const t = new Date(); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + offset)); };
    const ymd = (dt) => dt.toISOString().slice(0, 10);
    const mdy = (dt) => `${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${String(dt.getUTCDate()).padStart(2, "0")}/${dt.getUTCFullYear()}`;
    const today = day(0);
    const start = today, end = day(400);
    const horizon = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 12, today.getUTCDate()));
    const to = horizon < end ? horizon : end;
    const within = (list) => list.filter((x) => x >= ymd(today) && x <= ymd(to)).sort();
    const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const nth = (y, m, week, wd) => {
      if (week >= 5) { const last = new Date(Date.UTC(y, m, daysIn(y, m))); return new Date(Date.UTC(y, m, last.getUTCDate() - ((last.getUTCDay() - wd + 7) % 7))); }
      const first = new Date(Date.UTC(y, m, 1)); return new Date(Date.UTC(y, m, 1 + ((wd - first.getUTCDay() + 7) % 7) + 7 * (week - 1)));
    };
    const range = (option = "noEnd", endValue = "") => `<range><start>${mdy(start)}</start><option>${option}</option><end>${endValue}</end></range>`;
    const cases = [];
    // Day 31 of every month: the month's last day when it is shorter.
    cases.push(["monthly on day 31", `<root><pattern><period>monthly</period><option>day</option><months every='1' day='31'/></pattern>${range()}<datas/></root>`,
      within(Array.from({ length: 14 }, (_, k) => { const y = today.getUTCFullYear(), m = today.getUTCMonth() + k; const yy = y + Math.floor(m / 12), mm = m % 12; return ymd(new Date(Date.UTC(yy, mm, daysIn(yy, mm)))); }))]);
    // The first Monday of every second month.
    cases.push(["the first Monday of every second month", `<root><pattern><period>monthly</period><option>weekday</option><months every='2' week='1' day='1'/></pattern>${range()}<datas/></root>`,
      within(Array.from({ length: 8 }, (_, k) => { const m = today.getUTCMonth() + 2 * k; return ymd(nth(today.getUTCFullYear() + Math.floor(m / 12), m % 12, 1, 1)); }))]);
    // The last Friday of every month, ending after 3 visits.
    cases.push(["the last Friday of each month, 3 visits", `<root><pattern><period>monthly</period><option>weekday</option><months every='1' week='5' day='5'/></pattern>${range("endAfter", "3")}<datas/></root>`,
      within(Array.from({ length: 4 }, (_, k) => { const m = today.getUTCMonth() + k; return ymd(nth(today.getUTCFullYear() + Math.floor(m / 12), m % 12, 5, 5)); }).filter((x) => x >= ymd(start)).slice(0, 3))]);
    // 29 February every year: the 28th in other years.
    cases.push(["29 February every year", `<root><pattern><period>yearly</period><option>day</option><years every='1' month='2' day='29'/></pattern>${range()}<datas/></root>`,
      within([0, 1, 2].map((k) => { const y = today.getUTCFullYear() + k; return ymd(new Date(Date.UTC(y, 1, Math.min(29, daysIn(y, 1))))); }))]);
    // Every 3 days, 5 visits.
    cases.push(["every 3 days, 5 visits", `<root><pattern><period>daily</period><option>every</option><days every='3'/></pattern>${range("endAfter", "5")}<datas/></root>`,
      within([0, 3, 6, 9, 12].map((k) => ymd(day(k))))]);
    // Weekdays until a date, plus an extra date.
    const extra = day(30);
    cases.push(["weekdays until day 10, plus an extra date", `<root><pattern><period>daily</period><option>weekdays</option></pattern>${range("endBy", mdy(day(10)))}<datas><data>${mdy(extra)}</data></datas></root>`,
      within([...Array.from({ length: 11 }, (_, k) => day(k)).filter((x) => x.getUTCDay() % 6 !== 0).map(ymd), ymd(extra)])]);
    // Every second week on Tuesday and Thursday.
    cases.push(["every second week on Tuesday and Thursday", `<root><pattern><period>weekly</period><option>every</option><weeks every='2'><days>2</days><days>4</days></weeks></pattern>${range()}<datas/></root>`,
      (() => { const out = []; const weekStart = day(-today.getUTCDay()); for (let w = 0; w < 60; w += 2) for (const wd of [2, 4]) { const x = new Date(weekStart.getTime() + (w * 7 + wd) * 86400000); if (x >= start) out.push(ymd(x)); } return within(out); })()]);

    const agreement = await create("ofs_agreement", { ofs_startdate: ymd(start), ofs_enddate: ymd(end), ...(await b("ofs_agreement", "ofs_serviceaccount", d.account)) });
    const setups = [];
    for (const [name, xml] of cases) {
      setups.push(await create("ofs_agreementbookingsetup", { ofs_name: `OFS TEST ${name}`, ofs_recurrencesettings: xml, ofs_autogeneratewo: false,
        ...(await b("ofs_agreementbookingsetup", "ofs_agreement", agreement)), ...(await b("ofs_agreementbookingsetup", "ofs_workordertype", d.woType)) }));
    }
    await update("ofs_agreement", agreement, { ofs_systemstatus: P + 1 });
    for (let i = 0; i < cases.length; i++) {
      const got = (await list("ofs_agreementbookingdate", `_ofs_bookingsetup_value eq ${setups[i]}`, "ofs_bookingdate")).map((x) => x.ofs_bookingdate).sort();
      check(`${cases[i][0]}`, got, cases[i][2]);
    }
    const broken = await create("ofs_agreementbookingsetup", { ofs_name: "OFS TEST broken recurrence", ofs_recurrencesettings: "<root><pattern>", ofs_autogeneratewo: false,
      ...(await b("ofs_agreementbookingsetup", "ofs_agreement", agreement)), ...(await b("ofs_agreementbookingsetup", "ofs_workordertype", d.woType)) });
    check("a recurrence that can't be read gives no dates and stops nothing", (await list("ofs_agreementbookingdate", `_ofs_bookingsetup_value eq ${broken}`, "ofs_bookingdate")).length, 0);
  },

  async agreementEdgeCases(d) {
    console.log("Agreements: changes to a running agreement and edge cases (BL16)");
    const AGR = { Estimate: P, Active: P + 1, Expired: P + 2, Canceled: P + 3 };
    const DATE = { Active: P, Processed: P + 1, Canceled: P + 2 };
    const day = (offset) => { const t = new Date(); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + offset)); };
    const ymd = (dt) => dt.toISOString().slice(0, 10);
    const mdy = (dt) => `${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${String(dt.getUTCDate()).padStart(2, "0")}/${dt.getUTCFullYear()}`;
    const weekly = (days, start) => `<root><pattern><period>weekly</period><option>every</option><weeks every='1'>${days.map((n) => `<days>${n}</days>`).join("")}</weeks></pattern><range><start>${mdy(start)}</start><option>noEnd</option><end></end></range><datas/></root>`;
    const daily = (start) => `<root><pattern><period>daily</period><option>every</option><days every='1'/></pattern><range><start>${mdy(start)}</start><option>noEnd</option><end></end></range><datas/></root>`;
    const datesOf = async (setup) => (await list("ofs_agreementbookingdate", `_ofs_bookingsetup_value eq ${setup}`, "ofs_agreementbookingdateid,ofs_bookingdate,ofs_status,_ofs_workorder_value,ofs_processstartedon"))
      .sort((a, x) => a.ofs_bookingdate.localeCompare(x.ofs_bookingdate));
    const generate = async (id) => (await post(`${await entitySet("ofs_agreementbookingdate")}(${id})/Microsoft.Dynamics.CRM.ofs_GenerateAgreementWorkOrder`, {})).WorkOrderId;
    const processRun = async () => post("ofs_ProcessAgreements", {});
    const newAgreement = async (start, end, extra = {}) => create("ofs_agreement", { ofs_startdate: ymd(start), ofs_enddate: ymd(end), ...(await b("ofs_agreement", "ofs_serviceaccount", d.account)), ...extra });
    const newSetup = async (agreement, xml, extra = {}) => create("ofs_agreementbookingsetup", { ofs_name: "OFS TEST setup", ofs_recurrencesettings: xml, ofs_autogeneratewo: true, ofs_generatewodaysinadvance: 7,
      ...(await b("ofs_agreementbookingsetup", "ofs_agreement", agreement)), ...(await b("ofs_agreementbookingsetup", "ofs_workordertype", d.woType)), ...extra });
    const activate = (id) => update("ofs_agreement", id, { ofs_systemstatus: AGR.Active });
    const dowSoon = day(3).getUTCDay();

    // 1. Changing a setup's work order type and priority applies to new work orders only and leaves the dates alone.
    const a1 = await newAgreement(day(0), day(40));
    const s1 = await newSetup(a1, weekly([dowSoon], day(0)), { ...(await b("ofs_agreementbookingsetup", "ofs_priority", d.priority2)) });
    await activate(a1);
    const before = (await datesOf(s1)).map((x) => x.ofs_agreementbookingdateid);
    const type2 = await create("ofs_workordertype", { ofs_name: "OFS TEST Service", ofs_requireserviceaccount: false });
    await update("ofs_agreementbookingsetup", s1, { ...(await b("ofs_agreementbookingsetup", "ofs_workordertype", type2)), ...(await b("ofs_agreementbookingsetup", "ofs_priority", d.priority)) });
    check("changing type and priority doesn't rebuild the dates (BL16.6)", (await datesOf(s1)).map((x) => x.ofs_agreementbookingdateid), before);
    const wo1 = await generate(before[0]); created.push(["ofs_workorder", wo1]);
    const w1 = await read("ofs_workorder", wo1, "_ofs_workordertype_value,_ofs_priority_value");
    check("the next work order gets the new type and priority", [w1[lk("ofs_workordertype")], w1[lk("ofs_priority")]], [type2, d.priority]);

    // 2. Deactivating a setup removes its dates not yet generated; activating it again brings them back.
    await update("ofs_agreementbookingsetup", s1, { statecode: 1, statuscode: 2 });
    let ds = await datesOf(s1);
    check("deactivating a setup keeps only its processed dates (BL16.6)", ds.map((x) => x.ofs_status), [DATE.Processed]);
    await update("ofs_agreementbookingsetup", s1, { statecode: 0, statuscode: 1 });
    ds = await datesOf(s1);
    check("activating it again recreates the other dates", [ds.length, ds.filter((x) => x.ofs_status === DATE.Active).length], [before.length, before.length - 1]);

    // 3. A setup without a recurrence has no dates until it gets one; a second setup runs on its own.
    const s2 = await newSetup(a1, "", {});
    check("a setup without a recurrence gets no dates", (await datesOf(s2)).length, 0);
    await update("ofs_agreementbookingsetup", s2, { ofs_recurrencesettings: daily(day(0)) });
    check("adding a recurrence later creates its dates; the first setup's dates are untouched", [(await datesOf(s2)).length, (await datesOf(s1)).length], [41, before.length]);

    // 4. Auto Generate Work Order = No: the hourly run skips the setup; by hand still works.
    await update("ofs_agreementbookingsetup", s2, { ofs_autogeneratewo: false });
    const s2first = (await datesOf(s2))[0];
    await processRun();
    check("with Auto Generate Work Order = No the hourly run doesn't hand dates over (BL16.8)", (await read("ofs_agreementbookingdate", s2first.ofs_agreementbookingdateid, "ofs_processstartedon")).ofs_processstartedon ?? null, null);
    const wo2 = await generate(s2first.ofs_agreementbookingdateid); created.push(["ofs_workorder", wo2]);
    check("but Generate Work Order by hand still works (BL16.11)", !!wo2, true);

    // 5. Postpone Generation Until on the setup holds the dates back.
    await update("ofs_agreementbookingsetup", s2, { ofs_autogeneratewo: true, ofs_postponegenerationuntil: ymd(day(5)) });
    const s2second = (await datesOf(s2))[1];
    await processRun();
    check("Postpone Generation Until on the setup holds back due dates (BL16.8)", (await read("ofs_agreementbookingdate", s2second.ofs_agreementbookingdateid, "ofs_processstartedon")).ofs_processstartedon ?? null, null);
    await update("ofs_agreementbookingsetup", s2, { ofs_autogeneratewo: false, ofs_postponegenerationuntil: null });

    // 6. A date canceled by hand is never generated; a date moved by hand stays where it was moved.
    const s1dates = (await datesOf(s1)).filter((x) => x.ofs_status === DATE.Active);
    await update("ofs_agreementbookingdate", s1dates[0].ofs_agreementbookingdateid, { ofs_status: DATE.Canceled });
    await expectError("Generate Work Order on a canceled date is refused (BL16.11)", () => generate(s1dates[0].ofs_agreementbookingdateid), "canceled");
    const moved = s1dates[1];
    const movedTo = ymd(new Date(Date.parse(moved.ofs_bookingdate) + 86400000));
    await update("ofs_agreementbookingdate", moved.ofs_agreementbookingdateid, { ofs_bookingdate: movedTo });
    await processRun();
    const after6 = await datesOf(s1);
    check("the hourly run doesn't recreate the day a date was moved from (BL16.16)", [after6.some((x) => x.ofs_bookingdate === moved.ofs_bookingdate), after6.some((x) => x.ofs_bookingdate === movedTo)], [false, true]);

    // 7. Deleting a generated work order leaves its date Processed, so it isn't generated again.
    await del(`${await entitySet("ofs_workorder")}(${wo2})`).catch(async () => {
      for (const t of ["ofs_workorderincident", "ofs_resourcerequirement"]) for (const r of await list(t, `_ofs_workorder_value eq ${wo2}`, `${t}id`)) await del(`${await entitySet(t)}(${r[`${t}id`]})`);
      await del(`${await entitySet("ofs_workorder")}(${wo2})`);
    });
    const afterDelete = await read("ofs_agreementbookingdate", s2first.ofs_agreementbookingdateid, "ofs_status,_ofs_workorder_value");
    check("a deleted work order's date stays Processed, without the link", [afterDelete.ofs_status, afterDelete[lk("ofs_workorder")] ?? null], [DATE.Processed, null]);

    // 8. Deleting a setup deletes its dates; the work orders it generated stay, with their agreement.
    await del(`${await entitySet("ofs_agreementbookingsetup")}(${s2})`);
    check("deleting a setup deletes its dates; its work orders stay", [(await list("ofs_agreementbookingdate", `_ofs_bookingsetup_value eq ${s2}`, "ofs_name")).length, (await read("ofs_workorder", wo1, "_ofs_agreement_value"))[lk("ofs_agreement")]], [0, a1]);

    // 9. A later Start Date on a running agreement moves the first date.
    await update("ofs_agreement", a1, { ofs_startdate: ymd(day(14)) });
    const after9 = (await datesOf(s1)).filter((x) => x.ofs_status !== DATE.Processed);
    check("a later Start Date rebuilds the dates from the new start (BL16.6)", after9.every((x) => x.ofs_bookingdate >= ymd(day(14))) && after9.length > 0, true);

    // 10. Automatic booking without a Preferred Start Time makes no booking; with an inactive resource it still books.
    const a2 = await newAgreement(day(0), day(20));
    const s3 = await newSetup(a2, weekly([dowSoon], day(0)), { ofs_autogeneratebooking: true, ...(await b("ofs_agreementbookingsetup", "ofs_preferredresource", d.resource2)) });
    await activate(a2);
    const s3dates = await datesOf(s3);
    const wo3 = await generate(s3dates[0].ofs_agreementbookingdateid); created.push(["ofs_workorder", wo3]);
    check("no Preferred Start Time: the work order waits unbooked (BL16.10)", (await list("ofs_bookableresourcebooking", `_ofs_workorder_value eq ${wo3}`, "ofs_name")).length, 0);
    const req3 = await read("ofs_resourcerequirement", (await primaryRequirement(wo3)).ofs_resourcerequirementid, "_ofs_assignedto_value,ofs_assignedon");
    check("…but the preferred resource is assigned the job and picks the time (BL21.2, D52)", [req3[lk("ofs_assignedto")], !!req3.ofs_assignedon], [d.resource2, true]);
    await update("ofs_agreementbookingsetup", s3, { ofs_preferredstarttime: "2000-01-01T07:30:00Z" });
    await update("ofs_bookableresource", d.resource2, { statecode: 1, statuscode: 2 });
    const s3dates2 = (await datesOf(s3)).filter((x) => x.ofs_status === DATE.Active);
    const wo4 = await generate(s3dates2[0].ofs_agreementbookingdateid); created.push(["ofs_workorder", wo4]);
    const bk4 = await list("ofs_bookableresourcebooking", `_ofs_workorder_value eq ${wo4}`, "ofs_bookableresourcebookingid,ofs_starttime,ofs_endtime,_ofs_resource_value");
    await update("ofs_bookableresource", d.resource2, { statecode: 0, statuscode: 1 });
    const req4 = await primaryRequirement(wo4);
    check("an inactive preferred resource is still booked, for the requirement's duration when there's no Estimated Duration (BL16.10)",
      [bk4.length, bk4[0]?.[lk("ofs_resource")], minutesBetween(bk4[0]?.ofs_starttime, bk4[0]?.ofs_endtime)], [1, d.resource2, req4.ofs_duration || 60]);
    check("an agreement's own booking is marked Planned By Agreement (BL21.8)", (await read("ofs_bookableresourcebooking", bk4[0]?.ofs_bookableresourcebookingid, "ofs_plannedby")).ofs_plannedby, P + 2);

    // 11. Daylight saving time: a summer visit is booked at the same clock time.
    // 15 June next year: inside the 12-month horizon, in summer time.
    const summer = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 5, 15));
    const a3 = await newAgreement(summer, new Date(summer.getTime() + 10 * 86400000));
    const s4 = await newSetup(a3, daily(summer), { ofs_autogeneratebooking: true, ofs_preferredstarttime: "2000-01-01T08:00:00Z", ofs_estimatedduration: 60, ...(await b("ofs_agreementbookingsetup", "ofs_preferredresource", d.resource)) });
    await activate(a3);
    const s4dates = await datesOf(s4);
    if (s4dates.length) {
      const wo5 = await generate(s4dates[0].ofs_agreementbookingdateid); created.push(["ofs_workorder", wo5]);
      const bk5 = (await list("ofs_bookableresourcebooking", `_ofs_workorder_value eq ${wo5}`, "ofs_starttime"))[0];
      check("a summer visit at 08:00 is booked at 08:00 summer time, 06:00 UTC (BL16.10)", bk5?.ofs_starttime?.slice(11, 16), "06:00");
    } else {
      check("a visit beyond the 12-month horizon gets no date yet (BL16.5)", s4dates.length, 0);
    }

    // 12. A daily setup over the full 12 months: the save makes the first 100 dates quickly, and the
    // hourly run adds the rest of the year, so a save never nears the platform's 2-minute limit.
    const a4 = await newAgreement(day(0), day(400));
    await newSetup(a4, daily(day(0)), { ofs_autogeneratewo: false });
    const t0 = Date.now();
    await activate(a4);
    const seconds = (Date.now() - t0) / 1000;
    const countOf = async () => (await list("ofs_agreementbookingdate", `_ofs_agreement_value eq ${a4}`, "ofs_name")).length;
    const atSave = await countOf();
    console.log(`    (activation with ${atSave} daily dates took ${seconds.toFixed(1)} s)`);
    check("a daily setup gets its first 100 dates at activation, in seconds (BL16.5)", [atSave, seconds < 15], [100, true]);
    await processRun();
    const horizon = new Date(Date.UTC(day(0).getUTCFullYear(), day(0).getUTCMonth() + 12, day(0).getUTCDate()));
    check("the hourly run adds the rest of the 12 months (BL16.8)", await countOf(), Math.round((horizon - day(0)) / 86400000) + 1);

    // 13. An agreement without setups activates without dates; a Canceled agreement can be activated again.
    const a5 = await newAgreement(day(0), day(10));
    await activate(a5);
    check("an agreement without booking setups activates without dates", (await read("ofs_agreement", a5, "ofs_systemstatus")).ofs_systemstatus, AGR.Active);
    await update("ofs_agreement", a2, { ofs_systemstatus: AGR.Canceled });
    await activate(a2);
    const reactivated = await datesOf(s3);
    check("a Canceled agreement activated again gets Active dates back (BL16.5)", reactivated.filter((x) => x.ofs_status === DATE.Active).length > 0 && reactivated.every((x) => x.ofs_status !== DATE.Canceled), true);
  },

  async inspections(d) {
    console.log("Inspections: publishing, versions, tasks and analysis rows (BL17)");
    const ST = { Draft: P, Published: P + 1 }, RS = { InProgress: P, Submitted: P + 1 }, QT = { Number: P + 2, MultipleChoice: P + 7 };
    const page1 = [
      { type: "radiogroup", name: "doors", title: "Do the doors close?", isRequired: true, choices: ["Yes", "No"] },
      { type: "text", inputType: "number", name: "force", title: "Closing force (N)" },
      { type: "dropdown", name: "condition", title: "Condition", choices: [{ value: "1", text: "1 – New" }, { value: "2", text: "2 – Good" }, { value: "3", text: "3 – Worn" }] },
      { type: "checkbox", name: "parts", title: "Parts replaced", choices: ["Oil", "Filter", "Belt"] },
      { type: "text", inputType: "date", name: "next", title: "Next service" },
      { type: "file", name: "photo", title: "Photo" },
    ];
    const page2 = [{ type: "matrixdynamic", name: "machines", title: "Machines", cellType: "text", displayMode: "list", columns: [
      { name: "kind", title: "Machine", cellType: "dropdown", choices: ["Fryer", "Mixer"] },
      { name: "ok", title: "Earth OK", cellType: "checkbox", choices: ["OK"] },
      { name: "ma", title: "Leakage (mA)", inputType: "number" }] }];
    const v1json = JSON.stringify({ title: "OFS TEST Lift check", myShowQuestionNumbers: true, pages: [{ name: "p1", elements: page1 }, { name: "p2", elements: page2 }] });
    const tpl = await create("ofs_inspection", { ofs_name: "OFS TEST Lift check", ofs_surveydefinition: v1json });
    const t0 = await read("ofs_inspection", tpl, "ofs_state,ofs_version");
    check("a new template is Draft without a version (BL17.1)", [t0.ofs_state, t0.ofs_version], [ST.Draft, null]);

    // BL17.2: the checks.
    const withPage = (elements) => JSON.stringify({ pages: [{ name: "p", elements }] });
    await update("ofs_inspection", tpl, { ofs_surveydefinition: withPage([{ type: "boolean", name: "b" }]) });
    await expectError("publishing refuses an unsupported question type (BL17.2)", () => update("ofs_inspection", tpl, { ofs_state: ST.Published }), "isn't supported");
    await update("ofs_inspection", tpl, { ofs_surveydefinition: withPage([{ type: "text", name: "a" }, { type: "comment", name: "a" }]) });
    await expectError("publishing refuses two questions with one name (BL17.2)", () => update("ofs_inspection", tpl, { ofs_state: ST.Published }), "used by two questions");
    await update("ofs_inspection", tpl, { ofs_surveydefinition: withPage([{ type: "dropdown", name: "c" }]) });
    await expectError("publishing refuses a choice question without choices (BL17.2)", () => update("ofs_inspection", tpl, { ofs_state: ST.Published }), "has no choices");
    await update("ofs_inspection", tpl, { ofs_surveydefinition: "{ not json" });
    await expectError("publishing refuses text that isn't JSON (BL17.2)", () => update("ofs_inspection", tpl, { ofs_state: ST.Published }), "isn't valid JSON");

    // BL17.2: publishing version 1.
    await update("ofs_inspection", tpl, { ofs_surveydefinition: v1json });
    await update("ofs_inspection", tpl, { ofs_state: ST.Published });
    const t1 = await read("ofs_inspection", tpl, "ofs_state,ofs_version,ofs_publishedon");
    check("publishing sets Version 1 and Published On (BL17.2)", [t1.ofs_state, t1.ofs_version, !!t1.ofs_publishedon], [ST.Published, "1", true]);
    const versions = async () => (await list("ofs_inspectiondefinition", `_ofs_parentinspectionid_value eq ${tpl}`, "ofs_inspectiondefinitionid,ofs_name,ofs_version,ofs_isdefault,ofs_jsoncontent")).sort((a, x) => a.ofs_version.localeCompare(x.ofs_version));
    let vs = await versions();
    check("a version row holds the JSON and is the default (BL17.2)", [vs.length, vs[0]?.ofs_name, vs[0]?.ofs_isdefault, vs[0]?.ofs_jsoncontent === v1json], [1, "OFS TEST Lift check v1", true, true]);
    const v1 = vs[0].ofs_inspectiondefinitionid;
    const qs = await list("ofs_question", `_ofs_inspectiondefinition_value eq ${v1}`, "ofs_name,ofs_questiontext,ofs_questiontype,ofs_order");
    qs.sort((a, x) => a.ofs_order - x.ofs_order);
    check("one Inspection Question per question and table column, in order (BL17.2)", qs.map((q) => q.ofs_name), ["doors", "force", "condition", "parts", "next", "photo", "machines.kind", "machines.ok", "machines.ma"]);
    check("question types and a column's text (BL17.2)", [qs[1].ofs_questiontype, qs[3].ofs_questiontype, qs[8].ofs_questiontype, qs[8].ofs_questiontext], [QT.Number, QT.MultipleChoice, QT.Number, "Machines › Leakage (mA)"]);

    // BL17.3: read-only while published.
    await expectError("a published template's JSON can't change (BL17.3)", () => update("ofs_inspection", tpl, { ofs_surveydefinition: withPage([{ type: "text", name: "x" }]) }), "Revise");

    // BL17.4–BL17.5: a task type with the template, and the work order task's version.
    const taskType = await create("ofs_servicetasktype", { ofs_name: "OFS TEST Lift safety check", ...(await b("ofs_servicetasktype", "ofs_inspection", tpl)) });
    check("Has Inspection follows the template on the task type (BL17.4)", (await read("ofs_servicetasktype", taskType, "ofs_inspectionenabled")).ofs_inspectionenabled, true);
    const wo = await newWorkOrder(d);
    const newTask = async (extra = {}) => create("ofs_workorderservicetask", { ofs_name: "OFS TEST lift task", ...(await b("ofs_workorderservicetask", "ofs_workorder", wo)), ...(await b("ofs_workorderservicetask", "ofs_tasktype", taskType)), ...extra });
    const task1 = await newTask();
    const k1 = await read("ofs_workorderservicetask", task1, "_ofs_inspection_value,_ofs_inspectiondefinitionid_value,ofs_inspectionenabled");
    check("a new task takes its task type's template and the default version (BL17.4, BL17.5)", [k1[lk("ofs_inspection")], k1[lk("ofs_inspectiondefinitionid")], k1.ofs_inspectionenabled], [tpl, v1, true]);

    // Revise, publish unchanged: no new version. Revise, change, publish: version 2.
    await update("ofs_inspection", tpl, { ofs_state: ST.Draft });
    await update("ofs_inspection", tpl, { ofs_state: ST.Published });
    check("publishing an unchanged template makes no new version (BL17.2)", [(await versions()).length, (await read("ofs_inspection", tpl, "ofs_version")).ofs_version], [1, "1"]);
    await update("ofs_inspection", tpl, { ofs_state: ST.Draft });
    const v2json = JSON.stringify({ title: "OFS TEST Lift check", pages: [{ name: "p1", elements: [...page1, { type: "comment", name: "remarks", title: "Remarks" }] }, { name: "p2", elements: page2 }] });
    await update("ofs_inspection", tpl, { ofs_surveydefinition: v2json });
    await update("ofs_inspection", tpl, { ofs_state: ST.Published });
    vs = await versions();
    check("revising and publishing a change makes version 2, the new default (BL17.2, BL17.3)", [vs.length, vs.map((v) => v.ofs_isdefault), (await read("ofs_inspection", tpl, "ofs_version")).ofs_version], [2, [false, true], "2"]);
    const v2 = vs[1].ofs_inspectiondefinitionid;
    check("an existing task keeps its version (BL17.5)", (await read("ofs_workorderservicetask", task1, "_ofs_inspectiondefinitionid_value"))[lk("ofs_inspectiondefinitionid")], v1);
    const task2 = await newTask();
    check("a new task gets the new version (BL17.5)", (await read("ofs_workorderservicetask", task2, "_ofs_inspectiondefinitionid_value"))[lk("ofs_inspectiondefinitionid")], v2);

    // BL17.4: incident type tasks and the template copy.
    const itype = await create("ofs_incidenttype", { ofs_name: "OFS TEST Lift service" });
    const itst = await create("ofs_incidenttypeservicetask", { ofs_lineorder: 1, ...(await b("ofs_incidenttypeservicetask", "ofs_incidenttype", itype)), ...(await b("ofs_incidenttypeservicetask", "ofs_tasktype", taskType)) });
    const it1 = await read("ofs_incidenttypeservicetask", itst, "_ofs_inspection_value,ofs_inspectionenabled");
    check("an incident type task takes its task type's template (BL17.4)", [it1[lk("ofs_inspection")], it1.ofs_inspectionenabled], [tpl, true]);
    const wo2 = await newWorkOrder(d);
    await create("ofs_workorderincident", { ...(await b("ofs_workorderincident", "ofs_workorder", wo2)), ...(await b("ofs_workorderincident", "ofs_incidenttype", itype)) });
    const copiedTask = await waitFor("template copy", async () => (await list("ofs_workorderservicetask", `_ofs_workorder_value eq ${wo2}`, "_ofs_inspection_value,_ofs_inspectiondefinitionid_value,ofs_inspectionenabled"))[0]);
    check("the incident's template copy carries the template and gets the default version (BL03.5, BL17.4)", [copiedTask?.[lk("ofs_inspection")], copiedTask?.[lk("ofs_inspectiondefinitionid")], copiedTask?.ofs_inspectionenabled], [tpl, v2, true]);

    // BL17.5: the template of a task with answers can't change; without answers it can.
    const tplB = await create("ofs_inspection", { ofs_name: "OFS TEST Other check", ofs_surveydefinition: withPage([{ type: "text", name: "x", title: "X" }]) });
    await update("ofs_inspection", tplB, { ofs_state: ST.Published });
    const vB = (await list("ofs_inspectiondefinition", `_ofs_parentinspectionid_value eq ${tplB}`, "ofs_inspectiondefinitionid"))[0]?.ofs_inspectiondefinitionid;
    await update("ofs_workorderservicetask", task2, { ...(await b("ofs_workorderservicetask", "ofs_inspection", tplB)) });
    check("changing the template of a task without answers gives it the new template's version (BL17.5)", (await read("ofs_workorderservicetask", task2, "_ofs_inspectiondefinitionid_value"))[lk("ofs_inspectiondefinitionid")], vB);
    const response = await create("ofs_inspectionresponse", { ofs_name: "OFS TEST response", ofs_responsejsoncontent: JSON.stringify({ doors: "Yes" }), ...(await b("ofs_inspectionresponse", "ofs_inspectiondefinition", v1)) });
    await update("ofs_workorderservicetask", task1, { ...(await b("ofs_workorderservicetask", "ofs_inspectionresponseid", response)) });
    await expectError("the template of a task with answers can't change (BL17.5)", async () => update("ofs_workorderservicetask", task1, { ...(await b("ofs_workorderservicetask", "ofs_inspection", tplB)) }), "has answers");
    await new Promise((r) => setTimeout(r, 8000));
    check("an In Progress response has no analysis rows (BL17.10)", (await list("ofs_questionresponse", `_ofs_inspectionresponseid_value eq ${response}`, "ofs_name")).length, 0);

    // BL17.10: the analysis rows of a submitted response.
    const answers = { doors: "No", force: 180, condition: "3", parts: ["Oil", "Filter"], next: "2027-01-15", photo: [{ name: "door.jpg", type: "image/jpeg", content: "00000000-0000-0000-0000-000000000000" }],
      machines: [{ kind: "Fryer", ok: ["OK"], ma: 0.4 }, { kind: "Mixer", ma: 1.2 }] };
    await update("ofs_inspectionresponse", response, { ofs_status: RS.Submitted, ofs_responsejsoncontent: JSON.stringify(answers) });
    const rowsOf = async () => (await list("ofs_questionresponse", `_ofs_inspectionresponseid_value eq ${response}`,
      "ofs_name,ofs_response,ofs_numericvalue,ofs_datevalue,ofs_row,ofs_submittedon,_ofs_questionid_value,_ofs_workorder_value,_ofs_workorderservicetask_value,_ofs_serviceaccount_value,_ofs_inspection_value"))
      .sort((a, x) => (a.ofs_row ?? 0) - (x.ofs_row ?? 0) || a.ofs_name.localeCompare(x.ofs_name));
    check("completing the inspection sets the task's % Complete to 100 (BL17.7)", Number((await read("ofs_workorderservicetask", task1, "ofs_percentcomplete")).ofs_percentcomplete), 100);
    const rows = await waitFor("analysis rows", async () => { const r = await rowsOf(); return r.length >= 11 ? r : null; });
    check("one row per answer and per filled table cell (BL17.10)", rows?.length, 11);
    const byName = (n, row = null) => rows?.find((r) => r.ofs_name === n && (r.ofs_row ?? null) === row);
    check("choice texts, several choices and file names as text (BL17.10)", [byName("Do the doors close?")?.ofs_response, byName("Condition")?.ofs_response, byName("Parts replaced")?.ofs_response, byName("Photo")?.ofs_response], ["No", "3 – Worn", "Oil, Filter", "door.jpg"]);
    check("Number Value for a number and for a numeric choice (BL17.10)", [Number(byName("Closing force (N)")?.ofs_numericvalue), Number(byName("Condition")?.ofs_numericvalue)], [180, 3]);
    check("Date Value for a date question (BL17.10)", byName("Next service")?.ofs_datevalue?.slice(0, 10), "2027-01-15");
    check("table cells have their row number (BL17.10)", [byName("Machines › Machine", 1)?.ofs_response, byName("Machines › Machine", 2)?.ofs_response, Number(byName("Machines › Leakage (mA)", 2)?.ofs_numericvalue)], ["Fryer", "Mixer", 1.2]);
    const r0 = rows?.[0];
    check("rows carry the work order, task, account, template and question (BL17.10)", [r0?.[lk("ofs_workorder")], r0?.[lk("ofs_workorderservicetask")], r0?.[lk("ofs_serviceaccount")], r0?.[lk("ofs_inspection")], !!r0?.[lk("ofs_questionid")]], [wo, task1, d.account, tpl, true]);
    const firstSubmitted = r0?.ofs_submittedon;

    // BL17.8, BL17.10: a correction rewrites the rows and keeps Submitted On.
    await new Promise((r) => setTimeout(r, 2000));
    await update("ofs_inspectionresponse", response, { ofs_responsejsoncontent: JSON.stringify({ ...answers, doors: "Yes", photo: undefined }) });
    const corrected = await waitFor("rewritten rows", async () => { const r = await rowsOf(); return r.length === 10 && r.some((x) => x.ofs_response === "Yes") ? r : null; });
    check("a correction rewrites the rows (BL17.8, BL17.10)", [corrected?.length, corrected?.find((x) => x.ofs_name === "Do the doors close?")?.ofs_response], [10, "Yes"]);
    check("Submitted On is kept on corrections (BL17.10)", corrected?.every((x) => x.ofs_submittedon === firstSubmitted), true);

    // BL17.10, finding T1 (9 December 2026): a response saved twice in quick succession starts two
    // background jobs that can overlap; each answer still has one row, with the latest answer.
    const quick = await create("ofs_inspectionresponse", { ofs_name: "OFS TEST quick response", ofs_status: RS.Submitted,
      ofs_responsejsoncontent: JSON.stringify({ doors: "No", force: 150 }), ...(await b("ofs_inspectionresponse", "ofs_inspectiondefinition", v1)) });
    await update("ofs_inspectionresponse", quick, { ofs_responsejsoncontent: JSON.stringify({ doors: "Yes", force: 150 }) });
    await waitFor("both background jobs", async () => (await list("asyncoperation", `_regardingobjectid_value eq ${quick} and statecode ne 3`, "asyncoperationid")).length === 0);
    const quickRows = await list("ofs_questionresponse", `_ofs_inspectionresponseid_value eq ${quick}`, "ofs_name,ofs_response");
    check("two quick saves give one row per answer, with the latest answer (BL17.10)",
      [quickRows.length, quickRows.find((x) => x.ofs_name === "Do the doors close?")?.ofs_response], [2, "Yes"]);

    // BL17.12: a template whose version has answers can't be deleted.
    await expectError("a template with answered versions can't be deleted (BL17.12)", async () => del(`${await entitySet("ofs_inspection")}(${tpl})`), "");
  },

  async territories(d) {
    console.log("Territories: a work order's territory, and the requirement's (BL18.2, BL18.3)");
    const north = await create("territory", { name: "OFS TEST North" });
    const south = await create("territory", { name: "OFS TEST South" });
    const london = await create("territory", { name: "OFS TEST London" });
    await create("ofs_postalcode", { ofs_name: "7100", ...(await b("ofs_postalcode", "ofs_serviceterritory", north, "territory")) });
    await create("ofs_postalcode", { ofs_name: "SW1A 1AA", ofs_country: "UK", ...(await b("ofs_postalcode", "ofs_serviceterritory", london, "territory")) });
    const account = await create("account", { name: "OFS TEST City Lifts", ...(await b("account", "ofs_serviceterritory", south, "territory")) });
    const withAccount = async (extra) => create("ofs_workorder", { ...(await b("ofs_workorder", "ofs_workordertype", d.woType)), ...(await b("ofs_workorder", "ofs_serviceaccount", account)), ...extra });
    const territoryOf = async (wo) => (await read("ofs_workorder", wo, "_ofs_serviceterritory_value"))[lk("ofs_serviceterritory")];
    const requirementTerritory = async (wo) => (await list("ofs_resourcerequirement", `_ofs_workorder_value eq ${wo} and ofs_isprimary eq true`, "_ofs_territory_value"))[0]?.[lk("ofs_territory")];

    const wo1 = await withAccount({ ofs_postalcode: "7100" });
    check("the postal code's territory comes first", await territoryOf(wo1), north);
    check("the primary requirement gets the work order's territory", await requirementTerritory(wo1), north);
    const wo2 = await withAccount({ ofs_postalcode: "9999" });
    check("without a matching postal code, the service account's territory", await territoryOf(wo2), south);
    const wo3 = await withAccount({ ofs_postalcode: "9999", ...(await b("ofs_workorder", "ofs_serviceterritory", north, "territory")) });
    check("a territory set in the same save is kept", await territoryOf(wo3), north);
    await update("ofs_workorder", wo1, { ofs_postalcode: "sw1a1aa", ofs_country: "uk" });
    check("a changed postal code matches ignoring case and spaces, with the country", await territoryOf(wo1), london);
    check("the requirement follows the work order's new territory", await requirementTerritory(wo1), london);
    await update("ofs_workorder", wo1, { ofs_country: "Denmark", ofs_postalcode: "SW1A 1AA" });
    check("a postal code row for another country doesn't match: the account's territory", await territoryOf(wo1), south);
    await update("ofs_workorder", wo1, { ...(await b("ofs_workorder", "ofs_serviceterritory", north, "territory")) });
    check("a territory chosen by hand stays", await territoryOf(wo1), north);
    check("and reaches the requirement", await requirementTerritory(wo1), north);
    const noAccount = await create("ofs_workorder", { ...(await b("ofs_workorder", "ofs_workordertype", d.woType)), ofs_postalcode: "1234" });
    check("no postal code match and no account: no territory", await territoryOf(noAccount) ?? null, null);
  },

  async crews(d) {
    console.log("Crews: who is on a crew on a day, booking a crew, Update members (BL20.2, BL20.3, BL20.5)");
    const crew = await create("ofs_bookableresource", { ofs_name: "OFS TEST Install team", ofs_resourcetype: P + 6, ofs_timezone: 105 });
    const empty = await create("ofs_bookableresource", { ofs_name: "OFS TEST Empty crew", ofs_resourcetype: P + 6, ofs_timezone: 105 });
    const carl = await create("ofs_bookableresource", { ofs_name: "OFS TEST Carl", ofs_resourcetype: P, ofs_timezone: 105 });
    const member = async (resource, from, to, leader = false) => create("ofs_bookableresourcegroup", { ofs_fromdate: from, ofs_todate: to, ofs_crewmembertype: leader ? P : P + 1,
      ...(await b("ofs_bookableresourcegroup", "ofs_parentresource", crew)), ...(await b("ofs_bookableresourcegroup", "ofs_childresource", resource)) });
    await member(d.resource, null, null, true);           // Anna, leader, always
    const ben = await member(d.resource2, "2026-12-07", "2026-12-07"); // Ben, Monday only
    const carlRow = await member(carl, "2026-12-08", null); // Carl from Tuesday
    const wo = await newWorkOrder(d);
    const req = (await primaryRequirement(wo)).ofs_resourcerequirementid;
    const bookCrew = (crewId, start, hours, extra = {}) => post("ofs_BookCrew", { RequirementId: req, CrewId: crewId, StartTime: iso(start), EndTime: iso(new Date(start).getTime() + hours * 3600000), ...extra });
    const crewBookings = async (start) => (await list("ofs_bookableresourcebooking", `_ofs_crew_value eq ${crew} and ofs_starttime eq ${iso(start)} and statecode eq 0`, "_ofs_resource_value,_ofs_bookingstatus_value,ofs_duration,_ofs_workorder_value"));
    const live = (rows) => rows.filter((r) => r[lk("ofs_bookingstatus")] !== STATUS.Canceled);
    const resources = (rows) => rows.map((r) => r[lk("ofs_resource")]).sort();

    const monday = Date.UTC(2026, 11, 7, 7, 0, 0); // 08:00 in Copenhagen
    const r1 = await bookCrew(crew, monday, 4);
    const mon = await crewBookings(monday);
    check("booking the crew books each member on it that day", resources(mon), [d.resource, d.resource2].sort());
    check("the response counts them", r1.BookingCount, 2);
    check("each booking follows BL05.1: work order and duration filled", mon.every((r) => r[lk("ofs_workorder")] === wo && r.ofs_duration === 240), true);
    check("no booking is made for the crew itself", (await list("ofs_bookableresourcebooking", `_ofs_resource_value eq ${crew}`, "ofs_bookableresourcebookingid")).length, 0);
    const tuesday = Date.UTC(2026, 11, 8, 7, 0, 0);
    await bookCrew(crew, tuesday, 2);
    check("on another day, that day's members", resources(await crewBookings(tuesday)), [d.resource, carl].sort());
    const lateSunday = Date.UTC(2026, 11, 6, 23, 30, 0); // 00:30 on Monday in Copenhagen
    await bookCrew(crew, lateSunday, 1);
    check("the day is the crew's own (Copenhagen), not UTC", resources(await crewBookings(lateSunday)), [d.resource, d.resource2].sort());

    await update("ofs_bookableresourcegroup", carlRow, { ofs_fromdate: "2026-12-07" });
    await update("ofs_bookableresourcegroup", ben, { ofs_todate: "2026-12-06" });
    const r2 = await bookCrew(crew, monday, 4, { UpdateMembers: true });
    const after = await crewBookings(monday);
    check("Update members books a new member and cancels one no longer on the crew", [r2.BookingCount, r2.CanceledCount], [1, 1]);
    check("the live bookings are now Anna and Carl", resources(live(after)), [d.resource, carl].sort());
    const r3 = await bookCrew(crew, monday, 4, { UpdateMembers: true });
    check("running Update members again changes nothing", [r3.BookingCount, r3.CanceledCount], [0, 0]);

    await expectError("a crew with no one on it that day can't be booked", () => bookCrew(empty, monday, 1), "No one is on");
    await expectError("only a crew can be booked as a crew", () => bookCrew(carl, monday, 1), "isn't a crew");
  },

  async warehouses(d) {
    console.log("Warehouses (D50, BL08.14)");
    const van = await create("ofs_warehouse", { ofs_name: "OFS TEST Van 1" });
    const depot = await create("ofs_warehouse", { ofs_name: "OFS TEST Main depot" });
    await update("ofs_bookableresource", d.resource, await b("ofs_bookableresource", "ofs_warehouse", van));
    const wo = await newWorkOrder(d);
    const req = await primaryRequirement(wo);
    const annaBooking = await newBooking(d, req.ofs_resourcerequirementid, d.resource, 8);
    const benBooking = await newBooking(d, req.ofs_resourcerequirementid, d.resource2, 10);
    const line = async (name, extra = {}) => create("ofs_workorderproduct", { ofs_name: name, ofs_quantity: 1, ofs_linestatus: LINE.Used,
      ...(await b("ofs_workorderproduct", "ofs_workorder", wo)), ...(await b("ofs_workorderproduct", "ofs_product", d.product)), ...(await b("ofs_workorderproduct", "ofs_unit", d.each)), ...extra });
    const warehouseOf = async (id) => (await read("ofs_workorderproduct", id, "_ofs_warehouse_value"))[lk("ofs_warehouse")] ?? null;
    const onAnna = await line("On Anna's booking", await b("ofs_workorderproduct", "ofs_booking", annaBooking));
    check("a line added on a booking gets the booked resource's default warehouse (BL08.14)", await warehouseOf(onAnna), van);
    const chosen = await line("Chosen warehouse", { ...(await b("ofs_workorderproduct", "ofs_booking", annaBooking)), ...(await b("ofs_workorderproduct", "ofs_warehouse", depot)) });
    check("a warehouse chosen on the line is kept (BL08.14)", await warehouseOf(chosen), depot);
    const onBen = await line("On Ben's booking", await b("ofs_workorderproduct", "ofs_booking", benBooking));
    check("a resource without a default warehouse leaves it empty (BL08.14)", await warehouseOf(onBen), null);
    const noBooking = await line("Without a booking");
    check("a line without a booking gets no warehouse (BL08.14)", await warehouseOf(noBooking), null);
    let blocked = false;
    try { await del(`${await entitySet("ofs_warehouse")}(${van})`); } catch { blocked = true; }
    check("a warehouse used by a work order product can't be deleted (Restrict, D50)", blocked, true);
  },

  async flexiblePlanning(d) {
    console.log("Flexible planning (D52, BL21)");
    const PLANNED = { Office: P, Technician: P + 1, Agreement: P + 2 };
    const wo = await newWorkOrder(d);
    const req = (await primaryRequirement(wo)).ofs_resourcerequirementid;
    const state = async () => {
      const r = await read("ofs_resourcerequirement", req, "_ofs_assignedto_value,ofs_assignedon,ofs_openforpickup");
      return { to: r[lk("ofs_assignedto")] ?? null, on: r.ofs_assignedon ?? null, open: r.ofs_openforpickup ?? false, etag: r["@odata.etag"] };
    };
    const assign = async (resourceId) => update("ofs_resourcerequirement", req, resourceId ? await b("ofs_resourcerequirement", "ofs_assignedto", resourceId) : { "ofs_AssignedTo@odata.bind": null });

    check("a new job is neither assigned nor open for pickup", [(await state()).to, (await state()).open], [null, false]);
    const t0 = Date.now();
    await assign(d.resource);
    let s1 = await state();
    check("assigning sets Assigned On to now (BL21.2)", [s1.to, !!s1.on && Math.abs(Date.parse(s1.on) - t0) < 5 * 60000], [d.resource, true]);

    await update("ofs_resourcerequirement", req, { ofs_openforpickup: true });
    s1 = await state();
    check("opening an assigned job for pickup takes it off its technician (BL21.4)", [s1.open, s1.to, s1.on], [true, null, null]);

    await assign(d.resource2);
    s1 = await state();
    check("assigning a job open for pickup closes it for pickup (BL21.4)", [s1.open, s1.to, !!s1.on], [false, d.resource2, true]);

    // Take (BL21.5): first one wins, through the row version, with no plugin.
    await update("ofs_resourcerequirement", req, { ofs_openforpickup: true });
    const open = await state();
    await patch(`${await entitySet("ofs_resourcerequirement")}(${req})`, await b("ofs_resourcerequirement", "ofs_assignedto", d.resource), { headers: { "If-Match": open.etag } });
    let second = "saved";
    try { await patch(`${await entitySet("ofs_resourcerequirement")}(${req})`, await b("ofs_resourcerequirement", "ofs_assignedto", d.resource2), { headers: { "If-Match": open.etag } }); }
    catch (e) { second = e.status; }
    s1 = await state();
    check("Take: the first technician gets the job and the second is refused (412) (BL21.5)", [s1.to, s1.open, second], [d.resource, false, 412]);

    await assign(null);
    s1 = await state();
    check("unassigning clears Assigned On (BL21.2)", [s1.to, s1.on], [null, null]);

    // Planned By (BL21.8)
    const office = await newBooking(d, req, d.resource, 8, 1);
    check("a booking made without Planned By is Office (BL21.8)", (await read("ofs_bookableresourcebooking", office, "ofs_plannedby")).ofs_plannedby, PLANNED.Office);
    const tech = await create("ofs_bookableresourcebooking", { ofs_starttime: iso(Date.UTC(2026, 11, 8, 8)), ofs_endtime: iso(Date.UTC(2026, 11, 8, 9)), ofs_plannedby: PLANNED.Technician,
      ...(await b("ofs_bookableresourcebooking", "ofs_resourcerequirement", req)), ...(await b("ofs_bookableresourcebooking", "ofs_resource", d.resource)) });
    check("a booking the technician planned keeps Technician (BL21.8)", (await read("ofs_bookableresourcebooking", tech, "ofs_plannedby")).ofs_plannedby, PLANNED.Technician);

    // A job booked at a time is no longer open for pickup (BL21.4).
    const wo2 = await newWorkOrder(d);
    const req2 = (await primaryRequirement(wo2)).ofs_resourcerequirementid;
    await update("ofs_resourcerequirement", req2, { ofs_openforpickup: true });
    await newBooking(d, req2, d.resource2, 12, 1);
    check("booking a job open for pickup closes it for pickup (BL21.4)", (await read("ofs_resourcerequirement", req2, "ofs_openforpickup")).ofs_openforpickup, false);

    // Preference Type (BL21.5)
    const pref = await create("ofs_requirementresourcepreference", { ...(await b("ofs_requirementresourcepreference", "ofs_bookableresource", d.resource)), ...(await b("ofs_requirementresourcepreference", "ofs_workorder", wo)) });
    const restricted = await create("ofs_requirementresourcepreference", { ofs_preferencetype: P + 1, ...(await b("ofs_requirementresourcepreference", "ofs_bookableresource", d.resource2)), ...(await b("ofs_requirementresourcepreference", "ofs_account", d.account)) });
    check("a preference is Preferred unless set to Restricted (BL21.5)", [(await read("ofs_requirementresourcepreference", pref, "ofs_preferencetype")).ofs_preferencetype, (await read("ofs_requirementresourcepreference", restricted, "ofs_preferencetype")).ofs_preferencetype], [P, P + 1]);

    // Views (BL21.3, BL21.9)
    const inView = async (name, id) => {
      const v = (await list("savedquery", `returnedtypecode eq 'ofs_resourcerequirement' and name eq '${name}'`, "savedqueryid"))[0];
      return (await get(`${await entitySet("ofs_resourcerequirement")}?savedQuery=${v.savedqueryid}`)).value.some((r) => r.ofs_resourcerequirementid === id);
    };
    const wo3 = await newWorkOrder(d);
    const req3 = (await primaryRequirement(wo3)).ofs_resourcerequirementid;
    check("a new job is in To Plan, not in Assigned or Open for Pickup", [await inView("Requirements To Plan", req3), await inView("Assigned Jobs", req3), await inView("Open for Pickup", req3)], [true, false, false]);
    await update("ofs_resourcerequirement", req3, { ofs_openforpickup: true });
    check("open for pickup: in Open for Pickup only", [await inView("Requirements To Plan", req3), await inView("Open for Pickup", req3)], [false, true]);
    await update("ofs_resourcerequirement", req3, await b("ofs_resourcerequirement", "ofs_assignedto", d.resource));
    check("assigned: in Assigned only", [await inView("Assigned Jobs", req3), await inView("Open for Pickup", req3), await inView("Requirements To Plan", req3)], [true, false, false]);
    check("a booked job isn't in To Plan", await inView("Requirements To Plan", req), false);
    const wo5 = await newWorkOrder(d);
    const req5 = (await primaryRequirement(wo5)).ofs_resourcerequirementid;
    const active5 = await inView("Active Requirements", req5);
    await update("ofs_resourcerequirement", req5, { ofs_openforpickup: true });
    const open5 = await inView("Active Requirements", req5);
    await update("ofs_resourcerequirement", req5, await b("ofs_resourcerequirement", "ofs_assignedto", d.resource));
    check("Active Requirements leaves out jobs open for pickup or assigned (BL21.9)", [active5, open5, await inView("Active Requirements", req5)], [true, false, false]);

    // Booked for someone else, the job stays its technician's (BL21.12).
    const wo4 = await newWorkOrder(d);
    const req4 = (await primaryRequirement(wo4)).ofs_resourcerequirementid;
    const owner4 = async () => {
      const r = await read("ofs_resourcerequirement", req4, "_ofs_assignedto_value,ofs_assignedon");
      return [r[lk("ofs_assignedto")] ?? null, r.ofs_assignedon ?? null];
    };
    await update("ofs_resourcerequirement", req4, await b("ofs_resourcerequirement", "ofs_assignedto", d.resource));
    await newBooking(d, req4, d.resource, 8, 1);
    check("a booking for the job's technician keeps Assigned To (BL21.12)", (await owner4())[0], d.resource);
    await newBooking(d, req4, d.resource2, 10, 1);
    const [kept4, on4] = await owner4();
    check("a booking for someone else keeps Assigned To and Assigned On (BL21.12)", [kept4, !!on4], [d.resource, true]);

    // A deactivated technician's jobs go back to the office (BL21.13).
    const leaver = await create("ofs_bookableresource", { ofs_name: "OFS TEST Leaver", ofs_resourcetype: P, ofs_timezone: 105 });
    await update("ofs_resourcerequirement", req4, await b("ofs_resourcerequirement", "ofs_assignedto", leaver));
    await update("ofs_bookableresource", leaver, { statecode: 1, statuscode: 2 });
    check("deactivating a resource gives its jobs back (BL21.13)", await owner4(), [null, null]);
  },

  async geocoding(d) {
    console.log("Geocoding (D52, BL21.10) without a working key");
    const settings = (await list("ofs_fieldservicesetting", "statecode eq 0", "ofs_fieldservicesettingid,ofs_autogeocodeaddresses,ofs_azuremapskey"))[0];
    if (!settings) { check("Field Service Settings exists", false, true); return; }
    const restore = { ofs_autogeocodeaddresses: settings.ofs_autogeocodeaddresses ?? false, ofs_azuremapskey: settings.ofs_azuremapskey ?? null };
    try {
      await update("ofs_fieldservicesetting", settings.ofs_fieldservicesettingid, { ofs_autogeocodeaddresses: false });
      await expectError("Geocode Missing asks for the setting and the key first (BL21.10)", () => post("ofs_GeocodeMissing", {}), "Auto Geo Code Addresses");

      // A key Azure Maps refuses: the save still works and nothing is stored.
      await update("ofs_fieldservicesetting", settings.ofs_fieldservicesettingid, { ofs_autogeocodeaddresses: true, ofs_azuremapskey: "not-a-real-key" });
      const site = await create("ofs_functionallocation", { ofs_name: "OFS TEST Site", ofs_address1: "Rådhuspladsen 1", ofs_postalcode: "1550", ofs_city: "København", ofs_country: "Denmark" });
      // Background jobs that succeed are deleted (asyncautodelete), so: wait until none is left for the record, then none may have failed.
      await new Promise((r) => setTimeout(r, 10000));
      await waitFor("geocode job done", async () => (await list("asyncoperation", `_regardingobjectid_value eq ${site} and statecode ne 3`, "asyncoperationid")).length === 0, 120000);
      const failedJobs = await list("asyncoperation", `_regardingobjectid_value eq ${site} and statuscode eq 31`, "asyncoperationid");
      const row = await read("ofs_functionallocation", site, "ofs_latitude,ofs_longitude");
      check("with a key Azure Maps refuses, the save works, the background job doesn't fail, and no coordinates are stored",
        [failedJobs.length, row.ofs_latitude ?? null, row.ofs_longitude ?? null], [0, null, null]);
      const typed = await create("ofs_functionallocation", { ofs_name: "OFS TEST Typed", ofs_address1: "Somewhere 2", ofs_latitude: 55.67594, ofs_longitude: 12.56553 });
      await new Promise((r) => setTimeout(r, 15000));
      const kept = await read("ofs_functionallocation", typed, "ofs_latitude,ofs_longitude");
      check("coordinates given with the address are kept (BL21.10)", [kept.ofs_latitude, kept.ofs_longitude], [55.67594, 12.56553]);
      const r = await post("ofs_GeocodeMissing", { Skip: 1000000 });
      check("Geocode Missing runs and reports what it did; Skip passes over records (BL21.10)", [r.Found, r.NotFound, r.Failed, r.Remaining], [0, 0, 0, 0]);
      await expectError("Geocode Missing refuses a table it doesn't know (BL21.10)", () => post("ofs_GeocodeMissing", { Tables: "lead" }), "doesn't know the table");
      // A work order at its customer's address copies the customer's position. The key is refused, so this can't come from Azure Maps.
      const customer = await create("account", { name: "OFS TEST Copied position", address1_line1: "Testvej 1", address1_postalcode: "8000", address1_city: "Aarhus", address1_latitude: 1.11111, address1_longitude: 2.22222 });
      const job = await create("ofs_workorder", { ...(await b("ofs_workorder", "ofs_workordertype", d.woType)), ...(await b("ofs_workorder", "ofs_serviceaccount", customer)),
        ofs_address1: "testvej 1", ofs_postalcode: "8000", ofs_city: "Aarhus" });
      const position = async () => { const w = await read("ofs_workorder", job, "ofs_latitude,ofs_longitude"); return [w.ofs_latitude ?? null, w.ofs_longitude ?? null]; };
      await waitFor("position copied", async () => (await position())[0] !== null, 60000);
      check("a work order copies its customer's position when the address is the same (BL21.10)", await position(), [1.11111, 2.22222]);
      await update("ofs_workorder", job, { ofs_latitude: null, ofs_longitude: null });
      await post("ofs_GeocodeMissing", { Tables: "ofs_organizationalunit" });
      check("Geocode Missing leaves the kinds not chosen alone (BL21.10)", await position(), [null, null]);
      const copied = await post("ofs_GeocodeMissing", { Tables: "ofs_workorder" });
      check("Geocode Missing copies a known position and counts it (BL21.10)", [copied.Copied >= 1, ...(await position())], [true, 1.11111, 2.22222]);
      // Skip all but the last record without coordinates: Azure Maps refuses the key, so it counts as failed and nothing changes.
      const SOURCES = [["account", "address1_", "address1_line1", true], ["contact", "address1_", "address1_line1", true, "ofs_bookableresource_contactid"], ["systemuser", "address1_", "address1_line1", false, "ofs_bookableresource_userid"],
        ["ofs_functionallocation", "ofs_", "ofs_address1", true], ["ofs_workorder", "ofs_", "ofs_address1", true], ["ofs_organizationalunit", "ofs_", "ofs_address1", true]];
      let total = 0;
      for (const [table, pre, street, active, resources] of SOURCES) { // contacts and users: only the resources
        const filter = `${pre}latitude eq null and (${street} ne null or ${pre}city ne null or ${pre}postalcode ne null) and ${active ? "statecode eq 0" : "isdisabled eq false"}${resources ? ` and ${resources}/any(r:r/statecode eq 0)` : ""}`;
        total += (await getAll(`${await entitySet(table)}?$select=${table}id&$filter=${filter}`)).length;
      }
      const last = await post("ofs_GeocodeMissing", { Skip: total - 1 });
      check("Geocode Missing calls Azure Maps and counts a refused key as failed, storing nothing (BL21.10)", [last.Found, last.NotFound, last.Failed, last.Remaining], [0, 0, 1, 0]);
    } finally {
      await update("ofs_fieldservicesetting", settings.ofs_fieldservicesettingid, restore);
    }
  },

  // Asks Azure Maps for about ten routes with the environment's own key, so it only runs when named: --only=drivetimes.
  async drivetimes(d) {
    if (!only.includes("drivetimes")) return;
    console.log("Drive times from Azure Maps (D52, BL21.19)");
    const settings = (await list("ofs_fieldservicesetting", "statecode eq 0", "ofs_fieldservicesettingid,ofs_calculatetravel,ofs_azuremapsdrivetimes"))[0];
    const set = (on) => update("ofs_fieldservicesetting", settings.ofs_fieldservicesettingid, { ofs_calculatetravel: true, ofs_azuremapsdrivetimes: on });
    try {
      await set(true);
      const depot = await create("ofs_organizationalunit", { ofs_name: "OFS TEST Depot", ofs_latitude: 55.70754, ofs_longitude: 9.51953 }); // Vejle
      const tech = async (name) => create("ofs_bookableresource", { ofs_name: name, ofs_resourcetype: P, ofs_timezone: 105, ofs_startlocation: P + 1, ...(await b("ofs_bookableresource", "ofs_organizationalunit", depot)) });
      const [ann, bob] = [await tech("OFS TEST Ann"), await tech("OFS TEST Bob")];
      const site = async (lat, lon) => (await primaryRequirement(await newWorkOrder(d, { ofs_latitude: lat, ofs_longitude: lon }))).ofs_resourcerequirementid;
      const aarhus = await site(56.11058, 10.13252), horsens = await site(55.87032, 9.85945), unknown = await site(null, null);
      // A Tuesday at least a week ahead.
      const day = new Date(Date.now() + 7 * 86400000); day.setUTCDate(day.getUTCDate() + ((2 - day.getUTCDay() + 7) % 7));
      const at = (hour) => iso(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour));
      const book = async (req, who, hour) => create("ofs_bookableresourcebooking", { ofs_starttime: at(hour), ofs_endtime: at(hour + 1),
        ...(await b("ofs_bookableresourcebooking", "ofs_resourcerequirement", req)), ...(await b("ofs_bookableresourcebooking", "ofs_resource", who)) });
      const drive = async (id) => { const r = await read("ofs_bookableresourcebooking", id, "ofs_estimatedtravelduration,ofs_estimatedtraveldistance"); return [r.ofs_estimatedtravelduration ?? null, r.ofs_estimatedtraveldistance ?? null]; };
      const until = (id, test) => waitFor("drive", async () => { const v = await drive(id); return test(v) ? v : null; }, 90000);
      const near = (v, km) => !!v && v[1] !== null && Math.abs(v[1] - km) < km * 0.2 && v[0] > km * 0.5 && v[0] < km * 2 + 10;

      const first = await book(aarhus, ann, 7);
      check("a new visit gets its drive from the depot: Vejle to Aarhus, about 67 km", near(await until(first, (v) => v[0] !== null), 67), true);
      const second = await book(horsens, ann, 11);
      check("the next visit gets its drive from the visit before it: Aarhus to Horsens, about 37 km", near(await until(second, (v) => v[0] !== null), 37), true);

      // Marked by hand, so asking Azure Maps again would show.
      for (const id of [first, second]) await update("ofs_bookableresourcebooking", id, { ofs_estimatedtravelduration: 1, ofs_estimatedtraveldistance: 1 });
      await update("ofs_bookableresourcebooking", first, { ofs_endtime: at(9) });
      await new Promise((r) => setTimeout(r, 10000));
      check("a longer visit asks Azure Maps for nothing", [await drive(first), await drive(second)], [[1, 1], [1, 1]]);

      await update("ofs_bookableresourcebooking", first, { ofs_starttime: at(13), ofs_endtime: at(14) });
      check("a moved visit loses its old drive at once", (await drive(first))[1] === 1, false);
      check("moved after the other: from Horsens now, about 37 km", near(await until(first, (v) => v[0] !== null), 37), true);
      check("and the other is driven to from the depot: Vejle to Horsens, about 30 km", near(await until(second, (v) => v[1] !== null && v[1] !== 1), 30), true);

      await update("ofs_bookableresourcebooking", second, await b("ofs_bookableresourcebooking", "ofs_resource", bob));
      check("given to someone else: the visit after it is driven to from the depot again", near(await until(first, (v) => v[1] > 55), 67), true);
      const nowhere = await book(unknown, bob, 15);
      await new Promise((r) => setTimeout(r, 10000));
      check("a visit whose place isn't known has no drive", await drive(nowhere), [null, null]);

      await set(false);
      await update("ofs_bookableresourcebooking", first, { ofs_starttime: at(8), ofs_endtime: at(9) });
      await new Promise((r) => setTimeout(r, 10000));
      check("turned off: a moved visit has no saved drive", await drive(first), [null, null]);
      const failedJobs = await list("asyncoperation", `statuscode eq 31 and createdon gt ${iso(Date.now() - 600000)} and contains(name,'BL21.19')`, "asyncoperationid");
      check("no background job failed", failedJobs.length, 0);
    } finally {
      await update("ofs_fieldservicesetting", settings.ofs_fieldservicesettingid, { ofs_calculatetravel: settings.ofs_calculatetravel, ofs_azuremapsdrivetimes: settings.ofs_azuremapsdrivetimes });
    }
  },

  async cases(d) {
    console.log("Cases (D53, BL22)");
    const CASE = { InProgress: 1, ProblemSolved: 2, Canceled: P + 4, Email: P + 1 };
    const REPLY = { Keep: P, Reopen: P + 1, NewCase: P + 2 };
    const me = (await get("WhoAmI")).UserId;
    const root = (await get("businessunits?$select=businessunitid&$filter=_parentbusinessunitid_value eq null")).value[0].businessunitid;
    const team = await create("team", { name: "OFS TEST Service desk", teamtype: 0, ...(await b("team", "businessunitid", root)), ...(await b("team", "administratorid", me)) });
    // A team that owns a case queue holds the Customer Service role, as the administrator guide says.
    const role = (await get(`roles?$select=roleid&$filter=name eq 'Open Field Service - Customer Service' and _businessunitid_value eq ${root}`)).value[0].roleid;
    await post(`teams(${team})/teamroles_association/$ref`, { "@odata.id": `${API}/roles(${role})` });
    const assets = [];
    for (const name of ["Pump 1", "Pump 2", "Pump 3"]) assets.push(await create("ofs_customerasset", { ofs_name: `OFS TEST ${name}`, ...(await b("ofs_customerasset", "ofs_account", d.account)) }));
    const caseAsset = async (caseId, asset, extra = {}) => create("ofs_caseasset", { ...(await b("ofs_caseasset", "ofs_case", caseId)), ...(await b("ofs_caseasset", "ofs_customerasset", asset)), ...extra });
    const incidentsOf = async (wo) => list("ofs_workorderincident", `_ofs_workorder_value eq ${wo} and statecode eq 0`, "ofs_workorderincidentid,ofs_isprimary,_ofs_incidenttype_value,_ofs_customerasset_value,ofs_description");
    const linked = async (id) => (await read("ofs_caseasset", id, "_ofs_workorderincident_value"))[lk("ofs_workorderincident")] ?? null;

    // A work order made from a case (BL22.4–BL22.6). The form's mapping (BL22.4) is copied here by hand.
    const c1 = await create("ofs_case", { ofs_title: "OFS TEST Pumps leaking", ofs_description: "Both pumps leak at the seal.",
      ...(await b("ofs_case", "ofs_account", d.account)), ...(await b("ofs_case", "ofs_incidenttype", d.incidentType)) });
    const number1 = (await read("ofs_case", c1, "ofs_ticketnumber")).ofs_ticketnumber;
    check("a case gets a case number CASE-000000 (BL22.1)", /^CASE-\d{6}$/.test(number1 ?? ""), true);
    const r1 = await caseAsset(c1, assets[0], { ofs_description: "Leaks at the shaft seal." }); // the case's incident type
    const r2 = await caseAsset(c1, assets[1], await b("ofs_caseasset", "ofs_incidenttype", d.incidentType2));
    const r3 = await caseAsset(c1, assets[0], await b("ofs_caseasset", "ofs_incidenttype", d.incidentType2)); // the same asset again
    const r4 = await caseAsset(c1, assets[2], { ofs_addtoworkorder: false });
    const wo1 = await newWorkOrder(d, { ofs_workordersummary: "Both pumps leak at the seal.", ...(await b("ofs_workorder", "ofs_servicerequest", c1)), ...(await b("ofs_workorder", "ofs_primaryincidenttype", d.incidentType)) });
    const w1 = await read("ofs_workorder", wo1, "ofs_workordersummary,_ofs_customerasset_value");
    check("the work order summary is the Case Title and Description (BL22.5)", w1.ofs_workordersummary, "OFS TEST Pumps leaking\n\nBoth pumps leak at the seal.");
    const inc1 = await incidentsOf(wo1);
    const summary = inc1.map((i) => [i.ofs_isprimary, i[lk("ofs_incidenttype")], i[lk("ofs_customerasset")]]).sort((a, b) => (b[0] - a[0]) || String(a[2]).localeCompare(String(b[2])));
    const expected = [[true, d.incidentType, assets[0]], ...[[false, d.incidentType2, assets[0]], [false, d.incidentType2, assets[1]]].sort((a, b) => a[2].localeCompare(b[2]))];
    check("ticked case assets become incidents; the first with the primary type becomes the primary incident (BL22.6)", summary, expected);
    check("the primary incident takes the case asset's description, and the work order its asset (BL22.6, BL03.4)",
      [inc1.find((i) => i.ofs_isprimary)?.ofs_description, w1[lk("ofs_customerasset")]], ["Leaks at the shaft seal.", assets[0]]);
    check("each converted case asset links to its incident; an unticked one doesn't (BL22.6)", [!!(await linked(r1)), !!(await linked(r2)), !!(await linked(r3)), await linked(r4)], [true, true, true, null]);
    // Let the primary incident's template copy (in the background) finish, so cleanup finds its lines.
    await waitFor("template copy", async () => (await list("ofs_workorderservicetask", `_ofs_workorder_value eq ${wo1}`, "ofs_name")).length > 0);
    // Every work order from the case gets the ticked case assets, until Add to Work Order is No.
    await update("ofs_caseasset", r3, { ofs_addtoworkorder: false });
    const wo2 = await newWorkOrder(d, { ...(await b("ofs_workorder", "ofs_servicerequest", c1)), ...(await b("ofs_workorder", "ofs_primaryincidenttype", d.incidentType)) });
    const inc2 = await incidentsOf(wo2);
    check("a second work order from the case gets the ticked case assets again, without one set to No since (BL22.6)",
      inc2.map((i) => [i.ofs_isprimary, i[lk("ofs_incidenttype")], i[lk("ofs_customerasset")]]).sort((a, b) => b[0] - a[0]), [[true, d.incidentType, assets[0]], [false, d.incidentType2, assets[1]]]);
    check("a case asset links to the incident it became last (BL22.6)", await linked(r1), inc2.find((i) => i.ofs_isprimary)?.ofs_workorderincidentid);
    check("the first work order keeps its incidents (BL22.6)", (await incidentsOf(wo1)).length, 3);
    await waitFor("template copy", async () => (await list("ofs_workorderservicetask", `_ofs_workorder_value eq ${wo2}`, "ofs_name")).length > 0);

    // A case without an incident type: the first row with one becomes the primary incident; a row without one is skipped.
    const c2 = await create("ofs_case", { ofs_title: "OFS TEST No type", ...(await b("ofs_case", "ofs_account", d.account)) });
    const r5 = await caseAsset(c2, assets[2]);
    const r6 = await caseAsset(c2, assets[1], await b("ofs_caseasset", "ofs_incidenttype", d.incidentType2));
    const wo3 = await newWorkOrder(d, await b("ofs_workorder", "ofs_servicerequest", c2));
    const inc3 = await incidentsOf(wo3);
    const w3 = await read("ofs_workorder", wo3, "_ofs_primaryincidenttype_value,_ofs_customerasset_value");
    check("without a primary incident type, the first row becomes the primary incident and fills the work order (BL22.6, BL03.4)",
      [inc3.length, inc3[0]?.ofs_isprimary, w3[lk("ofs_primaryincidenttype")], w3[lk("ofs_customerasset")]], [1, true, d.incidentType2, assets[1]]);
    check("a row with no incident type, on a case with none, is skipped (BL22.6)", [await linked(r5), !!(await linked(r6))], [null, true]);

    // Resolving and reopening (BL22.2); a new queue hands the case to the queue's owner (BL22.8).
    await update("ofs_case", c2, { statecode: 1, statuscode: CASE.ProblemSolved, ofs_resolution: "Seal replaced." });
    const resolved = (await read("ofs_case", c2, "ofs_resolvedon")).ofs_resolvedon;
    await update("ofs_case", c2, { statecode: 0, statuscode: CASE.InProgress });
    check("Resolved On is set when the case is resolved and cleared when it is reopened (BL22.2)", [!!resolved, (await read("ofs_case", c2, "ofs_resolvedon")).ofs_resolvedon ?? null], [true, null]);
    // The queue's automatic reply is a Contact email template (BL22.11), written here as the template editor stores one.
    const xsl = (inner) => `<?xml version="1.0" ?><xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0"><xsl:output method="text" indent="no"/><xsl:template match="/data">${inner}</xsl:template></xsl:stylesheet>`;
    const template = await create("template", { title: "OFS TEST Case received", templatetypecode: "contact", languagecode: 1033, ispersonal: false,
      subject: xsl("<![CDATA[We received your email]]>"), subjectpresentationxml: "<template><text><![CDATA[We received your email]]></text></template>",
      body: xsl(`<![CDATA[Dear ]]><xsl:choose><xsl:when test="contact/firstname"><xsl:value-of select="contact/firstname" /></xsl:when><xsl:otherwise><![CDATA[customer]]></xsl:otherwise></xsl:choose><![CDATA[, your case is {CaseNumber}.]]>`),
      presentationxml: "<template><text><![CDATA[Dear customer, your case is {CaseNumber}.]]></text></template>" });
    const queue = await create("queue", { name: "OFS TEST Support", ofs_createcases: true, ofs_sendautomaticresponse: true, ofs_responsetemplateid: template,
      ofs_replytoclosedcase: REPLY.Reopen, "ownerid@odata.bind": `/teams(${team})` });
    const otherQueue = await create("queue", { name: "OFS TEST Sales", ofs_createcases: false });
    await update("ofs_case", c2, await b("ofs_case", "ofs_queue", queue));
    const owner2 = await read("ofs_case", c2, "_ownerid_value");
    check("moving a case to a queue hands it to the queue's owner (BL22.8)", owner2[lk("ownerid")], team);
    const c4 = await create("ofs_case", { ofs_title: "OFS TEST Made with a queue", ...(await b("ofs_case", "ofs_queue", queue)), "ownerid@odata.bind": `/systemusers(${me})` });
    check("a case made by hand with a queue goes to the queue's owner too (BL22.8)", (await read("ofs_case", c4, "_ownerid_value"))[lk("ownerid")], team);
    // Cases in My Queues: also after someone in the team took the case.
    await post(`teams(${team})/teammembership_association/$ref`, { "@odata.id": `${API}/systemusers(${me})` });
    await update("ofs_case", c4, { "ownerid@odata.bind": `/systemusers(${me})` });
    const inMyQueues = (await get("savedqueries?$select=savedqueryid&$filter=returnedtypecode eq 'ofs_case' and name eq 'Cases in My Queues'")).value[0].savedqueryid;
    const mine = (await get(`ofs_cases?savedQuery=${inMyQueues}`)).value.map((r) => r.ofs_caseid);
    check("Cases in My Queues lists the cases on the team's queue, waiting or taken (BL22.8)", [mine.includes(c2), mine.includes(c4)], [true, true]);

    // Email to a queue (BL22.10–BL22.11), as server-side sync would add it.
    const contact = await create("contact", { firstname: "OFS TEST", lastname: "Customer", emailaddress1: "ofs.test.customer@example.com", ...(await b("contact", "parentcustomerid", d.account, "account")) });
    const set = await entitySet("email");
    const incoming = async (subject, to, from, extra = {}) => {
      const party = (mask, who) => who.contact ? { participationtypemask: mask, [`partyid_contact@odata.bind`]: `/contacts(${who.contact})` }
        : who.user ? { participationtypemask: mask, [`partyid_systemuser@odata.bind`]: `/systemusers(${who.user})` }
        : who.account ? { participationtypemask: mask, [`partyid_account@odata.bind`]: `/accounts(${who.account})` }
        : who.queue ? { participationtypemask: mask, [`partyid_queue@odata.bind`]: `/queues(${who.queue})` } : { participationtypemask: mask, addressused: who.address };
      return create("email", { subject, description: "<p>Hello,</p><p>the pump&nbsp;leaks again.</p>", directioncode: false, email_activity_parties: [party(1, from), party(2, to)], ...extra });
    };
    const processEmail = async (id) => post("ofs_ProcessCaseEmail", { EmailId: id });
    const e1 = await incoming("RE: Pump broken", { queue }, { contact });
    const p1 = await processEmail(e1);
    console.log(`    (${p1.Outcome})`);
    const newCase = p1.CaseId;
    if (newCase && newCase !== "00000000-0000-0000-0000-000000000000") created.push(["ofs_case", newCase]);
    const nc = await read("ofs_case", newCase, "ofs_title,ofs_description,ofs_caseorigincode,_ofs_queue_value,_ofs_contact_value,_ofs_account_value,_ownerid_value,ofs_ticketnumber");
    check("an email to a queue with Create Cases makes a case from the subject and text, origin Email (BL22.10)",
      [nc.ofs_title, nc.ofs_description, nc.ofs_caseorigincode, nc[lk("ofs_queue")], nc[lk("ofs_contact")], nc[lk("ofs_account")], nc[lk("ownerid")]],
      ["Pump broken", "Hello,\nthe pump leaks again.", CASE.Email, queue, contact, d.account, team]);
    check("the email is regarding the new case (BL22.10)", (await read("email", e1, "_regardingobjectid_value"))[lk("regardingobjectid")], newCase);
    const ack = await list("email", `_regardingobjectid_value eq ${newCase} and directioncode eq true`, "activityid,subject,description");
    check("the automatic reply is the queue's email template, filled in for the contact, written on the case for the flow to send (BL22.11)",
      [ack.length, ack[0]?.activityid, ack[0]?.subject, !!ack[0]?.description.includes(`Dear OFS TEST, your case is ${nc.ofs_ticketnumber}.`)],
      [1, p1.AcknowledgementId, `We received your email [${nc.ofs_ticketnumber}]`, true]);
    check("processing the same email again changes nothing (BL22.10)", (await processEmail(e1)).CaseId, newCase);

    // Last Email Received and Unread Email (BL22.18): the newest received email of the case, and whether someone has read it.
    const mailState = async (id) => { const r = await read("ofs_case", id, "ofs_lastemailreceived,ofs_unreademail"); return [r.ofs_lastemailreceived ?? null, r.ofs_unreademail]; };
    const arrived = async (id) => (await read("email", id, "createdon")).createdon;
    const markRead = async (id) => update("ofs_case", id, { ofs_unreademail: false });
    check("a new case from an email is unread, with the email's time as Last Email Received (BL22.18)", await mailState(newCase), [await arrived(e1), true]);
    await markRead(newCase);

    const e2 = await incoming(`Re: [${nc.ofs_ticketnumber}] more photos`, { queue }, { contact });
    const p2 = await processEmail(e2);
    check("an email with the case number in its subject joins that case (BL22.10)", [p2.CaseId, (await read("email", e2, "_regardingobjectid_value"))[lk("regardingobjectid")]], [newCase, newCase]);
    check("a further email makes the case unread again, with its own time (BL22.18)", await mailState(newCase), [await arrived(e2), true]);
    await markRead(newCase);
    // An older email linked by hand afterwards isn't the newest one, so the case stays read.
    const older = await incoming("Pump broken, photo", { queue }, { contact }, { overriddencreatedon: "2026-01-05T08:00:00Z", ...(await b("email", "regardingobjectid", newCase, "ofs_case")) });
    check("an older email linked to the case later changes neither (BL22.18)", [(await arrived(older)).slice(0, 10), ...(await mailState(newCase))], ["2026-01-05", await arrived(e2), false]);
    const e3 = await incoming("Automatic reply: Pump broken", { queue }, { contact }, { internetmessageheaders: JSON.stringify({ "Auto-Submitted": "auto-replied" }) });
    const p3 = await processEmail(e3);
    check("an automatic reply makes no case (BL22.10)", [p3.Outcome.startsWith("Skipped"), (await read("email", e3, "_regardingobjectid_value"))[lk("regardingobjectid")] ?? null], [true, null]);
    const e4 = await incoming("Price list please", { queue: otherQueue }, { contact });
    check("email to a queue without Create Cases is left alone (BL22.10)", (await processEmail(e4)).Outcome.startsWith("Skipped"), true);
    const e5 = await incoming("New customer", { queue }, { address: "ofs.test.unknown@example.com" });
    const p5 = await processEmail(e5);
    if (p5.CaseId && p5.CaseId !== "00000000-0000-0000-0000-000000000000") created.push(["ofs_case", p5.CaseId]);
    const unknown = await read("ofs_case", p5.CaseId, "_ofs_contact_value,_ofs_account_value");
    check("an unknown sender still makes a case, without contact or account (BL22.10)", [unknown[lk("ofs_contact")] ?? null, unknown[lk("ofs_account")] ?? null], [null, null]);

    // Replies to a closed case (BL22.15).
    const caseState = async (id) => { const r = await read("ofs_case", id, "statecode,statuscode,ofs_resolvedon"); return [r.statecode, r.statuscode, !!r.ofs_resolvedon]; };
    const regardingOf = async (id) => (await read("email", id, "_regardingobjectid_value"))[lk("regardingobjectid")] ?? null;
    const resolve = async (id) => update("ofs_case", id, { statecode: 1, statuscode: CASE.ProblemSolved, ofs_resolution: "Pump replaced." });
    await resolve(newCase);
    const e6 = await incoming(`RE: [${nc.ofs_ticketnumber}] still leaking`, { queue }, { contact });
    const p6 = await processEmail(e6);
    console.log(`    (${p6.Outcome})`);
    check("Reopen Case: a reply to a resolved case reopens it, In Progress, Resolved On cleared (BL22.15)",
      [p6.CaseId, await regardingOf(e6), ...(await caseState(newCase))], [newCase, newCase, 0, CASE.InProgress, false]);
    await resolve(newCase);
    await update("queue", queue, { ofs_resolvedsince: 60 });
    const e7 = await incoming(`RE: [${nc.ofs_ticketnumber}] thank you`, { queue }, { contact });
    await processEmail(e7);
    check("a reply sooner than Resolved Since after closing stays on the closed case (BL22.15)", [await regardingOf(e7), (await caseState(newCase))[0]], [newCase, 1]);
    const e8 = await incoming("Automatic reply: Pump broken", { queue }, { contact }, { internetmessageheaders: JSON.stringify({ "Auto-Submitted": "auto-replied" }),
      ...(await b("email", "regardingobjectid", newCase, "ofs_case")) });
    await update("queue", queue, { ofs_resolvedsince: null });
    await processEmail(e8);
    check("an automatic reply leaves a closed case closed (BL22.15)", [await regardingOf(e8), (await caseState(newCase))[0]], [newCase, 1]);

    await update("queue", queue, { ofs_replytoclosedcase: REPLY.NewCase });
    const thread = "6f1c3a2e-0b7d-4c55-9a1e-3d2b8c4e5f60";
    // As Dataverse links a reply to the email it answers: regarding the closed case, in the same conversation.
    const e9 = await incoming(`RE: [${nc.ofs_ticketnumber}] broken again`, { queue }, { contact }, { conversationtrackingid: thread, ...(await b("email", "regardingobjectid", newCase, "ofs_case")) });
    const p9 = await processEmail(e9);
    // It reached the closed case first and then moved to the new one: only the new case is unread.
    const [closedState, movedState] = [await mailState(newCase), await mailState(p9.CaseId)];
    check("an email that moves to a new case leaves the old case read, at the email before it (BL22.18)", [closedState, movedState], [[await arrived(e8), false], [await arrived(e9), true]]);
    console.log(`    (${p9.Outcome})`);
    const followUp = p9.CaseId;
    if (followUp && followUp !== newCase && followUp !== "00000000-0000-0000-0000-000000000000") created.push(["ofs_case", followUp]);
    const fu = await read("ofs_case", followUp, "ofs_title,statecode,ofs_ticketnumber");
    const fuAck = await list("email", `_regardingobjectid_value eq ${followUp} and directioncode eq true`, "subject");
    check("Create New Case: a reply to a closed case makes a new case without the old number, with its own automatic reply; the old case stays closed (BL22.15)",
      [followUp !== newCase, fu.ofs_title, fu.statecode, await regardingOf(e9), (await caseState(newCase))[0], fuAck[0]?.subject],
      [true, "broken again", 0, followUp, 1, `We received your email [${fu.ofs_ticketnumber}]`]);
    const e10 = await incoming(`RE: [${nc.ofs_ticketnumber}] and the valve`, { queue }, { contact }, { conversationtrackingid: thread, ...(await b("email", "regardingobjectid", newCase, "ofs_case")) });
    const p10 = await processEmail(e10);
    check("a later reply in the same thread joins that new case instead of making another (BL22.15)", [p10.CaseId, await regardingOf(e10)], [followUp, followUp]);
    await update("queue", queue, { ofs_replytoclosedcase: REPLY.Keep });
    const e11 = await incoming(`RE: [${nc.ofs_ticketnumber}] one more thing`, { queue }, { contact });
    await processEmail(e11);
    check("Keep on Closed Case: the reply stays on the closed case, which stays closed (BL22.15)", [await regardingOf(e11), (await caseState(newCase))[0]], [newCase, 1]);

    // ---------- Deeper checks of the automatic reply (BL22.11) and closed cases (BL22.15) ----------
    const NONE = "00000000-0000-0000-0000-000000000000";
    const keepCase = (id) => { if (id && id !== NONE && !created.some(([, x]) => x === id)) created.push(["ofs_case", id]); return id; };
    const repliesOn = async (caseId) => list("email", `_regardingobjectid_value eq ${caseId} and directioncode eq true`, "activityid,subject,description,statecode");
    const tpl = async (title, type, subject, inner) => create("template", { title, templatetypecode: type, languagecode: 1033, ispersonal: false,
      subject: xsl(`<![CDATA[${subject}]]>`), subjectpresentationxml: `<template><text><![CDATA[${subject}]]></text></template>`,
      body: xsl(inner), presentationxml: "<template><text><![CDATA[x]]></text></template>" });
    const accountName = (await read("account", d.account, "name")).name;
    const unresolvedAllowed = (await get("organizations?$select=allowunresolvedpartiesonemailsend")).value[0].allowunresolvedpartiesonemailsend === true;
    const tplAccount = await tpl("OFS TEST Account reply", "account", "Thanks from us", `<![CDATA[Hello ]]><xsl:value-of select="account/name" /><![CDATA[, case {CaseNumber}.]]>`);
    // A User template is filled in by Dataverse for the calling user, which in the plugin is the system: it suits text without user fields.
    const tplUser = await tpl("OFS TEST User reply", "systemuser", "Case {CaseNumber} received", `<![CDATA[The same text for everyone, case {CaseNumber}.]]>`);
    const tplNoSubject = await tpl("OFS TEST No subject", "contact", "", `<![CDATA[Got it: {CaseNumber}]]>`);
    const tplGone = await tpl("OFS TEST Deleted", "contact", "Gone", `<![CDATA[Gone]]>`);
    await del(`templates(${tplGone})`);
    const replies = await create("queue", { name: "OFS TEST Replies", ofs_createcases: true, ofs_sendautomaticresponse: false, ofs_replytoclosedcase: REPLY.Reopen, "ownerid@odata.bind": `/teams(${team})` });
    let n = 0;
    const newFrom = async (who, settings) => {
      if (settings) await update("queue", replies, settings);
      const id = await incoming(`Question ${++n}`, { queue: replies }, who);
      const r = await processEmail(id);
      keepCase(r.CaseId);
      const number = r.CaseId && r.CaseId !== NONE ? (await read("ofs_case", r.CaseId, "ofs_ticketnumber")).ofs_ticketnumber : null;
      return { ...r, number, replies: r.CaseId && r.CaseId !== NONE ? await repliesOn(r.CaseId) : [] };
    };
    let r = await newFrom({ contact }, { ofs_sendautomaticresponse: false, ofs_responsetemplateid: template });
    check("Send Automatic Response = No: a new case, and no automatic reply (BL22.11)", [r.AcknowledgementId, r.replies.length], [NONE, 0]);
    r = await newFrom({ contact }, { ofs_sendautomaticresponse: true, ofs_responsetemplateid: null });
    check("no template on the queue: the standard text with the case number, subject RE: original (BL22.11)",
      [r.replies.length, r.replies[0]?.subject, !!r.replies[0]?.description.includes(`registered it as case ${r.number}`)], [1, `RE: Question ${n} [${r.number}]`, true]);
    r = await newFrom({ contact }, { ofs_responsetemplateid: tplGone });
    check("a deleted template: the standard text, and the outcome says so (BL22.11)",
      [r.replies.length, !!r.replies[0]?.description.includes("registered it as case"), r.Outcome.includes("no longer exists")], [1, true, true]);
    r = await newFrom({ contact }, { ofs_responsetemplateid: "Case received" });
    check("a template name typed instead of an id: the standard text, and the outcome says so (BL22.11)",
      [r.replies.length, r.Outcome.includes("isn't a template's id")], [1, true]);
    r = await newFrom({ contact }, { ofs_responsetemplateid: tplAccount });
    check("an Account template is filled in from the case's account (BL22.11)",
      [r.replies[0]?.subject, !!r.replies[0]?.description.includes(`Hello ${accountName}, case ${r.number}.`)], [`Thanks from us [${r.number}]`, true]);
    r = await newFrom({ contact }, { ofs_responsetemplateid: tplUser });
    check("a User template is used as it is; {CaseNumber} in the subject isn't added twice (BL22.11, BL22.12)",
      [r.replies[0]?.subject, !!r.replies[0]?.description.includes(`The same text for everyone, case ${r.number}.`)], [`Case ${r.number} received`, true]);
    r = await newFrom({ contact }, { ofs_responsetemplateid: tplNoSubject });
    check("a template without a subject: RE: original subject (BL22.11)",
      [r.replies[0]?.subject, !!r.replies[0]?.description.includes(`Got it: ${r.number}`)], [`RE: Question ${n} [${r.number}]`, true]);
    r = await newFrom({ address: "ofs.test.stranger@example.com" }, { ofs_responsetemplateid: template });
    check(`an unknown sender and a Contact template: ${unresolvedAllowed ? "the standard text" : "no reply, since email to unknown addresses is off"} (BL22.11)`,
      [r.replies.length, unresolvedAllowed ? !!r.replies[0]?.description.includes("registered it as case") : r.Outcome.includes("isn't a known contact")], [unresolvedAllowed ? 1 : 0, true]);
    // As server-side sync links an address it knows to its record: here an account.
    const accountSender = await create("account", { name: "OFS TEST Mail Account", emailaddress1: "ofs.test.account@example.com" });
    r = await newFrom({ account: accountSender }, { ofs_responsetemplateid: template });
    const accountCase = await read("ofs_case", r.CaseId, "_ofs_account_value,_ofs_contact_value");
    check("an email from an account: the case gets the account; a Contact template can't be filled, so the standard text (BL22.10, BL22.11)",
      [accountCase[lk("ofs_account")] ?? null, accountCase[lk("ofs_contact")] ?? null, r.replies.length, !!r.replies[0]?.description.includes("registered it as case")], [accountSender, null, 1, true]);
    r = await newFrom({ account: accountSender }, { ofs_responsetemplateid: tplUser });
    check("a User template works for a sender who isn't a contact (BL22.11)", !!r.replies[0]?.description.includes(`The same text for everyone, case ${r.number}.`), true);

    // Closed cases, more ways.
    await update("queue", replies, { ofs_sendautomaticresponse: false, ofs_replytoclosedcase: REPLY.Reopen, ofs_resolvedsince: null });
    const c3 = await newFrom({ contact });
    await update("ofs_case", c3.CaseId, { statecode: 1, statuscode: CASE.Canceled });
    const e12 = await incoming(`RE: [${c3.number}] please come anyway`, { queue: replies }, { contact });
    await processEmail(e12);
    check("a reply to a canceled case reopens it too (BL22.15)", [await regardingOf(e12), ...(await caseState(c3.CaseId))], [c3.CaseId, 0, CASE.InProgress, false]);
    await update("ofs_case", c3.CaseId, { ofs_resolution: "Filter cleaned." });
    await resolve(c3.CaseId);
    await update("ofs_case", c3.CaseId, { ofs_resolution: "Filter cleaned." });
    const ownerBefore = (await read("ofs_case", c3.CaseId, "_ownerid_value"))[lk("ownerid")];
    await update("queue", replies, { ofs_resolvedsince: 60 });
    await update("ofs_case", c3.CaseId, { ofs_resolvedon: iso(Date.now() - 2 * 3600000) });
    const e13 = await incoming(`RE: [${c3.number}] it stopped again`, { queue: replies }, { contact });
    await processEmail(e13);
    const c3row = await read("ofs_case", c3.CaseId, "statecode,ofs_resolution,_ownerid_value");
    check("a reply after Resolved Since has passed reopens the case; the Resolution and the owner stay (BL22.15)",
      [c3row.statecode, c3row.ofs_resolution, c3row[lk("ownerid")]], [0, "Filter cleaned.", ownerBefore]);
    check("processing the reopening email again changes nothing (BL22.10)", [(await processEmail(e13)).CaseId, (await caseState(c3.CaseId))[0]], [c3.CaseId, 0]);

    await resolve(c3.CaseId);
    await update("queue", replies, { ofs_replytoclosedcase: REPLY.NewCase, ofs_resolvedsince: null, ofs_sendautomaticresponse: false });
    const e14 = await incoming(`RE: [${c3.number}] new problem`, { queue: replies }, { contact });
    const p14 = await processEmail(e14);
    keepCase(p14.CaseId);
    check("Create New Case with Send Automatic Response = No: a new case without a reply (BL22.15, BL22.11)",
      [p14.CaseId !== c3.CaseId, p14.AcknowledgementId, (await repliesOn(p14.CaseId)).length, (await caseState(c3.CaseId))[0]], [true, NONE, 0, 1]);
    check("processing that email again makes no third case (BL22.10)", (await processEmail(e14)).CaseId, p14.CaseId);
    const newNumber = (await read("ofs_case", p14.CaseId, "ofs_ticketnumber")).ofs_ticketnumber;
    const e15 = await incoming(`RE: [${c3.number}] [${newNumber}] photos`, { queue: replies }, { contact });
    check("a subject with an old and a new case number goes on the newer case (BL22.10)", (await processEmail(e15)).CaseId, p14.CaseId);
    const e16 = await incoming("Automatic reply: new problem", { queue: replies }, { contact }, { internetmessageheaders: JSON.stringify({ "Auto-Submitted": "auto-replied" }),
      ...(await b("email", "regardingobjectid", c3.CaseId, "ofs_case")) });
    const p16 = await processEmail(e16);
    check("an automatic reply to a closed case makes no new case (BL22.15)", [p16.CaseId, await regardingOf(e16), (await caseState(c3.CaseId))[0]], [c3.CaseId, c3.CaseId, 1]);
    const e17 = await incoming(`RE: [${c3.number}] to you directly`, { user: me }, { contact }, await b("email", "regardingobjectid", c3.CaseId, "ofs_case"));
    const p17 = await processEmail(e17);
    check("a reply to a closed case sent to a person, not a case queue, leaves the case closed (BL22.15)", [p17.CaseId, (await caseState(c3.CaseId))[0]], [c3.CaseId, 1]);
    const e18 = await incoming(`RE: [${c3.number}] to sales`, { queue: otherQueue }, { contact }, await b("email", "regardingobjectid", c3.CaseId, "ofs_case"));
    await processEmail(e18);
    check("a reply to a closed case sent to a queue without Create Cases leaves the case closed (BL22.15)", (await caseState(c3.CaseId))[0], 1);
    await update("queue", replies, { ofs_replytoclosedcase: REPLY.Keep, ofs_resolvedsince: 60 });
    await update("ofs_case", c3.CaseId, { ofs_resolvedon: iso(Date.now() - 2 * 3600000) });
    const e19 = await incoming(`RE: [${c3.number}] keep`, { queue: replies }, { contact });
    await processEmail(e19);
    check("Keep on Closed Case keeps the reply on the closed case after Resolved Since too (BL22.15)", [await regardingOf(e19), (await caseState(c3.CaseId))[0]], [c3.CaseId, 1]);

    // Email written on a case (BL22.12).
    const out = await create("email", { subject: "Your pump", directioncode: true, ...(await b("email", "regardingobjectid", newCase, "ofs_case")),
      email_activity_parties: [{ participationtypemask: 1, "partyid_systemuser@odata.bind": `/systemusers(${me})` }, { participationtypemask: 2, "partyid_contact@odata.bind": `/contacts(${contact})` }] });
    const outRow = await read("email", out, "subject");
    const from = (await list("activityparty", `_activityid_value eq ${out} and participationtypemask eq 1`, "_partyid_value"))[0];
    check("an email written on a case goes out from its queue with the case number in the subject (BL22.12)", [outRow.subject, from?.[lk("partyid")]], [`Your pump [${nc.ofs_ticketnumber}]`, queue]);
    // Reply All, as Dataverse makes it: from the queue, to the customer and the queue. The queue's address without a record counts too.
    await update("queue", queue, { emailaddress: "ofs.test.support@example.com" });
    const party = (mask, who, id) => ({ participationtypemask: mask, [`partyid_${who}@odata.bind`]: `/${who}s(${id})` });
    const recipients = async (id) => (await list("activityparty", `_activityid_value eq ${id} and (participationtypemask eq 2 or participationtypemask eq 3)`, "_partyid_value,participationtypemask"))
      .map((p) => [p.participationtypemask, p[lk("partyid")]]);
    const replyAll = await create("email", { subject: "RE: Your pump", directioncode: true, ...(await b("email", "regardingobjectid", newCase, "ofs_case")),
      email_activity_parties: [party(1, "queue", queue), party(2, "contact", contact), party(2, "queue", queue), party(3, "queue", otherQueue)] });
    check("a reply to all leaves the sending queue out of its recipients and keeps the others (BL22.12)",
      (await recipients(replyAll)).sort((x, y) => x[0] - y[0]), [[2, contact], [3, otherQueue]]);
    const answersOwn = await create("email", { subject: "RE: Your pump", directioncode: true, ...(await b("email", "regardingobjectid", newCase, "ofs_case")),
      ...(await b("email", "parentactivityid", out, "email")), email_activity_parties: [party(1, "queue", queue), party(2, "queue", queue)] });
    check("a reply to the queue's own email goes to the people that email was sent to (BL22.12)", await recipients(answersOwn), [[2, contact]]);

    // Email the queue's own mailbox sent to itself, such as Exchange's test message or the queue in copy of its own email.
    const before = await mailState(newCase);
    const own1 = await incoming("Mailbox test message", { queue }, { queue });
    const own2 = await incoming("Mailbox test message", { queue }, { address: "OFS.test.support@example.com" });
    const own3 = await incoming(`Your pump [${nc.ofs_ticketnumber}]`, { queue }, { queue }, await b("email", "regardingobjectid", newCase, "ofs_case"));
    const outcomes = [];
    for (const id of [own1, own2, own3]) outcomes.push((await processEmail(id)).Outcome);
    check("email from the queue's own mailbox makes no case (BL22.10)", [outcomes.every((o) => o.startsWith("Skipped: sent by the queue's own")), await regardingOf(own1), await regardingOf(own2)], [true, null, null]);
    check("nor does it reopen a case or make it unread, and neither does an email that was sent (BL22.10, BL22.18)", [(await caseState(newCase))[0], ...(await mailState(newCase))], [1, ...before]);
  },
};

// ---------------- Cleanup ----------------
async function cleanup() {
  log("Removing test records…");
  // Delete newest first; retry rounds handle restrict rules between test records.
  let remaining = [...created].reverse();
  const allWorkOrders = created.filter(([t]) => t === "ofs_workorder").map(([, id]) => id);
  for (const wo of allWorkOrders) {
    for (const table of ["ofs_bookableresourcebooking", "ofs_workorderproduct", "ofs_workorderservice", "ofs_workorderservicetask", "ofs_workorderincident", "ofs_invoice", "ofs_resourcerequirement"]) {
      const set = await entitySet(table);
      for (const row of await getAll(`${set}?$select=${table}id&$filter=_ofs_workorder_value eq ${wo}`)) remaining.unshift([table, row[`${table}id`]]);
    }
  }
  for (let round = 0; round < 6 && remaining.length; round++) {
    const next = [];
    for (const [table, id] of remaining) {
      try { await del(`${await entitySet(table)}(${id})`); }
      catch (e) { if (e.status !== 404) next.push([table, id]); }
    }
    remaining = next;
  }
  if (remaining.length) console.log(`  ${remaining.length} test record(s) could not be removed:`, remaining.slice(0, 5));
}

try {
  const data = await setup();
  for (const [name, fn] of Object.entries(SCENARIOS)) {
    if (only.length && !only.includes(name)) continue;
    try { await fn(data); }
    catch (e) { failed++; failures.push(`${name}: ${e.message}`); console.log(`  ✗ ${name} stopped: ${e.message}`); }
  }
} finally {
  if (!keep) await cleanup();
  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failures.length) console.log("Failed:\n - " + failures.join("\n - "));
  process.exitCode = failed ? 1 : 0;
}
