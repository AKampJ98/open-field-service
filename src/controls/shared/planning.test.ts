// Tests for flexible planning (D52, BL21): the travel estimate, who may do a job and the suggested
// order. Run from the repository root:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { localToInstant, resourceTime, type ResourceData, type Template } from "./availability.ts";
import {
  DEFAULT_TRAVEL, travelSettings, pointOf, distanceKm, trip, mayDo, urgency, plan, sumLoads, nearestQuarter, isNew, atRisk, jobsFit, savedDrive,
  type PlanJob, type TravelSettings, type FixedVisit,
} from "./planning.ts";

const ZONE = "Europe/Paris"; // Dataverse code 105, as Copenhagen
const at = (date: string, hhmm: string) => localToInstant(date, Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)), ZONE);
const MIN = 60000;
const ON: TravelSettings = { ...DEFAULT_TRAVEL, on: true };
const CPH = { lat: 55.6761, lon: 12.5683 };
const AARHUS = { lat: 56.1629, lon: 10.2039 };
const north = (km: number) => ({ lat: CPH.lat + km / 111.195, lon: CPH.lon }); // a point km straight north

const week: Template = { id: "std", name: "Standard week", repeatEveryDays: 7, cycleStart: "2026-01-05", rules: [{ startDay: 1, endDay: 5, startMinutes: 8 * 60, endMinutes: 16 * 60 }] };
function timeFor(bookings: { start: number; end: number }[], from = "2026-12-07", to = "2026-12-26") {
  const data: ResourceData = { timeZoneCode: 105, assignments: [{ templateId: "std", startDate: "2026-01-01", createdOn: "2026-01-01T00:00:00Z" }],
    templates: new Map([["std", week]]), closures: [], timeOff: [], bookings };
  return resourceTime(data, { start: at(from, "00:00"), end: at(to, "00:00") });
}
const job = (id: string, minutes: number, toDate: string | null, extra: Partial<PlanJob> = {}): PlanJob =>
  ({ id, minutes, fromDate: null, toDate, priority: null, createdOn: null, location: null, ...extra });

test("BL21.11 travel settings: empty numbers take the defaults, out-of-range ones too", () => {
  assert.deepEqual(travelSettings(null), DEFAULT_TRAVEL);
  assert.deepEqual(travelSettings({ ofs_calculatetravel: true, ofs_traveldetourfactor: 1.5, ofs_travelstartupminutes: null, ofs_travelspeednear: 500 }),
    { ...DEFAULT_TRAVEL, on: true, detour: 1.5 });
});

test("BL21.19 saved drives: used only with Azure Maps Drive Times on, the estimate otherwise", () => {
  assert.equal(travelSettings({ ofs_calculatetravel: true, ofs_azuremapsdrivetimes: true }).routes, true);
  assert.equal(travelSettings({ ofs_calculatetravel: true }).routes, false);
  assert.deepEqual(savedDrive({ ofs_estimatedtravelduration: 55, ofs_estimatedtraveldistance: 67.2 }), { minutes: 55, km: 67.2 });
  assert.equal(savedDrive({ ofs_estimatedtravelduration: null, ofs_estimatedtraveldistance: null }), null);
  const first = { start: at("2026-12-08", "09:00"), end: at("2026-12-08", "10:00"), location: AARHUS };
  const second = { start: at("2026-12-08", "12:00"), end: at("2026-12-08", "13:00"), location: north(10), drive: { minutes: 40, km: 31 } };
  const run = (travel: TravelSettings) => plan({ jobs: [], time: timeFor([first, second]), visits: [first, second], home: AARHUS, zone: ZONE, now: at("2026-12-07", "08:00"), travel }).visitTravel;
  const on = run({ ...ON, routes: true });
  assert.deepEqual(on.map((v) => v.trip), [{ minutes: 40, km: 31, allowance: false, route: true }]); // the first starts at home
  assert.equal(on[0].end - on[0].start, 40 * MIN);
  assert.equal(run(ON)[0].trip.route, undefined); // off: the saved drive isn't used
  assert.equal(run({ ...ON, on: false, routes: true }).length, 0); // no travel at all without Calculate Travel
  const bare = plan({ jobs: [], time: timeFor([first]), visits: [{ ...second, drive: null }], home: AARHUS, zone: ZONE, now: at("2026-12-07", "08:00"), travel: { ...ON, routes: true } }).visitTravel;
  assert.equal(bare[0].trip.route, undefined); // nothing saved yet: the estimate
});

test("BL21.11 points: empty, out of range or 0,0 are no location", () => {
  assert.equal(pointOf(null, 12), null);
  assert.equal(pointOf(0, 0), null);
  assert.equal(pointOf(95, 10), null);
  assert.deepEqual(pointOf(55.1, 12.2), { lat: 55.1, lon: 12.2 });
});

test("BL21.11 straight-line distance: Copenhagen–Aarhus about 157 km", () => {
  const km = distanceKm(CPH, AARHUS);
  assert.ok(km > 150 && km < 162, String(km));
  assert.ok(Math.abs(distanceKm(CPH, north(10)) - 10) < 0.01);
});

test("BL21.11 trip: detour, two speeds, start-up minutes, allowance", () => {
  // 10 km straight × 1.3 = 13 km: 10 km at 40 km/h (15 min) + 3 km at 90 km/h (2 min) + 5 min.
  assert.deepEqual(trip(CPH, north(10), ON).minutes, 22);
  // 2 km × 1.3 = 2.6 km at 40 km/h = 3.9 min + 5.
  assert.equal(trip(CPH, north(2), ON).minutes, 9);
  // Copenhagen–Aarhus ≈ 204 road km: 15 + 129 + 5.
  const long = trip(CPH, AARHUS, ON);
  assert.ok(long.minutes > 140 && long.minutes < 160, String(long.minutes));
  assert.deepEqual(trip(CPH, null, ON), { minutes: 30, km: null, allowance: true }); // job without a location
  assert.deepEqual(trip(null, CPH, ON), { minutes: 30, km: null, allowance: true }); // from somewhere unknown
  assert.equal(trip("none", CPH, ON).minutes, 0); // Location Agnostic start
  assert.equal(trip(CPH, CPH, ON).minutes, 0); // same place
  assert.equal(trip(CPH, AARHUS, DEFAULT_TRAVEL).minutes, 0); // Calculate Travel off
});

test("BL21.5 who may do a job: characteristics, territory, Restricted", () => {
  const tech = { id: "anna", territoryIds: ["north"], characteristicIds: ["gas", "electric"] };
  assert.equal(mayDo({ territoryId: null, characteristicIds: [], restrictedIds: [] }, tech), true);
  assert.equal(mayDo({ territoryId: "north", characteristicIds: ["gas"], restrictedIds: [] }, tech), true);
  assert.equal(mayDo({ territoryId: "south", characteristicIds: [], restrictedIds: [] }, tech), false);
  assert.equal(mayDo({ territoryId: null, characteristicIds: ["heat pump"], restrictedIds: [] }, tech), false);
  assert.equal(mayDo({ territoryId: null, characteristicIds: [], restrictedIds: ["anna"] }, tech), false);
});

test("BL21.6 order: overdue, then To Date, then priority, then oldest", () => {
  const today = "2026-12-08";
  const list = [
    job("later", 60, "2026-12-20"),
    job("none", 60, null),
    job("urgent", 60, "2026-12-10", { priority: 90 }),
    job("normal-old", 60, "2026-12-10", { priority: 50, createdOn: 1 }),
    job("normal-new", 60, "2026-12-10", { priority: 50, createdOn: 2 }),
    job("overdue", 60, "2026-12-07"),
  ].sort((a, b) => urgency(a, b, today));
  assert.deepEqual(list.map((j) => j.id), ["overdue", "urgent", "normal-old", "normal-new", "later", "none"]);
});

test("BL21.6 the pencil plan fills free time after fixed bookings, in order, and flags late jobs", () => {
  // Monday 7 Dec, 07:00. A fixed visit 10:00–11:00.
  const visit = { start: at("2026-12-07", "10:00"), end: at("2026-12-07", "11:00") };
  const p = plan({
    jobs: [job("a", 90, "2026-12-07"), job("b", 120, "2026-12-08"), job("c", 300, "2026-12-07"), job("d", 600, "2026-12-11")],
    time: timeFor([visit]), visits: [{ ...visit, location: null }], home: null, zone: ZONE, now: at("2026-12-07", "07:00"), travel: DEFAULT_TRAVEL,
  });
  const byId = new Map(p.jobs.map((j) => [j.id, j]));
  // a and c are due Monday: a (90 min) fits 08:00–09:30; c (5 h) doesn't fit before the visit, so it goes after it, 11:00–16:00.
  assert.deepEqual(p.jobs.map((j) => j.id), ["a", "c", "b", "d"]);
  assert.equal(byId.get("a")!.start, at("2026-12-07", "08:00"));
  assert.equal(byId.get("c")!.start, at("2026-12-07", "11:00"));
  assert.equal(byId.get("c")!.end, at("2026-12-07", "16:00"));
  // b: Tuesday 08:00–10:00. d (10 h) is longer than any day, so it runs on: Tue 10:00–16:00 and Wed 08:00–12:00.
  assert.equal(byId.get("b")!.start, at("2026-12-08", "08:00"));
  assert.deepEqual(byId.get("d")!.pieces.map((x) => [x.start, x.end]), [[at("2026-12-08", "10:00"), at("2026-12-08", "16:00")], [at("2026-12-09", "08:00"), at("2026-12-09", "12:00")]]);
  assert.equal(p.jobs.some((j) => j.late), false);
  assert.equal(p.nextFree, at("2026-12-09", "12:00"));
  // Monday's gap 09:30–10:00 stays free (the plan keeps the order rather than backfilling); it is too short for Free from.
  const mon = p.days.get("2026-12-07")!;
  assert.deepEqual([mon.available, mon.booked, mon.assigned, mon.free], [480, 60, 390, 30]);
});

test("BL21.6 a job that can only finish after its To Date is at risk", () => {
  const p = plan({ jobs: [job("big", 480, "2026-12-07"), job("small", 60, "2026-12-07")], time: timeFor([]), visits: [], home: null, zone: ZONE, now: at("2026-12-07", "09:00"), travel: DEFAULT_TRAVEL });
  // From 09:00 only 7 h are left on Monday: the 8 h job runs into Tuesday, and so does the next one.
  assert.deepEqual(p.jobs.map((j) => [j.id, j.late]), [["big", true], ["small", true]]);
  const mon = p.days.get("2026-12-07")!;
  assert.equal(mon.late, 420);
});

test("BL21.6 a job waits for its From Date, and other jobs use the time before it", () => {
  // "later" is due first but can't start before Wednesday; "now" is due Friday and goes first, Monday 08:00.
  const p = plan({ jobs: [job("later", 120, "2026-12-09", { fromDate: "2026-12-09" }), job("now", 120, "2026-12-11")], time: timeFor([]), visits: [], home: null,
    zone: ZONE, now: at("2026-12-07", "07:00"), travel: DEFAULT_TRAVEL });
  const byId = new Map(p.jobs.map((j) => [j.id, j]));
  assert.equal(byId.get("now")!.start, at("2026-12-07", "08:00"));
  assert.equal(byId.get("later")!.start, at("2026-12-09", "08:00"));
  assert.deepEqual(p.jobs.map((j) => j.id), ["now", "later"]);
  // The time between them is left free: Free from is Monday 10:00.
  assert.equal(p.nextFree, at("2026-12-07", "10:00"));
  // A From Date after the planned range: not placed.
  const q = plan({ jobs: [job("far", 60, null, { fromDate: "2027-02-01" })], time: timeFor([]), visits: [], home: null, zone: ZONE, now: at("2026-12-07", "07:00"), travel: DEFAULT_TRAVEL });
  assert.deepEqual(q.unplaced, ["far"]);
});

test("BL21.6 nothing before now; an empty plan is free from now", () => {
  const p = plan({ jobs: [], time: timeFor([]), visits: [], home: null, zone: ZONE, now: at("2026-12-07", "13:20"), travel: DEFAULT_TRAVEL });
  assert.equal(p.nextFree, at("2026-12-07", "13:20"));
  // The working time already gone is past, not free (BL21.7: the week bar counts from now).
  const mon = p.days.get("2026-12-07")!;
  assert.deepEqual([mon.available, mon.past, mon.free], [480, 320, 160]);
});

test("BL21.7 with travel and assigned jobs off, a workday that is over has no free hours", () => {
  // A visit 09:00-10:00 on Monday; the workday ends at 16:00.
  const visit = { start: at("2026-12-07", "09:00"), end: at("2026-12-07", "10:00"), location: null };
  const mondayAt = (hhmm: string) => sumLoads(plan({ jobs: [], time: timeFor([visit]), visits: [visit], home: null, zone: ZONE, now: at("2026-12-07", hhmm), travel: DEFAULT_TRAVEL }).days, ["2026-12-07"]);
  const over = mondayAt("16:42"), noon = mondayAt("12:00");
  assert.deepEqual([over.available, over.booked, over.past, over.travel, over.free], [480, 60, 420, 0, 0]);
  assert.deepEqual([noon.booked, noon.past, noon.free], [60, 180, 240]);
});

test("BL21.6 a long job doesn't start with its drive at the end of a day", () => {
  // Monday 15:40: 20 minutes are left. The 5 h job 40 km away starts Tuesday; its drive is in working time only.
  const site = { lat: 55.676 + 40 / 111.32, lon: 12.568 };
  const p = plan({ jobs: [job("long", 300, "2026-12-08", { location: site })], time: timeFor([]), visits: [], home: { lat: 55.676, lon: 12.568 }, zone: ZONE,
    now: at("2026-12-07", "15:40"), travel: ON });
  const j = p.jobs[0];
  assert.equal(j.travelStart, at("2026-12-08", "08:00"));
  assert.equal(j.start, at("2026-12-08", "08:00") + j.travel.minutes * 60000);
  for (const d of p.days.values()) assert.ok(d.travel <= d.available, `${d.day}: ${d.travel} min travel in ${d.available} min`);
  assert.equal(p.days.get("2026-12-07")!.travel, 0);
});

test("BL21.6 travel goes before each job, from where the technician is; equally due jobs go nearest first", () => {
  const home = CPH;
  const far = job("far", 60, "2026-12-07", { location: north(20) });
  const near = job("near", 60, "2026-12-07", { location: north(2) });
  const unknown = job("unknown", 60, "2026-12-08");
  const p = plan({ jobs: [far, near, unknown], time: timeFor([]), visits: [], home, zone: ZONE, now: at("2026-12-07", "07:00"), travel: ON });
  assert.deepEqual(p.jobs.map((j) => j.id), ["near", "far", "unknown"]);
  const [n, f, u] = p.jobs;
  assert.equal(n.travel.minutes, trip(home, north(2), ON).minutes);
  assert.equal(n.start, at("2026-12-07", "08:00") + n.travel.minutes * MIN);
  assert.equal(f.travel.minutes, trip(north(2), north(20), ON).minutes); // from the job before
  assert.equal(f.start, n.end + f.travel.minutes * MIN);
  assert.equal(u.travel.allowance, true);
  const mon = p.days.get("2026-12-07")!;
  assert.equal(mon.travel, n.travel.minutes + f.travel.minutes + u.travel.minutes);
});

test("BL21.11 travel before a fixed booking comes off the free time in front of it", () => {
  const visit: FixedVisit = { start: at("2026-12-07", "10:00"), end: at("2026-12-07", "11:00"), location: north(10) };
  const p = plan({ jobs: [job("x", 120, "2026-12-07", { location: CPH })], time: timeFor([visit]), visits: [visit], home: CPH, zone: ZONE, now: at("2026-12-07", "07:00"), travel: ON });
  assert.equal(p.visitTravel.length, 1);
  assert.equal(p.visitTravel[0].start, at("2026-12-07", "10:00") - 22 * MIN);
  // The 2-hour job at the start location fits 08:00–10:00 only without the drive: it goes after the visit, with the drive back.
  assert.equal(p.jobs[0].travelStart, at("2026-12-07", "11:00"));
  assert.equal(p.jobs[0].travel.minutes, 22);
});

test("BL21.7 a week's workload adds up its days", () => {
  const p = plan({ jobs: [job("a", 600, "2026-12-11")], time: timeFor([]), visits: [], home: null, zone: ZONE, now: at("2026-12-07", "07:00"), travel: DEFAULT_TRAVEL });
  const w = sumLoads(p.days, ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  assert.deepEqual([w.available, w.assigned, w.free], [2400, 600, 1800]);
});

test("BL21.6 Start rounds to the nearest quarter hour; New lasts a day", () => {
  assert.equal(nearestQuarter(at("2026-12-07", "09:07")), at("2026-12-07", "09:00"));
  assert.equal(nearestQuarter(at("2026-12-07", "09:08")), at("2026-12-07", "09:15"));
  const now = at("2026-12-07", "12:00");
  assert.equal(isNew(now - 3600000, now), true);
  assert.equal(isNew(now - 25 * 3600000, now), false);
  assert.equal(isNew(null, now), false);
});

test("BL21.9 at risk: the To Date has passed or is at most two days away; no To Date never is", () => {
  const today = "2026-12-18";
  assert.deepEqual(["2026-12-10", "2026-12-18", "2026-12-20", "2026-12-21", null].map((d) => atRisk(d, today)), [true, true, true, false, false]);
});

test("BL21.18 the jobs fit: the work due by each To Date against the free time until then", () => {
  const today = "2026-12-21";
  const free = new Map([["2026-12-21", 4 * 60], ["2026-12-22", 8 * 60], ["2026-12-23", 8 * 60], ["2026-12-24", 0]]);
  const last = "2027-02-15";
  // Everything fits: the last date, with all the dated work and all the free time to then.
  assert.deepEqual(jobsFit([{ toDate: "2026-12-22", minutes: 300 }, { toDate: "2026-12-24", minutes: 120 }, { toDate: null, minutes: 600 }], free, today, last),
    { work: 420, free: 1200, by: "2026-12-24", fits: true });
  // The early job doesn't fit before its own date, though the total would: that date is the answer.
  assert.deepEqual(jobsFit([{ toDate: "2026-12-21", minutes: 300 }, { toDate: "2026-12-24", minutes: 60 }], free, today, last),
    { work: 300, free: 240, by: "2026-12-21", fits: false });
  // An overdue job is due today; a job due after the last date, or with no To Date, doesn't count.
  assert.deepEqual(jobsFit([{ toDate: "2026-12-01", minutes: 60 }], free, today, last), { work: 60, free: 240, by: today, fits: true });
  assert.equal(jobsFit([{ toDate: "2027-03-01", minutes: 60 }, { toDate: null, minutes: 60 }], free, today, last), null);
});
