import { test } from "node:test";
import assert from "node:assert/strict";
import { assetFilter, assetLine, byAsset, planIncidents } from "./assets.ts";

const row = (id: string, assetId: string, createdOn: string, primary = false) => ({ id, assetId, createdOn, primary });

test("BL03.17 incidents by asset: the primary's asset first, the rest as added, no asset last", () => {
  const groups = byAsset([row("4", "", "2026-01-01"), row("1", "pump", "2026-01-02"), row("2", "lift", "2026-01-03"), row("3", "pump", "2026-01-04"), row("5", "lift", "2026-01-05", true)]);
  assert.deepEqual(groups.map((g) => [g.assetId, g.rows.map((r) => r.id)]), [["lift", ["5", "2"]], ["pump", ["1", "3"]], ["", ["4"]]]);
  assert.deepEqual(byAsset([]), []);
});

test("BL03.16 the first asset goes on a primary incident of the same type without an asset", () => {
  const empty = { id: "p", typeId: "leak", assetId: "" };
  assert.deepEqual(planIncidents(["a", "b", "c"], "leak", empty), { onPrimary: "a", create: ["b", "c"] });
  assert.deepEqual(planIncidents(["a"], "leak", empty), { onPrimary: "a", create: [] });
  assert.deepEqual(planIncidents(["a", "b"], "inspection", empty), { onPrimary: null, create: ["a", "b"] });
  assert.deepEqual(planIncidents(["a"], "leak", { ...empty, assetId: "x" }), { onPrimary: null, create: ["a"] });
  assert.deepEqual(planIncidents(["a"], "leak", null), { onPrimary: null, create: ["a"] });
  assert.deepEqual(planIncidents([], "leak", empty), { onPrimary: null, create: [] });
});

test("BL03.16 the search reads every word in the name or the tag, and special characters safely", () => {
  assert.equal(assetFilter("", "acc"), "statecode eq 0 and _ofs_account_value eq acc");
  assert.equal(assetFilter("  ", null), "statecode eq 0");
  assert.equal(assetFilter("pump 44", null), "statecode eq 0 and (contains(ofs_name,'pump') or contains(ofs_assettag,'pump')) and (contains(ofs_name,'44') or contains(ofs_assettag,'44'))");
  assert.equal(assetFilter("O'Hara&Co", null), "statecode eq 0 and (contains(ofs_name,'O''Hara%26Co') or contains(ofs_assettag,'O''Hara%26Co'))");
});

test("BL03.17 the line under an asset", () => {
  const a = { tag: "4471", location: "Basement", parent: "Cooling unit", account: "Nordic Pumps A/S" };
  assert.equal(assetLine(a), "4471 · Basement · part of Cooling unit");
  assert.equal(assetLine(a, true), "4471 · Basement · part of Cooling unit · Nordic Pumps A/S");
  assert.equal(assetLine({ tag: "", location: "", parent: "", account: "" }, true), "");
});
