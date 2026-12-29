// Demo data for flexible planning (D52, BL21): customers around Aarhus and Vejle, two depots, and
// work in every state the board and My work show: visits done, in progress and coming up (some of
// them planned by the technician), jobs assigned with a due window, jobs open for pickup and jobs
// still to plan. Me (demo technician), the signed-in user's resource, gets a share of each.
//
// Dates follow each resource's own work hours (templates, rotations and closures) from the day the
// script runs, so it suits any day. Work orders are matched by their summary: running it again adds
// only what is missing. It switches on Calculate Travel and Assigned Jobs and Pickup in Field Service
// Settings and gives the technicians a depot to start from. Development and test environments only.
//
// Run after data/demo.mjs: node data/demo-planning.mjs

import { get, post, patch, bind, entitySet, q, log } from "../lib/dataverse.mjs";
import { OPTION_PREFIX as P } from "../schema/model.mjs";

const b = (table, lookup, id) => bind(table, lookup, id);
const one = async (path) => (await get(path)).value[0];
const idColumn = (table) => (table === "account" ? "accountid" : table === "contact" ? "contactid" : `${table}id`);
async function ensure(table, nameColumn, body) {
  const set = await entitySet(table);
  const found = await one(`${set}?$select=${idColumn(table)}&$filter=${nameColumn} eq ${q(body[nameColumn])}`);
  if (found) return found[idColumn(table)];
  log("created", table, body[nameColumn]);
  return (await post(set, body)).entityId;
}
const named = async (table, name) => {
  const id = (await one(`${await entitySet(table)}?$select=${idColumn(table)}&$filter=ofs_name eq ${q(name)}`))?.[idColumn(table)];
  if (!id) throw new Error(`${table} "${name}" not found: run data/demo.mjs first.`);
  return id;
};

// ---------- Time: the resources' zone and their working days ----------

const TZ = "Europe/Copenhagen"; // time zone 105, Romance Standard Time, as the demo resources
const DAY = 86400000;
const now = Date.now();
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now); // YYYY-MM-DD
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const offset = (date) => {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "longOffset" }).formatToParts(new Date(`${date}T12:00:00Z`)).find((p) => p.type === "timeZoneName").value;
  const m = /GMT([+-])(\d\d):(\d\d)/.exec(name);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
};
/** A local date and minute of the day, as an instant. */
const instant = (date, minutes) => new Date(Date.parse(`${date}T00:00:00Z`) + (minutes - offset(date)) * 60000).toISOString();

const templates = new Map();
async function template(id) {
  if (templates.has(id)) return templates.get(id);
  const t = await get(`ofs_workhourtemplates(${id})?$select=ofs_repeateverydays,ofs_cyclestart,_ofs_businessclosurecalendar_value`);
  const rules = (await get(`ofs_calendarrules?$select=ofs_startday,ofs_endday,ofs_starttime,ofs_endtime&$filter=statecode eq 0 and _ofs_workhourtemplate_value eq ${id}`)).value;
  const closed = new Set();
  if (t._ofs_businessclosurecalendar_value) {
    const closures = (await get(`ofs_businessclosures?$select=ofs_starttime,ofs_endtime&$filter=statecode eq 0 and _ofs_businessclosurecalendar_value eq ${t._ofs_businessclosurecalendar_value}`)).value;
    for (const c of closures) for (let d = c.ofs_starttime.slice(0, 10); d < c.ofs_endtime.slice(0, 10); d = addDays(d, 1)) closed.add(d);
  }
  const value = { repeat: t.ofs_repeateverydays || 7, start: t.ofs_cyclestart, rules, closed };
  templates.set(id, value);
  return value;
}

async function resource(name) {
  const id = await named("ofs_bookableresource", name);
  const hours = (await get(`ofs_workhourassignments?$select=ofs_startdate,_ofs_workhourtemplate_value&$filter=statecode eq 0 and _ofs_resource_value eq ${id}`)).value
    .sort((x, y) => x.ofs_startdate.localeCompare(y.ofs_startdate));
  return { id, name, hours };
}

/** The working time of a resource on a local date, as [first minute, last minute], or null. */
async function workday(res, date) {
  const a = res.hours.filter((x) => x.ofs_startdate <= date).at(-1);
  if (!a) return null;
  const t = await template(a._ofs_workhourtemplate_value);
  if (t.closed.has(date)) return null;
  const n = Math.round((Date.parse(date) - Date.parse(t.start)) / DAY);
  const day = (((n % t.repeat) + t.repeat) % t.repeat) + 1;
  const rules = t.rules.filter((r) => day >= r.ofs_startday && day <= (r.ofs_endday ?? r.ofs_startday));
  return rules.length ? [Math.min(...rules.map((r) => r.ofs_starttime - P)), Math.max(...rules.map((r) => r.ofs_endtime - P))] : null;
}

/** The n-th working day of a resource, counting today as 0 when they work today. */
async function nthDay(res, n) {
  let seen = -1;
  for (let i = 0, d = today; i < 90; i++, d = addDays(d, 1)) if (await workday(res, d) && ++seen === n) return d;
  throw new Error(`${res.name} has no working day ${n} in the next 90 days.`);
}

/** A visit of some minutes on a resource's n-th working day, from a local time, kept inside their working time. */
async function slot(res, n, from, minutes) {
  const date = await nthDay(res, n);
  const [first, last] = await workday(res, date);
  const start = Math.max(first, Math.min(from, last - minutes));
  return { date, start: instant(date, start), end: instant(date, start + minutes) };
}

// ---------- Places: customers, depots and who covers what ----------

const repair = await named("ofs_workordertype", "Repair");
const inspection = await named("ofs_workordertype", "Inspection");
const urgent = await named("ofs_priority", "Urgent");
const low = await named("ofs_priority", "Low");
const pumpLeaking = await named("ofs_incidenttype", "Pump leaking");
const liftInspection = await named("ofs_incidenttype", "Annual lift inspection");
const pumpCert = await named("ofs_characteristic", "Pump service certificate");
const liftSkill = await named("ofs_characteristic", "Lift inspection");
const craneSkill = await named("ofs_characteristic", "Crane operator");
const aarhus = (await one("territories?$select=territoryid&$filter=name eq 'Aarhus'")).territoryid;
const vejle = (await one("territories?$select=territoryid&$filter=name eq 'Vejle'")).territoryid;

// Postal codes put work orders in a territory (BL18.3): the Aarhus area and the Vejle area.
for (const [code, territory] of [["8260", aarhus], ["8660", aarhus], ["8900", aarhus], ["6000", vejle], ["7000", vejle], ["8700", vejle]]) {
  await ensure("ofs_postalcode", "ofs_name", { ofs_name: code, ofs_country: "Denmark", ...(await bind("ofs_postalcode", "ofs_serviceterritory", territory, "territory")) });
}

const customer = (name, line1, postalcode, city, lat, lon) => ensure("account", "name", {
  name, address1_line1: line1, address1_postalcode: postalcode, address1_city: city, address1_country: "Denmark", address1_latitude: lat, address1_longitude: lon });
const C = {
  // Aarhus area
  nordic: (await one(`accounts?$select=accountid&$filter=name eq 'Nordic Pumps A/S'`)).accountid,
  harbour: await customer("Harbour Cold Storage ApS", "Havnegade 30", "8000", "Aarhus C", 56.15476, 10.21227),
  dairy: await customer("Lakeside Dairy A/S", "Søvej 5", "8600", "Silkeborg", 56.17036, 9.54781),
  school: await customer("Green Valley School", "Skolevej 3", "8660", "Skanderborg", 56.02722, 9.88771),
  flats: await customer("Riverside Apartments", "Toldbodgade 9", "8900", "Randers", 56.46176, 10.04889),
  garage: await customer("Viby Auto Service ApS", "Skanderborgvej 150", "8260", "Viby J", 56.13234, 10.16808),
  // Vejle area
  lifts: (await one(`accounts?$select=accountid,address1_latitude&$filter=name eq 'City Lifts ApS'`)),
  hotel: await customer("Fjord Hotel Vejle", "Strandvejen 8", "7100", "Vejle", 55.70694, 9.59255),
  bakery: await customer("Baltic Bakery ApS", "Jernbanegade 12", "6000", "Kolding", 55.49008, 9.47485),
  clinic: await customer("Westside Clinic", "Prinsessegade 20", "7000", "Fredericia", 55.5649, 9.75764),
  hall: await customer("Horsens Sports Hall", "Langmarksvej 50", "8700", "Horsens", 55.87032, 9.85945),
};
// City Lifts (data/demo.mjs) has an address without coordinates: give it its place.
if (C.lifts.address1_latitude == null) { await patch(`accounts(${C.lifts.accountid})`, { address1_latitude: 55.7118, address1_longitude: 9.5365 }); log("City Lifts ApS has coordinates"); }
C.lifts = C.lifts.accountid;

const depot = (ofs_name, ofs_address1, ofs_postalcode, ofs_city, ofs_latitude, ofs_longitude) => ensure("ofs_organizationalunit", "ofs_name", {
  ofs_name, ofs_address1, ofs_postalcode, ofs_city, ofs_country: "Denmark", ofs_latitude, ofs_longitude });
const aarhusDepot = await depot("Aarhus depot", "Skanderborgvej 200", "8260", "Viby J", 56.12695, 10.15989);
const vejleDepot = await depot("Vejle depot", "Vestre Engvej 20", "7100", "Vejle", 55.70754, 9.51953);

const R = {
  anna: await resource("Anna Berg"), ben: await resource("Ben Holm"), robert: await resource("Robert K"), steve: await resource("Steve Gaard"),
  mette: await resource("Mette Hansen"), me: await resource("Me (demo technician)"), crane: await resource("Crane"),
};
// Where each technician starts and ends the day (BL21.11): their depot.
for (const [r, unit] of [[R.anna, aarhusDepot], [R.ben, aarhusDepot], [R.robert, aarhusDepot], [R.steve, aarhusDepot], [R.mette, vejleDepot], [R.me, vejleDepot]]) {
  const cur = await get(`ofs_bookableresources(${r.id})?$select=ofs_startlocation,_ofs_organizationalunit_value`);
  if (cur.ofs_startlocation === P + 1 && cur._ofs_organizationalunit_value) continue;
  await patch(`ofs_bookableresources(${r.id})`, { ofs_startlocation: P + 1, ofs_endlocation: P + 1, ...(await b("ofs_bookableresource", "ofs_organizationalunit", unit)) });
  log(r.name, "starts at", unit === aarhusDepot ? "Aarhus depot" : "Vejle depot");
}
// Who covers which area (data/demo.mjs has Anna and Ben in Aarhus, Ben and Me in Vejle).
for (const [label, r, territory] of [["Robert K – Aarhus", R.robert, aarhus], ["Steve Gaard – Aarhus", R.steve, aarhus], ["Mette Hansen – Vejle", R.mette, vejle]]) {
  await ensure("ofs_resourceterritory", "ofs_name", { ofs_name: label, ...(await b("ofs_resourceterritory", "ofs_resource", r.id)), ...(await bind("ofs_resourceterritory", "ofs_territory", territory, "territory")) });
}
// Skills: Me and Ben inspect lifts; Ben also has the pump certificate (Anna has it from data/demo.mjs).
for (const [r, c] of [[R.me, liftSkill], [R.ben, liftSkill], [R.ben, pumpCert]]) {
  const has = await one(`ofs_bookableresourcecharacteristics?$select=ofs_bookableresourcecharacteristicid&$filter=statecode eq 0 and _ofs_resource_value eq ${r.id} and _ofs_characteristic_value eq ${c}`);
  if (!has) { await post("ofs_bookableresourcecharacteristics", { ...(await b("ofs_bookableresourcecharacteristic", "ofs_resource", r.id)), ...(await b("ofs_bookableresourcecharacteristic", "ofs_characteristic", c)) }); log(r.name, "has a new characteristic"); }
}
// Horsens Sports Hall doesn't want Me (Restricted, BL21.5).
await ensure("ofs_requirementresourcepreference", "ofs_name", { ofs_name: "Horsens Sports Hall – Me (Restricted)", ofs_preferencetype: P + 1,
  ...(await b("ofs_requirementresourcepreference", "ofs_bookableresource", R.me.id)), ...(await b("ofs_requirementresourcepreference", "ofs_account", C.hall)) });

// The demo needs travel, and assigned jobs and pickup (BL21.14), which a new install has off.
const settings = await one("ofs_fieldservicesettings?$select=ofs_fieldservicesettingid,ofs_calculatetravel,ofs_assignedjobsandpickup&$filter=statecode eq 0&$orderby=createdon asc");
const turnOn = settings ? Object.fromEntries(["ofs_calculatetravel", "ofs_assignedjobsandpickup"].filter((c) => settings[c] !== true).map((c) => [c, true])) : {};
if (Object.keys(turnOn).length) { await patch(`ofs_fieldservicesettings(${settings.ofs_fieldservicesettingid})`, turnOn); log("Calculate Travel and Assigned Jobs and Pickup are on"); }

// ---------- The work ----------

const statuses = (await get("ofs_bookingstatuses?$select=ofs_bookingstatusid,ofs_name&$filter=statecode eq 0")).value;
const status = (name) => statuses.find((s) => s.ofs_name === name)?.ofs_bookingstatusid;
const byClock = (start, end) => (Date.parse(end) <= now ? "Completed" : Date.parse(start) <= now ? "In Progress" : "Scheduled");
const charName = new Map();
for (const c of (await get("ofs_characteristics?$select=ofs_characteristicid,ofs_name")).value) charName.set(c.ofs_characteristicid, c.ofs_name);
const accounts = new Map();
const address = async (account) => {
  if (!accounts.has(account)) {
    const a = await get(`accounts(${account})?$select=address1_line1,address1_city,address1_postalcode,address1_country,address1_latitude,address1_longitude`);
    accounts.set(account, { ofs_address1: a.address1_line1, ofs_city: a.address1_city, ofs_postalcode: a.address1_postalcode, ofs_country: a.address1_country,
      ofs_latitude: a.address1_latitude, ofs_longitude: a.address1_longitude });
  }
  return accounts.get(account);
};

let made = 0;
/**
 * One job: a work order at a customer's address, its requirement's minutes and dates, and then
 * either visits, an assignment, Open for Pickup, or nothing (to plan).
 */
async function job(summary, spec) {
  if (await one(`ofs_workorders?$select=ofs_workorderid&$filter=ofs_workordersummary eq ${q(summary)}`)) return;
  // The address as the work order form copies it from the service account (BL02.3); its postal code gives the territory.
  const body = { ofs_workordersummary: summary, ...(await address(spec.customer)),
    ...(await b("ofs_workorder", "ofs_workordertype", spec.type ?? repair)), ...(await b("ofs_workorder", "ofs_serviceaccount", spec.customer)) };
  if (spec.incident) Object.assign(body, await b("ofs_workorder", "ofs_primaryincidenttype", spec.incident));
  if (spec.priority) Object.assign(body, await b("ofs_workorder", "ofs_priority", spec.priority));
  const wo = (await post("ofs_workorders", body)).entityId;
  const req = (await one(`ofs_resourcerequirements?$select=ofs_resourcerequirementid&$filter=_ofs_workorder_value eq ${wo} and ofs_isprimary eq true`)).ofs_resourcerequirementid;
  for (const c of spec.needs ?? []) {
    if (await one(`ofs_requirementcharacteristics?$select=ofs_requirementcharacteristicid&$filter=_ofs_resourcerequirement_value eq ${req} and _ofs_characteristic_value eq ${c}`)) continue;
    await post("ofs_requirementcharacteristics", { ofs_name: charName.get(c), ...(await b("ofs_requirementcharacteristic", "ofs_resourcerequirement", req)), ...(await b("ofs_requirementcharacteristic", "ofs_characteristic", c)) });
  }
  const visits = spec.visits ?? [];
  const from = spec.from ?? (visits.length ? visits[0].slot.date : today);
  const to = spec.to ?? (visits.length ? addDays(visits.at(-1).slot.date, 2) : addDays(today, 14));
  const update = { ofs_duration: spec.minutes, ofs_fromdate: from, ofs_todate: to };
  if (spec.assign) Object.assign(update, await b("ofs_resourcerequirement", "ofs_assignedto", spec.assign.id));
  if (spec.pickup) update.ofs_openforpickup = true;
  await patch(`ofs_resourcerequirements(${req})`, update);
  // Assigned On says when the job was given (BL21.2): older assignments aren't New any more.
  if (spec.assign && spec.assignedDaysAgo) await patch(`ofs_resourcerequirements(${req})`, { ofs_assignedon: new Date(now - spec.assignedDaysAgo * DAY).toISOString() });
  for (const v of visits) {
    for (const who of [v.who, ...(v.with ?? [])]) {
      await post("ofs_bookableresourcebookings", { ofs_starttime: v.slot.start, ofs_endtime: v.slot.end, ofs_plannedby: v.byTechnician ? P + 1 : P,
        ...(await b("ofs_bookableresourcebooking", "ofs_resourcerequirement", req)), ...(await b("ofs_bookableresourcebooking", "ofs_resource", who.id)),
        ...(await b("ofs_bookableresourcebooking", "ofs_bookingstatus", status(byClock(v.slot.start, v.slot.end)))) });
    }
  }
  made++;
  const what = visits.length ? `visit: ${visits.map((v) => `${v.who.name} ${v.slot.date}`).join(", ")}` : spec.assign ? `assigned to ${spec.assign.name}` : spec.pickup ? "open for pickup" : "to plan";
  log("job", summary, "·", what);
}
const visit = async (who, n, from, minutes, extra = {}) => ({ who, slot: await slot(who, n, from, minutes), ...extra });
const H = (h, m = 0) => h * 60 + m;
const days = (from, to) => ({ from: addDays(today, from), to: addDays(today, to) });

// Fixed visits (BL21.1). Those earlier today are Completed or In Progress by the clock.
await job("Compressor alarm in cold room 2.", { customer: C.harbour, minutes: 90, visits: [await visit(R.anna, 0, H(7), 90)] });
await job("Pump P-2 is leaking at the shaft.", { customer: C.dairy, incident: pumpLeaking, minutes: 120, visits: [await visit(R.anna, 0, H(13), 120)] });
await job("Heating in the workshop doesn't start.", { customer: C.garage, minutes: 90, visits: [await visit(R.anna, 1, H(8), 90)] });
await job("Quarterly service of pump P-101.", { customer: C.nordic, type: inspection, minutes: 120, visits: [await visit(R.ben, 0, H(8), 120)] });
await job("Change the ventilation filters in hall A.", { customer: C.hall, type: inspection, minutes: 180, visits: [await visit(R.ben, 3, H(9), 180)] });
await job("Boiler service before the holidays.", { customer: C.school, type: inspection, minutes: 120, visits: [await visit(R.robert, 1, H(8), 120)] });
await job("Hot water tank thermostat is faulty.", { customer: C.flats, minutes: 120, visits: [await visit(R.robert, 2, H(10), 120)] });
const roof = await slot(R.steve, 3, H(9), 240);
await job("Lift the new air handling unit onto the roof.", { customer: C.flats, minutes: 240, needs: [craneSkill], visits: [{ who: R.steve, with: [R.crane], slot: roof }] });
await job("Boiler pressure drops at night.", { customer: C.hotel, minutes: 120, visits: [await visit(R.mette, 1, H(8), 120)] });
await job("Check the air handling unit in the X-ray wing.", { customer: C.clinic, type: inspection, minutes: 120, visits: [await visit(R.mette, 2, H(13), 120, { byTechnician: true })] });
// Me: two done this morning, one tomorrow, and one they planned themselves.
await job("Check the door closers at the main entrance.", { customer: C.hotel, type: inspection, minutes: 60, visits: [await visit(R.me, 0, H(8), 60)] });
await job("Test the emergency phone in lift 2.", { customer: C.lifts, minutes: 60, needs: [liftSkill], visits: [await visit(R.me, 0, H(10), 60)] });
await job("Yearly inspection of the bed lift.", { customer: C.clinic, type: inspection, incident: liftInspection, minutes: 90, needs: [liftSkill], visits: [await visit(R.me, 1, H(8), 90)] });
await job("Clean the oven hood fan.", { customer: C.bakery, minutes: 120, visits: [await visit(R.me, 3, H(13), 120, { byTechnician: true })] });

// Assigned jobs (BL21.2): a technician and a due window, no time yet.
await job("Yearly lift safety check of lift B.", { customer: C.lifts, type: inspection, incident: liftInspection, minutes: 60, needs: [liftSkill], assign: R.me, assignedDaysAgo: 7, ...days(0, 6) });
await job("Annual ventilation service of the bakery.", { customer: C.bakery, type: inspection, minutes: 120, assign: R.me, assignedDaysAgo: 7, ...days(0, 11) });
await job("Replace the emergency light batteries.", { customer: C.clinic, minutes: 60, assign: R.me, assignedDaysAgo: 2, ...days(0, 3) });
await job("Lift door sensor fault in the hotel lift.", { customer: C.hotel, minutes: 90, needs: [liftSkill], assign: R.me, ...days(0, 14) }); // assigned now: New
await job("Service the cooling water pump.", { customer: C.dairy, minutes: 180, needs: [pumpCert], assign: R.anna, assignedDaysAgo: 3, ...days(0, 5) });
await job("Yearly pump inspection in the machine room.", { customer: C.harbour, type: inspection, minutes: 240, assign: R.anna, assignedDaysAgo: 4, ...days(0, 1) });
await job("Replace the bearing on pump P-101.", { customer: C.nordic, minutes: 120, needs: [pumpCert], assign: R.ben, assignedDaysAgo: 8, ...days(-7, -1) }); // overdue
await job("Monthly lift service of lift 1.", { customer: C.lifts, type: inspection, minutes: 90, needs: [liftSkill], assign: R.ben, assignedDaysAgo: 1, ...days(0, 7) });
await job("Service the air compressor.", { customer: C.garage, type: inspection, minutes: 120, assign: R.robert, assignedDaysAgo: 5, ...days(0, 5) });
await job("Replace the radiator valves in the clubhouse.", { customer: C.hall, minutes: 180, assign: R.mette, assignedDaysAgo: 2, ...days(0, 6) });

// Open for pickup (BL21.4, BL21.5). Me may take the first two. The others show why not:
// Aarhus area, Restricted for Me, and a pump certificate only Ben has in the Vejle area.
await job("Replace the shower mixers in rooms 101–104.", { customer: C.hotel, minutes: 180, pickup: true, ...days(0, 8) });
await job("Replace a leaking valve in the boiler room.", { customer: C.bakery, minutes: 90, pickup: true, ...days(0, 10) });
await job("Check the door heaters on the freezer doors.", { customer: C.harbour, type: inspection, minutes: 60, pickup: true, ...days(0, 5) });
await job("The ventilation in the changing rooms is noisy.", { customer: C.hall, minutes: 120, pickup: true, ...days(0, 7) });
await job("The pool circulation pump is leaking.", { customer: C.hotel, incident: pumpLeaking, minutes: 90, needs: [pumpCert], pickup: true, ...days(0, 4) });

// To plan (BL21.3): no one yet.
await job("Pump P-102 is leaking badly.", { customer: C.nordic, incident: pumpLeaking, priority: urgent, minutes: 120, ...days(0, 2) });
await job("Lift 1 is stuck between floors.", { customer: C.lifts, priority: urgent, minutes: 60, needs: [liftSkill], ...days(0, 1) });
await job("Annual fire damper test.", { customer: C.school, type: inspection, priority: low, minutes: 120, ...days(0, 21) });
await job("Inspect the cooling tower.", { customer: C.dairy, type: inspection, minutes: 120, ...days(0, 14) });

log(made ? `Flexible planning demo ready: ${made} job(s) added.` : "Flexible planning demo already there.");
