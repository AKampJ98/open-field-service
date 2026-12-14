// Tests for the agreement recurrence format (BL16.17). Run with the other shared tests:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultRecurrence, describeRecurrence, parseRecurrence, serializeRecurrence, type Recurrence } from "./recurrence.ts";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const names = { weekday: (n: number) => DAYS[n], month: (n: number) => MONTHS[n], date: (d: string) => d };
const today = new Date(2027, 0, 8); // a Friday

test("reads Microsoft's published example", () => {
  const r = parseRecurrence("<root><pattern><period>weekly</period><option>every</option><weeks every='1'><days>1</days><days>2</days><days>3</days></weeks></pattern><range><start>08/01/2020</start><option>endAfter</option><end>10</end></range><datas/></root>", today)!;
  assert.equal(r.period, "weekly");
  assert.equal(r.every, 1);
  assert.deepEqual(r.days, [1, 2, 3]);
  assert.equal(r.start, "2020-08-01");
  assert.deepEqual([r.end, r.endAfter], ["endAfter", 10]);
  assert.equal(describeRecurrence(r, names), "Every week on Monday, Tuesday and Wednesday, from 2020-08-01, 10 visits.");
});

test("writes what it reads, for every pattern", () => {
  const base = defaultRecurrence(today);
  const cases: Recurrence[] = [
    { ...base, period: "daily", every: 3 },
    { ...base, period: "daily", dailyWeekdays: true, end: "endBy", endBy: "2027-03-31" },
    { ...base, period: "weekly", every: 2, days: [4, 2], start: "2027-01-04" },
    { ...base, period: "monthly", every: 1, day: 31 },
    { ...base, period: "monthly", every: 2, byWeekday: true, week: 1, weekday: 1, extra: ["2027-06-24", "2027-02-01"] },
    { ...base, period: "yearly", month: 2, day: 29 },
    { ...base, period: "yearly", byWeekday: true, week: 5, weekday: 5, month: 11, end: "endAfter", endAfter: 3 },
  ];
  for (const c of cases) {
    const xml = serializeRecurrence(c);
    assert.equal(serializeRecurrence(parseRecurrence(xml, today)!), xml, xml);
  }
  assert.equal(serializeRecurrence(cases[2]), "<root><pattern><period>weekly</period><option>every</option><weeks every='2'><days>2</days><days>4</days></weeks></pattern><range><start>01/04/2027</start><option>noEnd</option><end></end></range><datas/></root>");
  assert.equal(serializeRecurrence(cases[4]).includes("<datas><data>02/01/2027</data><data>06/24/2027</data></datas>"), true);
});

test("describes each pattern in a sentence", () => {
  const base = defaultRecurrence(today);
  assert.equal(describeRecurrence({ ...base, period: "daily", every: 1 }, names), "Every day, from the agreement's start, until the agreement ends.");
  assert.equal(describeRecurrence({ ...base, period: "daily", dailyWeekdays: true }, names), "Every weekday, from the agreement's start, until the agreement ends.");
  assert.equal(describeRecurrence({ ...base, period: "weekly", days: [0, 4, 1] }, names), "Every week on Monday, Thursday and Sunday, from the agreement's start, until the agreement ends.");
  assert.equal(describeRecurrence({ ...base, period: "monthly", every: 3, day: 8, end: "endBy", endBy: "2027-12-31" }, names), "Every 3 months on day 8, from the agreement's start, until 2027-12-31.");
  assert.equal(describeRecurrence({ ...base, period: "monthly", byWeekday: true, week: 5, weekday: 5 }, names), "Every month on the last Friday, from the agreement's start, until the agreement ends.");
  assert.equal(describeRecurrence({ ...base, period: "yearly", byWeekday: true, week: 1, weekday: 1, month: 3, extra: ["2027-06-24"] }, names),
    "Every year on the first Monday of March, from the agreement's start, until the agreement ends. Also on 2027-06-24.");
  assert.equal(describeRecurrence({ ...base, period: "yearly", every: 2, month: 2, day: 29, end: "endAfter", endAfter: 1 }, names), "Every 2 years on 29 February, from the agreement's start, 1 visit.");
});

test("empty or broken settings read as nothing", () => {
  assert.equal(parseRecurrence("", today), null);
  assert.equal(parseRecurrence("<root><pattern>", today), null);
  assert.equal(parseRecurrence("<root><pattern><period>hourly</period></pattern></root>", today), null);
  assert.equal(parseRecurrence("<root><pattern><period>weekly</period><option>every</option><weeks every='1'></weeks></pattern></root>", today), null);
});

test("the default is every week on today's weekday, until the agreement ends", () => {
  const r = defaultRecurrence(today);
  assert.deepEqual([r.period, r.every, r.days, r.end, r.start], ["weekly", 1, [5], "noEnd", null]);
});
