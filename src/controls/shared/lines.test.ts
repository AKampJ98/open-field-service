// Tests for the Work Order Lines control's helpers (D49). Run with the other shared tests:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { durationText, decimalPlaces, parseQuantity, stepQuantity, matches, progressText, isDone, stepDuration, parseDuration, hoursText } from "./lines.ts";

test("durations read as hours and minutes", () => {
  assert.equal(durationText(90), "1 h 30 min");
  assert.equal(durationText(45), "45 min");
  assert.equal(durationText(120), "2 h");
  assert.equal(durationText(0), "0 min");
  assert.equal(durationText(null), "");
  assert.equal(durationText(undefined), "");
});

test("decimal places", () => {
  assert.equal(decimalPlaces(2), 0);
  assert.equal(decimalPlaces(2.5), 1);
  assert.equal(decimalPlaces(0.125), 3);
  assert.equal(decimalPlaces(1e-7), 7);
});

test("a typed quantity follows the product's Decimals Supported (BL08.4)", () => {
  assert.deepEqual(parseQuantity("2", 0), { value: 2 });
  assert.deepEqual(parseQuantity("2,5", 2), { value: 2.5 });
  assert.deepEqual(parseQuantity(" 1.25 ", 2), { value: 1.25 });
  assert.deepEqual(parseQuantity("1.5", 0), { error: "This product takes whole numbers only." });
  assert.deepEqual(parseQuantity("1.255", 2), { error: "This product allows at most 2 decimal places." });
  assert.deepEqual(parseQuantity("", 2), { error: "Enter a quantity." });
  assert.deepEqual(parseQuantity("-1", 2), { error: "Enter a quantity." });
  assert.deepEqual(parseQuantity("abc", 2), { error: "Enter a quantity." });
});

test("the − / + buttons step by one and stop at 0", () => {
  assert.equal(stepQuantity(2, 1), 3);
  assert.equal(stepQuantity(2, -1), 1);
  assert.equal(stepQuantity(0, -1), 0);
  assert.equal(stepQuantity(0.5, -1), 0);
  assert.equal(stepQuantity(1.5, 1), 2.5);
  assert.equal(stepQuantity(0.1, 1), 1.1);
});

test("search finds every word in the name or product number", () => {
  const bearing = { id: "1", name: "Bearing 6205", number: "1000-62" };
  assert.ok(matches(bearing, ""));
  assert.ok(matches(bearing, "bear"));
  assert.ok(matches(bearing, "6205 BEARING"));
  assert.ok(matches(bearing, "1000-62"));
  assert.ok(!matches(bearing, "seal"));
});

test("header count and done tasks", () => {
  assert.equal(progressText(2, 4, "tasks"), "2 of 4 done");
  assert.equal(progressText(1, 3, "products"), "1 of 3 used");
  assert.equal(progressText(0, 0, "services"), "");
  assert.ok(isDone(100));
  assert.ok(!isDone(99.5));
  assert.ok(!isDone(null));
});

test("a service's duration steps by half hours, never below 0", () => {
  assert.equal(stepDuration(180, 1), 210);
  assert.equal(stepDuration(180, -1), 150);
  assert.equal(stepDuration(45, 1), 60);
  assert.equal(stepDuration(45, -1), 30);
  assert.equal(stepDuration(null, 1), 30);
  assert.equal(stepDuration(20, -1), 0);
  assert.equal(stepDuration(0, -1), 0);
});

test("a typed duration is read as hours, hours and minutes, or minutes", () => {
  assert.deepEqual(parseDuration("4"), { value: 240 });
  assert.deepEqual(parseDuration("3,5"), { value: 210 });
  assert.deepEqual(parseDuration("3.25"), { value: 195 });
  assert.deepEqual(parseDuration("4 h"), { value: 240 });
  assert.deepEqual(parseDuration("4:30"), { value: 270 });
  assert.deepEqual(parseDuration("4 h 30 min"), { value: 270 });
  assert.deepEqual(parseDuration("4h30"), { value: 270 });
  assert.deepEqual(parseDuration("45 min"), { value: 45 });
  assert.deepEqual(parseDuration("0"), { value: 0 });
  assert.ok("error" in parseDuration(""));
  assert.ok("error" in parseDuration("-1"));
  assert.ok("error" in parseDuration("4:75"));
  assert.ok("error" in parseDuration("four"));
});

test("a duration is shown as hours for typing", () => {
  assert.equal(hoursText(210, "en"), "3.5");
  assert.equal(hoursText(210, "da"), "3,5");
  assert.equal(hoursText(240, "en"), "4");
  assert.equal(hoursText(null, "en"), "");
});
