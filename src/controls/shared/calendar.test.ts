// Tests for the resource work hours calendar cells, with the examples in
// architecture/05-custom-architecture/work-hours.md. Run with the availability tests:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, localToInstant, resourceTime, type Template, type ResourceData } from "./availability.ts";
import { dayCell, templateText, shortTime, isoWeek, monthWeeks, monthStart, type CalendarData } from "./calendar.ts";

const H = (h: number, m = 0) => h * 60 + m;
const ZONE = "Europe/Paris"; // Dataverse code 105, Copenhagen
const standardDK: Template = { id: "std", name: "Standard week DK", repeatEveryDays: 7, cycleStart: "2026-01-05", closureCalendarId: "dk",
  rules: [{ startDay: 1, endDay: 5, startMinutes: H(8), endMinutes: H(16) }] };
// "Offshore: Wednesday to Wednesday two weeks later, then off Thursday to Tuesday" from the examples table.
const offshore: Template = { id: "off", name: "Offshore A", repeatEveryDays: 28, cycleStart: "2026-01-07", rules: [{ startDay: 1, endDay: 15, startMinutes: H(7), endMinutes: H(19) }] };
const nights: Template = { id: "n", name: "Nights", repeatEveryDays: 7, cycleStart: "2026-03-22", rules: [{ startDay: 7, startMinutes: H(22), endMinutes: H(6) }] };

/** The cells of the days from `first`, worked out the way the control does. */
function cells(data: CalendarData, first: string, days: number) {
  const full: ResourceData = { timeZoneCode: 105, ...data, bookings: [] };
  const time = resourceTime(full, { start: localToInstant(first, 0, ZONE), end: localToInstant(addDays(first, days + 1), 0, ZONE) });
  return Array.from({ length: days }, (_, i) => dayCell(addDays(first, i), ZONE, time, data));
}

test("times show short, with minutes only when needed", () => {
  assert.equal(shortTime(H(7)), "07");
  assert.equal(shortTime(H(7, 30)), "07:30");
  assert.equal(shortTime(1440), "24");
});

test("Anna moves from Offshore A to Standard week DK on 1 April (the example in work-hours.md)", () => {
  const data: CalendarData = {
    assignments: [
      { templateId: "off", startDate: "2026-01-07", createdOn: "2026-01-01T00:00:00Z" },
      { templateId: "std", startDate: "2026-04-01", createdOn: "2026-01-02T00:00:00Z" },
    ],
    templates: new Map([["off", offshore], ["std", standardDK]]),
    closures: [{ calendarId: "dk", name: "Easter", start: "2026-04-02T00:00", end: "2026-04-07T00:00" }],
    timeOff: [{ name: "Doctor", start: "2026-04-09T10:00", end: "2026-04-09T12:00" }],
  };
  const week = (first: string) => cells(data, first, 7);
  const text = (first: string) => week(first).map((c) => c.text);
  const hours = (first: string) => week(first).reduce((s, c) => s + c.minutes, 0) / 60;

  assert.deepEqual(text("2026-03-16"), ["07–19", "07–19", "07–19", "off", "off", "off", "off"]);
  assert.equal(hours("2026-03-16"), 36);
  assert.deepEqual(text("2026-03-23"), ["off", "off", "off", "off", "off", "off", "off"]);
  assert.equal(hours("2026-03-23"), 0);
  // Mon and Tue are Offshore A days off; Standard week DK from Wednesday 1 April; Easter closes Thu and Fri.
  assert.deepEqual(text("2026-03-30"), ["off", "off", "08–16", "Closed: Easter", "Closed: Easter", "off", "off"]);
  assert.equal(hours("2026-03-30"), 8);
  assert.equal(templateText(week("2026-03-30"), (d) => d), "Offshore A, Standard week DK from 2026-04-01");
  assert.deepEqual(text("2026-04-06"), ["Closed: Easter", "08–16", "08–16", "08–10, 12–16 · Time off 10–12", "08–16", "off", "off"]);
  assert.equal(hours("2026-04-06"), 30);
  assert.equal(templateText(week("2026-04-06"), (d) => d), "Standard week DK");
  assert.deepEqual(week("2026-04-06").map((c) => c.kind), ["closed", "work", "work", "work", "work", "off", "off"]);
  // Planned hours are the template's, before closures and time off (C6): 40 planned, 30 available.
  assert.equal(week("2026-04-06").reduce((s, c) => s + c.planned, 0) / 60, 40);
  assert.deepEqual(week("2026-04-06").map((c) => c.marks), [[], [], [], ["away"], [], [], []]);
});

test("a night shift shows on the day it starts, 7 hours when the clocks go forward and 9 when they go back", () => {
  const data = (start: string): CalendarData => ({ assignments: [{ templateId: "n", startDate: "2026-01-01", createdOn: "x" }],
    templates: new Map([["n", { ...nights, cycleStart: start }]]), closures: [], timeOff: [] });
  const spring = cells(data("2026-03-22"), "2026-03-28", 2); // Saturday 28 March is day 7
  assert.equal(spring[0].text, "22–06");
  assert.equal(spring[0].minutes, 7 * 60);
  assert.equal(spring[1].text, "off"); // the morning part belongs to Saturday, not Sunday
  const autumn = cells(data("2026-10-18"), "2026-10-24", 1); // Saturday 24 October is day 7
  assert.equal(autumn[0].text, "22–06");
  assert.equal(autumn[0].minutes, 9 * 60);
});

test("time off for the whole day, a closure for part of it, and no assignment", () => {
  const data: CalendarData = {
    assignments: [{ templateId: "std", startDate: "2026-12-01", endDate: "2026-12-31", createdOn: "x" }],
    templates: new Map([["std", standardDK]]),
    closures: [{ calendarId: "dk", name: "Christmas Eve afternoon", start: "2026-12-24T12:00", end: "2026-12-25T00:00" }],
    timeOff: [{ name: "Vacation", start: "2026-12-21T00:00", end: "2026-12-23T00:00" }],
  };
  const week = cells(data, "2026-11-30", 1).concat(cells(data, "2026-12-21", 4), cells(data, "2027-01-04", 1));
  assert.deepEqual(week.map((c) => c.text), ["–", "Time off: Vacation", "Time off: Vacation", "08–16", "08–12 · Closed 12–16", "–"]);
  assert.deepEqual(week.map((c) => c.kind), ["none", "away", "away", "work", "work", "none"]);
  assert.equal(week[4].minutes, 4 * 60);
  assert.equal(week[4].planned, 8 * 60);
  assert.deepEqual(week[4].marks, ["closed"]);
  assert.deepEqual(week[4].reasons, ["Christmas Eve afternoon"]);
  assert.equal(templateText(cells(data, "2026-11-30", 7), (d) => d), "None until 2026-11-30, Standard week DK from 2026-12-01");
  assert.equal(templateText(cells(data, "2026-12-28", 7), (d) => d), "Standard week DK, None from 2027-01-01");
  assert.equal(templateText(cells(data, "2027-01-04", 7), (d) => d), "No assignment");
});

test("a closure in another template's calendar doesn't close the day", () => {
  const data: CalendarData = {
    assignments: [{ templateId: "off", startDate: "2026-01-07", createdOn: "x" }, { templateId: "std", startDate: "2026-04-01", createdOn: "y" }],
    templates: new Map([["off", offshore], ["std", standardDK]]),
    closures: [{ calendarId: "dk", name: "Test closure", start: "2026-03-13T00:00", end: "2026-04-03T00:00" }],
    timeOff: [],
  };
  const c = cells(data, "2026-03-13", 21);
  assert.equal(c[0].text, "07–19"); // Offshore A has no closure calendar
  assert.equal(c[19].text, "Closed: Test closure"); // Wednesday 1 April, the first day on Standard week DK
});

test("week numbers follow ISO 8601", () => {
  assert.equal(isoWeek("2026-12-01"), 49);
  assert.equal(isoWeek("2026-12-28"), 53); // 2026 has 53 weeks
  assert.equal(isoWeek("2027-01-03"), 53); // a Sunday still in week 53
  assert.equal(isoWeek("2027-01-04"), 1);
  assert.equal(isoWeek("2026-01-01"), 1);
});

test("a month starts on the 1st, whatever day of the week that is (C1)", () => {
  // December 2026 starts on a Tuesday. Weeks from Monday: 5 rows, Monday 30 Nov left empty.
  const monday = monthWeeks("2026-12-01", 1);
  assert.equal(monday.length, 5);
  assert.deepEqual(monday[0], [null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(monday[4], ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
  // Weeks from Sunday: two empty days first.
  assert.deepEqual(monthWeeks("2026-12-01", 0)[0].slice(0, 3), [null, null, "2026-12-01"]);
  // February 2027 from Monday: starts on a Monday and fills exactly 4 rows.
  assert.equal(monthWeeks("2027-02-01", 1).length, 4);
  // A month needing 6 rows: May 2027 from Monday (starts Saturday, 31 days).
  assert.equal(monthWeeks("2027-05-01", 1).length, 6);
});

test("moving between months crosses years", () => {
  assert.equal(monthStart("2026-12-15", 0), "2026-12-01");
  assert.equal(monthStart("2026-12-15", 1), "2027-01-01");
  assert.equal(monthStart("2026-01-31", -1), "2025-12-01");
  assert.equal(monthStart("2026-12-01", -12), "2025-12-01");
});
