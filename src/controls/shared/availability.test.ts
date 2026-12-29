// Tests for the availability code, using the examples in architecture/05-custom-architecture/work-hours.md
// and the edge cases in BL13. Run from the repository root:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cycleDay, localBlocks, assignmentFor, localTime, localToInstant, resourceTime, freeSlots, totalMinutes, ruleCoversDay,
  type Template, type ResourceData, type Interval,
} from "./availability.ts";

const H = (h: number, m = 0) => h * 60 + m;
const standardWeek: Template = { id: "std", name: "Standard week", repeatEveryDays: 7, cycleStart: "2026-01-05", rules: [{ startDay: 1, endDay: 5, startMinutes: H(8), endMinutes: H(16) }] };
const offshore: Template = { id: "off", name: "Offshore A, 4 on 4 off", repeatEveryDays: 8, cycleStart: "2026-01-07", rules: [{ startDay: 1, endDay: 4, startMinutes: H(7), endMinutes: H(19) }] };
const everyOtherFriday: Template = { id: "eof", name: "Every other Friday off", repeatEveryDays: 14, cycleStart: "2026-01-05",
  rules: [{ startDay: 1, endDay: 5, startMinutes: H(8), endMinutes: H(16) }, { startDay: 8, endDay: 11, startMinutes: H(8), endMinutes: H(16) }] };
const nights: Template = { id: "n", name: "Nights", repeatEveryDays: 7, cycleStart: "2026-01-05", rules: [{ startDay: 7, startMinutes: H(22), endMinutes: H(6) }] };

test("BL13.2 cycle day counts forwards and backwards from Cycle Start", () => {
  assert.equal(cycleDay(standardWeek, "2026-01-05"), 1); // Monday
  assert.equal(cycleDay(standardWeek, "2026-01-09"), 5); // Friday
  assert.equal(cycleDay(standardWeek, "2026-01-04"), 7); // the Sunday before
  assert.equal(cycleDay(offshore, "2026-01-15"), 1); // eight days later
  assert.equal(cycleDay(everyOtherFriday, "2026-01-16"), 12);
});

test("BL13.3 rules: day ranges, wrap-around, ignored days, night shifts", () => {
  assert.deepEqual(localBlocks(standardWeek, "2026-01-05"), [[H(8), H(16)]]);
  assert.deepEqual(localBlocks(standardWeek, "2026-01-10"), []); // Saturday off
  assert.deepEqual(localBlocks(everyOtherFriday, "2026-01-16"), []); // day 12: Friday off
  assert.deepEqual(localBlocks(everyOtherFriday, "2026-01-09"), [[H(8), H(16)]]); // day 5
  assert.equal(ruleCoversDay({ startDay: 6, endDay: 2, startMinutes: 0, endMinutes: 60 }, 1, 7), true); // wraps
  assert.equal(ruleCoversDay({ startDay: 9, startMinutes: 0, endMinutes: 60 }, 1, 7), false); // above Repeats Every
  assert.deepEqual(localBlocks(nights, "2026-01-11"), [[H(22), H(30)]]); // 22:00–06:00 next day
});

test("BL13.3 overlapping blocks merge and gaps are breaks", () => {
  const t: Template = { ...standardWeek, rules: [{ startDay: 1, startMinutes: H(8), endMinutes: H(12) }, { startDay: 1, startMinutes: H(11), endMinutes: H(14) }, { startDay: 1, startMinutes: H(15), endMinutes: H(17) }] };
  assert.deepEqual(localBlocks(t, "2026-01-05"), [[H(8), H(14)], [H(15), H(17)]]);
});

test("BL13.1 the latest Start Date wins; ties go to the newest", () => {
  const a = [
    { templateId: "off", startDate: "2026-01-07", createdOn: "2026-01-01T00:00:00Z" },
    { templateId: "std", startDate: "2026-04-01", createdOn: "2026-01-02T00:00:00Z" },
  ];
  assert.equal(assignmentFor(a, "2026-03-31")?.templateId, "off");
  assert.equal(assignmentFor(a, "2026-04-01")?.templateId, "std");
  const temp = [{ templateId: "std", startDate: "2026-01-05", createdOn: "2026-01-01T00:00:00Z" }, { templateId: "off", startDate: "2026-06-01", endDate: "2026-08-31", createdOn: "2026-01-02T00:00:00Z" }];
  assert.equal(assignmentFor(temp, "2026-07-01")?.templateId, "off");
  assert.equal(assignmentFor(temp, "2026-09-01")?.templateId, "std");
  assert.equal(assignmentFor([], "2026-09-01"), null);
});

test("BL13.4 London 08:00 is 09:00 in Copenhagen", () => {
  const london = localToInstant("2026-03-02", H(8), "Europe/London");
  assert.equal(new Date(london).toISOString(), "2026-03-02T08:00:00.000Z");
  const cph = localToInstant("2026-03-02", H(8), "Europe/Paris");
  assert.equal(new Date(cph).toISOString(), "2026-03-02T07:00:00.000Z");
});

test("BL13.4 daylight saving: a missing hour moves forward, a repeated hour uses the first", () => {
  // Copenhagen, 29 March 2026: clocks go 02:00 → 03:00.
  assert.equal(new Date(localToInstant("2026-03-29", H(2, 30), "Europe/Paris")).toISOString(), "2026-03-29T01:30:00.000Z"); // = 03:30 local
  // 25 October 2026: 02:30 happens twice; the first is still summer time (UTC+2).
  assert.equal(new Date(localToInstant("2026-10-25", H(2, 30), "Europe/Paris")).toISOString(), "2026-10-25T00:30:00.000Z");
});

test("BL13.3, BL13.4 a 22:00–06:00 night shift is 7 hours when the clocks go forward and 9 when they go back", () => {
  const data = (start: string): ResourceData => ({ timeZoneCode: 105, assignments: [{ templateId: "n", startDate: "2026-01-01", createdOn: "x" }], templates: new Map([["n", { ...nights, cycleStart: start }]]), closures: [], timeOff: [], bookings: [] });
  const spring = resourceTime(data("2026-03-22"), { start: Date.UTC(2026, 2, 28), end: Date.UTC(2026, 2, 30) }); // Saturday 28 March is day 7
  assert.equal(totalMinutes(spring.working), 7 * 60);
  const autumn = resourceTime(data("2026-10-18"), { start: Date.UTC(2026, 9, 24), end: Date.UTC(2026, 9, 26) }); // Saturday 24 October is day 7
  assert.equal(totalMinutes(autumn.working), 9 * 60);
});

test("BL13.5–BL13.8 closures, time off and bookings leave free time", () => {
  const data: ResourceData = {
    timeZoneCode: 105,
    assignments: [{ templateId: "std", startDate: "2026-01-05", createdOn: "x" }],
    templates: new Map([["std", { ...standardWeek, closureCalendarId: "dk" }]]),
    closures: [{ calendarId: "dk", name: "Christmas Eve", start: "2026-12-24T00:00", end: "2026-12-25T00:00" }],
    timeOff: [{ name: "Doctor", start: "2026-12-22T10:00", end: "2026-12-22T12:00" }],
    bookings: [
      { start: localToInstant("2026-12-21", H(8), "Europe/Paris"), end: localToInstant("2026-12-21", H(10), "Europe/Paris") },
      { start: localToInstant("2026-12-21", H(9), "Europe/Paris"), end: localToInstant("2026-12-21", H(11), "Europe/Paris") },
      { start: localToInstant("2026-12-23", H(8), "Europe/Paris"), end: localToInstant("2026-12-23", H(16), "Europe/Paris"), canceled: true },
    ],
  };
  const week: Interval = { start: localToInstant("2026-12-21", 0, "Europe/Paris"), end: localToInstant("2026-12-26", 0, "Europe/Paris") };
  const t = resourceTime(data, week);
  assert.equal(totalMinutes(t.working), 5 * 8 * 60);
  assert.equal(totalMinutes(t.available), (5 * 8 - 8 - 2) * 60); // Christmas Eve closed, 2 h doctor
  assert.equal(totalMinutes(t.free), (5 * 8 - 8 - 2 - 3) * 60); // bookings 08–11 on Monday, the canceled one ignored
  assert.equal(totalMinutes(t.overbooked), 60); // 09–10 overlap
  assert.equal(freeSlots(t, 8 * 60).length, 2); // Wednesday and Friday are free all day
});

test("BL13.8 a booking ending at 10:00 leaves 10:00 free", () => {
  const data: ResourceData = { timeZoneCode: 105, assignments: [{ templateId: "std", startDate: "2026-01-05", createdOn: "x" }], templates: new Map([["std", standardWeek]]), closures: [], timeOff: [],
    bookings: [{ start: localToInstant("2026-01-05", H(8), "Europe/Paris"), end: localToInstant("2026-01-05", H(10), "Europe/Paris") }] };
  const t = resourceTime(data, { start: localToInstant("2026-01-05", 0, "Europe/Paris"), end: localToInstant("2026-01-06", 0, "Europe/Paris") });
  assert.equal(new Date(t.free[0].start).toISOString(), new Date(localToInstant("2026-01-05", H(10), "Europe/Paris")).toISOString());
});

test("D09 no assignment means no working hours", () => {
  const t = resourceTime({ timeZoneCode: 105, assignments: [], templates: new Map(), closures: [], timeOff: [], bookings: [] }, { start: 0, end: 7 * 86400000 });
  assert.equal(t.working.length, 0);
});

test("BL13.5 a closure removes time only from templates that use its calendar", () => {
  // Offshore A (no closure calendar) until 31 March, then Standard week with the DK calendar.
  const data: ResourceData = {
    timeZoneCode: 105,
    assignments: [
      { templateId: "off", startDate: "2026-01-07", createdOn: "2026-01-01T00:00:00Z" },
      { templateId: "std", startDate: "2026-04-01", createdOn: "2026-01-02T00:00:00Z" },
    ],
    templates: new Map([["off", offshore], ["std", { ...standardWeek, closureCalendarId: "dk" }]]),
    closures: [
      { calendarId: "dk", name: "Maundy Thursday", start: "2026-04-02T00:00", end: "2026-04-03T00:00" },
      { calendarId: "dk", name: "Test closure", start: "2026-03-13T00:00", end: "2026-03-14T00:00" }, // an Offshore A day
    ],
    timeOff: [], bookings: [],
  };
  const day = (d: string): Interval => ({ start: localToInstant(d, 0, "Europe/Paris"), end: localToInstant(d, 1440, "Europe/Paris") });
  assert.equal(cycleDay(offshore, "2026-03-13"), 2); // working 07–19 on Offshore A
  assert.equal(totalMinutes(resourceTime(data, { start: day("2026-03-13").start, end: day("2026-04-03").end }).available.filter((i) => i.start < day("2026-03-13").end)), 12 * 60);
  assert.equal(totalMinutes(resourceTime(data, day("2026-04-02")).available), 0); // DK closure on Standard week
  assert.equal(totalMinutes(resourceTime(data, day("2026-04-01")).available), 8 * 60);
});

test("BL21.6 the start suggested in Book is a 24-hour time, whatever the user's format", () => {
  assert.equal(localTime(Date.parse("2026-12-28T12:15:00Z"), "Europe/Copenhagen"), "13:15"); // a 12-hour format says 01:15 PM
  assert.equal(localTime(Date.parse("2026-12-27T23:00:00Z"), "Europe/Copenhagen"), "00:00");
  assert.equal(localTime(Date.parse("2026-07-01T06:30:00Z"), "Europe/Copenhagen"), "08:30"); // summer time
});
