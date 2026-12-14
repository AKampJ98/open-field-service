// Board performance data: creates a tagged volume of resources, work orders and bookings, or removes it.
// Every record it makes is named or summarized "PERF TEST", and remove deletes only those.
//
// Run:
//   node tests/perf-data.mjs create [resources=50] [days=10] [perDay=3] [open=300]
//   node tests/perf-data.mjs remove
//
// create makes `resources` Generic resources with the "Standard week DK" work hours (or the first
// template), one work order per booking plus `open` unbooked ones, and `perDay` bookings per resource
// on each of the next `days` weekdays (08:00–10:00, 10:30–12:30, 13:00–15:00 Copenhagen time).
// In an environment with no active account or work order type, it makes a tagged one of each.
// The plugins run as for any save, so creating takes a few minutes. Then open the schedule board and
// measure; architecture/08-build-plan/test-results.md says how the dev run was measured.

import { get, post, del, getAll, bind, log } from "../lib/dataverse.mjs";
import { OPTION_PREFIX as P } from "../schema/model.mjs";

const TAG = "PERF TEST";
const ZONE = "Europe/Copenhagen";
const [cmd = "create", ...args] = process.argv.slice(2);
const [RESOURCES = 50, DAYS = 10, PER_DAY = 3, OPEN = 300] = args.map(Number);
const SLOTS = [[8, 0, 10, 0], [10, 30, 12, 30], [13, 0, 15, 0]].slice(0, PER_DAY);

/** Runs `fn` over `items`, `width` at a time. */
async function pool(items, width, fn) {
  const out = new Array(items.length);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: width }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
      if (++done % 250 === 0) log(`  ${done} of ${items.length}`);
    }
  }));
  return out;
}

/** A wall-clock time in ZONE as an ISO instant. */
function at(day, h, m) {
  const guess = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), h, m);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const shown = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess - (shown - guess)).toISOString();
}

function weekdays(count) {
  const out = [];
  for (let t = new Date(); out.length < count; t = new Date(t.getTime() + 86400000)) {
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(t);
    const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(d);
  }
  return out;
}

async function create() {
  const started = Date.now();
  const template = (await get(`ofs_workhourtemplates?$select=ofs_workhourtemplateid&$filter=ofs_name eq 'Standard week DK'`)).value[0]
    ?? (await get(`ofs_workhourtemplates?$select=ofs_workhourtemplateid&$top=1`)).value[0];
  if (!template) throw new Error("Needs a work hour template: run data/seed.mjs first.");
  // A clean install has no customers or work order types: make tagged ones, which remove deletes.
  let accounts = (await get(`accounts?$select=accountid&$filter=statecode eq 0&$top=5`)).value.map((a) => a.accountid);
  if (!accounts.length) accounts = [(await post("accounts", { name: `${TAG} Customer` })).entityId];
  const woType = (await get(`ofs_workordertypes?$select=ofs_workordertypeid&$filter=statecode eq 0&$top=1`)).value[0]?.ofs_workordertypeid
    ?? (await post("ofs_workordertypes", { ofs_name: `${TAG} Repair` })).entityId;

  // Resumable: rows already made by an earlier run are kept and only the missing ones are added.
  const existing = new Map((await getAll(`ofs_bookableresources?$select=ofs_bookableresourceid,ofs_name&$filter=startswith(ofs_name,'${TAG}')`)).map((r) => [r.ofs_name, r.ofs_bookableresourceid]));
  log(`Creating ${RESOURCES} resources (${existing.size} already there)…`);
  const resources = await pool([...Array(RESOURCES).keys()], 8, async (i) => {
    const name = `${TAG} Tech ${String(i + 1).padStart(2, "0")}`;
    if (existing.has(name)) return existing.get(name);
    const id = (await post("ofs_bookableresources", { ofs_name: name, ofs_resourcetype: P, ofs_timezone: 105 })).entityId;
    await post("ofs_workhourassignments", { ofs_startdate: "2026-01-05", ...(await bind("ofs_workhourassignment", "ofs_resource", id)), ...(await bind("ofs_workhourassignment", "ofs_workhourtemplate", template.ofs_workhourtemplateid)) });
    return id;
  });

  const days = weekdays(DAYS);
  const slots = [];
  for (const r of resources) for (const d of days) for (const [h1, m1, h2, m2] of SLOTS) slots.push({ r, start: at(d, h1, m1), end: at(d, h2, m2) });
  const total = slots.length + OPEN;
  const made = new Map((await taggedWorkOrders()).map((w) => [w.ofs_workordersummary, w.ofs_workorderid]));
  log(`Creating ${total} work orders (${slots.length} to book, ${OPEN} open; ${made.size} already there)…`);
  const accountBind = await Promise.all(accounts.map((a) => bind("ofs_workorder", "ofs_serviceaccount", a)));
  const typeBind = await bind("ofs_workorder", "ofs_workordertype", woType);
  const workOrders = await pool([...Array(total).keys()], 10, async (i) => {
    const summary = `${TAG} ${i + 1}`;
    return made.get(summary) ?? (await post("ofs_workorders", { ofs_workordersummary: summary, ...accountBind[i % accountBind.length], ...typeBind })).entityId;
  });

  log("Reading their requirements and bookings…");
  const ids = new Set(workOrders);
  const reqOf = new Map();
  for (const r of await getAll(`ofs_resourcerequirements?$select=ofs_resourcerequirementid,_ofs_workorder_value`))
    if (ids.has(r._ofs_workorder_value)) reqOf.set(r._ofs_workorder_value, r.ofs_resourcerequirementid);
  const booked = new Set((await getAll(`ofs_bookableresourcebookings?$select=_ofs_workorder_value`)).map((b) => b._ofs_workorder_value).filter((id) => ids.has(id)));

  const todo = slots.map((s, i) => ({ ...s, wo: workOrders[i] })).filter((s) => !booked.has(s.wo));
  log(`Creating ${todo.length} bookings (${slots.length - todo.length} already there)…`);
  // A request that hangs (a dropped connection) is given up after a minute; run create again to fill the gaps.
  let skipped = 0;
  await pool(todo, 10, async (s) => {
    const body = { ofs_starttime: s.start, ofs_endtime: s.end,
      ...(await bind("ofs_bookableresourcebooking", "ofs_resource", s.r)),
      ...(await bind("ofs_bookableresourcebooking", "ofs_resourcerequirement", reqOf.get(s.wo))) };
    try { await Promise.race([post("ofs_bookableresourcebookings", body), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 60000))]); }
    catch (e) { if (e.message !== "timeout" && !(e instanceof TypeError)) throw e; skipped++; }
  });
  if (skipped) log(`${skipped} bookings timed out; run create again to add them.`);
  log(`Done in ${Math.round((Date.now() - started) / 1000)} s: ${RESOURCES} resources, ${total} work orders, ${slots.length} bookings on ${days[0]} – ${days.at(-1)}.`);
}

const taggedWorkOrders = () => getAll(`ofs_workorders?$select=ofs_workorderid,ofs_workordersummary&$filter=startswith(ofs_workordersummary,'${TAG}')`);

async function remove() {
  const started = Date.now();
  const wos = await taggedWorkOrders();
  const ids = new Set(wos.map((w) => w.ofs_workorderid));
  const res = await getAll(`ofs_bookableresources?$select=ofs_bookableresourceid&$filter=startswith(ofs_name,'${TAG}')`);
  log(`Removing ${wos.length} work orders and ${res.length} resources with their bookings…`);
  const bookings = (await getAll(`ofs_bookableresourcebookings?$select=ofs_bookableresourcebookingid,_ofs_workorder_value`)).filter((b) => ids.has(b._ofs_workorder_value));
  await pool(bookings, 10, (b) => del(`ofs_bookableresourcebookings(${b.ofs_bookableresourcebookingid})`));
  const reqs = (await getAll(`ofs_resourcerequirements?$select=ofs_resourcerequirementid,_ofs_workorder_value`)).filter((r) => ids.has(r._ofs_workorder_value));
  await pool(reqs, 10, (r) => del(`ofs_resourcerequirements(${r.ofs_resourcerequirementid})`));
  await pool(wos, 10, (w) => del(`ofs_workorders(${w.ofs_workorderid})`));
  for (const r of res) {
    for (const a of (await get(`ofs_workhourassignments?$select=ofs_workhourassignmentid&$filter=_ofs_resource_value eq ${r.ofs_bookableresourceid}`)).value)
      await del(`ofs_workhourassignments(${a.ofs_workhourassignmentid})`);
    await del(`ofs_bookableresources(${r.ofs_bookableresourceid})`);
  }
  for (const a of (await get(`accounts?$select=accountid&$filter=startswith(name,'${TAG}')`)).value) await del(`accounts(${a.accountid})`);
  for (const t of (await get(`ofs_workordertypes?$select=ofs_workordertypeid&$filter=startswith(ofs_name,'${TAG}')`)).value) await del(`ofs_workordertypes(${t.ofs_workordertypeid})`);
  const left = (await get(`ofs_workorders?$select=ofs_workorderid&$filter=startswith(ofs_workordersummary,'${TAG}')&$top=1`)).value.length
    + (await get(`ofs_bookableresources?$select=ofs_bookableresourceid&$filter=startswith(ofs_name,'${TAG}')&$top=1`)).value.length;
  log(`Removed in ${Math.round((Date.now() - started) / 1000)} s. ${left ? "Some PERF TEST records are left; run remove again." : "Nothing tagged is left."}`);
}

if (cmd === "create") await create();
else if (cmd === "remove") await remove();
else throw new Error(`Unknown command ${cmd}: use create or remove.`);
