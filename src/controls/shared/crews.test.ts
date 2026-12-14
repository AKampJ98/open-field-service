import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOps, assignOps, barChanges, covers, crewBars, crewTime, doubleBooked, intersect, membersDuring, membersOn, memberTime, removeOps, type Membership } from "./crews";
import { localToInstant } from "./availability";

const Z = "Europe/Copenhagen";
const m = (id: string, memberId: string, from: string | null, to: string | null, leader = false, crewId = "c1"): Membership => ({ id, crewId, memberId, memberName: memberId, from, to, leader });
const at = (day: string, hh: number, mm = 0) => localToInstant(day, hh * 60 + mm, Z);

test("BL20.2: a row covers a day between its dates; empty dates are open", () => {
  assert.equal(covers({ from: null, to: null }, "2026-12-07"), true);
  assert.equal(covers({ from: "2026-12-07", to: "2026-12-07" }, "2026-12-07"), true);
  assert.equal(covers({ from: "2026-12-08", to: null }, "2026-12-07"), false);
  assert.equal(covers({ from: null, to: "2026-12-06" }, "2026-12-07"), false);
});

test("BL20.2: members on a day, leader first, each once", () => {
  const list = [m("1", "Ben", null, null), m("2", "Anna", "2026-12-07", null, true), m("3", "Ben", "2026-12-07", "2026-12-07"), m("4", "Carl", "2026-12-08", null), m("5", "Dina", null, null, false, "c2")];
  assert.deepEqual(membersOn(list, "c1", "2026-12-07").map((x) => x.memberId), ["Anna", "Ben"]);
  assert.deepEqual(membersOn(list, "c1", "2026-12-08").map((x) => x.memberId), ["Anna", "Ben", "Carl"]);
  assert.deepEqual(membersDuring(list, "c1", ["2026-12-06", "2026-12-07"]).map((x) => x.memberId), ["Anna", "Ben"]);
});

test("intersect keeps only shared time", () => {
  assert.deepEqual(intersect([{ start: 0, end: 10 }, { start: 20, end: 30 }], [{ start: 5, end: 25 }]), [{ start: 5, end: 10 }, { start: 20, end: 25 }]);
  assert.deepEqual(intersect([{ start: 0, end: 10 }], []), []);
});

test("BL20.4, BL20.7: a crew works when all of that day's members work, and is free when all are free", () => {
  const list = [m("1", "anna", null, null, true), m("2", "ben", "2026-12-08", "2026-12-08")];
  const range = { start: at("2026-12-07", 0), end: at("2026-12-09", 0) };
  const times = new Map([
    ["anna", { available: [{ start: at("2026-12-07", 7), end: at("2026-12-07", 15) }, { start: at("2026-12-08", 7), end: at("2026-12-08", 15) }],
      free: [{ start: at("2026-12-07", 7), end: at("2026-12-07", 15) }, { start: at("2026-12-08", 7), end: at("2026-12-08", 15) }] }],
    ["ben", { available: [{ start: at("2026-12-08", 8), end: at("2026-12-08", 16) }], free: [{ start: at("2026-12-08", 8), end: at("2026-12-08", 10) }, { start: at("2026-12-08", 11), end: at("2026-12-08", 16) }] }],
  ]);
  const t = crewTime("c1", list, times, range, Z);
  assert.deepEqual(t.available, [{ start: at("2026-12-07", 7), end: at("2026-12-07", 15) }, { start: at("2026-12-08", 8), end: at("2026-12-08", 15) }]);
  assert.deepEqual(t.free, [{ start: at("2026-12-07", 7), end: at("2026-12-07", 15) }, { start: at("2026-12-08", 8), end: at("2026-12-08", 10) }, { start: at("2026-12-08", 11), end: at("2026-12-08", 15) }]);
  assert.deepEqual(crewTime("c1", [], times, range, Z).available, []);
  assert.deepEqual(crewTime("c1", [m("9", "nobody", null, null)], times, range, Z).available, [], "a member with unknown time counts as not working");
});

test("BL20.4: a crew's bookings become bars by requirement and start", () => {
  const b = (id: string, req: string, start: number, end: number, crewId: string | null = "c1") => ({ id, requirementId: req, crewId, start, end });
  const bars = crewBars([b("1", "r1", 100, 200), b("2", "r1", 100, 180), b("3", "r2", 300, 400), b("4", "r1", 100, 200, "c2"), b("5", "r1", 500, 600)], "c1");
  assert.deepEqual(bars.map((x) => [x.requirementId, x.start, x.end, x.bookings.map((y) => y.id)]), [["r1", 100, 200, ["1", "2"]], ["r2", 300, 400, ["3"]], ["r1", 500, 600, ["5"]]]);
  assert.equal(bars[0].id, "crew:c1:r1:100");
});

test("BL20.5: changing a bar changes every booking by the same amount", () => {
  const H = 3600000;
  const bar = { start: 8 * H, end: 12 * H, bookings: [{ id: "a", start: 8 * H, end: 12 * H }, { id: "b", start: 8 * H, end: 10 * H }] };
  assert.deepEqual(barChanges(bar, 9 * H, 13 * H), [{ id: "a", start: 9 * H, end: 13 * H }, { id: "b", start: 9 * H, end: 11 * H }], "move");
  assert.deepEqual(barChanges(bar, 8 * H, 11 * H), [{ id: "a", start: 8 * H, end: 11 * H }, { id: "b", start: 8 * H, end: 9 * H }], "shorter end");
  assert.deepEqual(barChanges(bar, 8 * H, 9 * H).map((x) => x.end - x.start), [H, 15 * 60000], "keeps 15 minutes");
});

test("BL20.8: assigning days grows and joins rows", () => {
  let id = 0;
  const next = () => `n${++id}`;
  let list: Membership[] = [];
  const apply = (ops: ReturnType<typeof assignOps>) => { list = applyOps(list, ops, next); return ops; };
  assert.deepEqual(apply(assignOps(list, "c1", "anna", "2026-12-07")).map((o) => o.kind), ["create"]);
  assert.deepEqual(apply(assignOps(list, "c1", "anna", "2026-12-08")), [{ kind: "update", id: "n1", from: "2026-12-07", to: "2026-12-08" }]);
  apply(assignOps(list, "c1", "anna", "2026-12-10"));
  assert.deepEqual(apply(assignOps(list, "c1", "anna", "2026-12-09")).map((o) => o.kind), ["update", "delete"]);
  assert.deepEqual(list.map((x) => [x.from, x.to]), [["2026-12-07", "2026-12-10"]]);
  assert.deepEqual(assignOps(list, "c1", "anna", "2026-12-08"), [], "already on the crew");
  assert.deepEqual(assignOps([m("x", "anna", "2026-12-08", null)], "c1", "anna", "2026-12-07"), [{ kind: "update", id: "x", from: "2026-12-07", to: null }]);
});

test("BL20.8: removing a day shrinks, deletes or splits a row", () => {
  const open = [m("x", "anna", null, null, true)];
  assert.deepEqual(removeOps(open, "c1", "anna", "2026-12-09"), [
    { kind: "update", id: "x", from: null, to: "2026-12-08" },
    { kind: "create", crewId: "c1", memberId: "anna", from: "2026-12-10", to: null, leader: true },
  ]);
  assert.deepEqual(removeOps([m("y", "anna", "2026-12-07", "2026-12-07")], "c1", "anna", "2026-12-07"), [{ kind: "delete", id: "y" }]);
  assert.deepEqual(removeOps([m("y", "anna", "2026-12-07", "2026-12-09")], "c1", "anna", "2026-12-07"), [{ kind: "update", id: "y", from: "2026-12-08", to: "2026-12-09" }]);
  assert.deepEqual(removeOps([m("y", "anna", "2026-12-07", "2026-12-09")], "c1", "anna", "2026-12-09"), [{ kind: "update", id: "y", from: "2026-12-07", to: "2026-12-08" }]);
  assert.deepEqual(removeOps(open, "c2", "anna", "2026-12-09"), [], "not on that crew");
});

test("BL20.8: a member on two crews on the same day is marked", () => {
  const list = [m("1", "anna", null, null), m("2", "anna", "2026-12-08", "2026-12-08", false, "c2"), m("3", "ben", null, null)];
  assert.deepEqual([...doubleBooked(list, "2026-12-08")], ["anna"]);
  assert.deepEqual([...doubleBooked(list, "2026-12-07")], []);
});

test("BL20.7: a member with no work hours, such as equipment, counts as always available, less time off and bookings", () => {
  const range = { start: at("2026-12-09", 0), end: at("2026-12-10", 0) };
  const none = { available: [], free: [], timeOff: [{ start: at("2026-12-09", 20), end: at("2026-12-10", 0) }] };
  const t = memberTime(none, false, range, [{ start: at("2026-12-09", 10), end: at("2026-12-09", 12) }]);
  assert.deepEqual(t.available, [{ start: at("2026-12-09", 0), end: at("2026-12-09", 20) }]);
  assert.deepEqual(t.free, [{ start: at("2026-12-09", 0), end: at("2026-12-09", 10) }, { start: at("2026-12-09", 12), end: at("2026-12-09", 20) }]);
  const own = { available: [{ start: at("2026-12-09", 7), end: at("2026-12-09", 15) }], free: [{ start: at("2026-12-09", 7), end: at("2026-12-09", 15) }], timeOff: [] };
  assert.deepEqual(memberTime(own, true, range, []), { available: own.available, free: own.free }, "work hours are kept");
  // With Ben 07–15 and the truck always available, the crew works 07–15 that day.
  const list = [m("1", "ben", null, null), m("2", "truck", "2026-12-09", "2026-12-09")];
  const crew = crewTime("c1", list, new Map([["ben", own], ["truck", memberTime({ available: [], free: [], timeOff: [] }, false, range, [])]]), range, Z);
  assert.deepEqual(crew.available, own.available);
});
