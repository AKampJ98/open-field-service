import { test } from "node:test";
import assert from "node:assert/strict";
import { LOOSE, belongs, cardText, count, firstOpen, overview, planCards, usesCards } from "./linecards";

const incident = (id: string, assetId: string, at: number, more: { primary?: boolean; resolved?: boolean } = {}) =>
  ({ id, assetId, createdOn: `2026-12-29T10:0${at}:00Z`, primary: false, resolved: false, ...more });
const line = (incidentId: string, assetId = "") => ({ incidentId, assetId });

test("cards are for more than one incident", () => {
  assert.equal(usesCards([]), false);
  assert.equal(usesCards([1]), false);
  assert.equal(usesCards([1, 2]), true);
});

test("a card per asset, the primary incident's first, and the lines without an asset last", () => {
  const cards = planCards([incident("i1", "a1", 1), incident("i2", "a2", 2, { primary: true }), incident("i3", "a1", 3)], []);
  assert.deepEqual(cards.map((c) => [c.key, c.incidents.map((i) => i.id)]), [["a2", ["i2"]], ["a1", ["i1", "i3"]], [LOOSE, []]]);
});

test("an incident without an asset gets its own card, after the assets", () => {
  const cards = planCards([incident("i1", "", 1, { primary: true }), incident("i2", "", 2), incident("i3", "a1", 3)], []);
  assert.deepEqual(cards.map((c) => c.key), ["a1", "i1", "i2", LOOSE]);
});

test("an asset only a line names gets a card, once, but not when the line's incident says where it goes", () => {
  const incidents = [incident("i1", "a1", 1), incident("i2", "a2", 2)];
  assert.deepEqual(planCards(incidents, [line("", "a3"), line("gone", "a3"), line("i1", "a4"), line("", "a1")]).map((c) => c.key), ["a1", "a2", "a3", LOOSE]);
});

test("every line is in exactly one place", () => {
  const incidents = [incident("i1", "a1", 1), incident("i2", "a1", 2), incident("i3", "", 3)];
  const lines = [line("i1", "a1"), line("i2", "a1"), line("i2", "a9"), line("i3"), line("", "a1"), line("", "a7"), line("gone", "a1"), line("gone"), line("")];
  const cards = planCards(incidents, lines);
  const places = lines.map((l) => cards.flatMap((c) => [...c.incidents.map((i) => i.id), ""].filter((i) => belongs(l, c, i, incidents)).map((i) => `${c.key}/${i}`)));
  assert.deepEqual(places, [["a1/i1"], ["a1/i2"], ["a1/i2"], ["i3/i3"], ["a1/"], ["a7/"], ["a1/"], [`${LOOSE}/`], [`${LOOSE}/`]]);
});

test("a card's progress", () => {
  const none = { done: 0, total: 0 }, open = { resolved: false }, done = { resolved: true };
  assert.equal(cardText({ done: 1, total: 3 }, { done: 0, total: 2 }, [open]), "1 of 3 tasks done");
  assert.equal(cardText({ done: 1, total: 1 }, none, [done]), "1 of 1 task done · Resolved");
  assert.equal(cardText(none, { done: 1, total: 2 }, [open]), "1 of 2 used");
  assert.equal(cardText({ done: 2, total: 4 }, none, [done, open]), "2 of 4 tasks done · 1 of 2 incidents resolved");
  assert.equal(cardText(none, none, []), "");
  assert.deepEqual(count([{ done: true }, { done: false }]), { done: 1, total: 2 });
});

test("the overview counts assets, and an asset with two incidents once both are resolved", () => {
  const incidents = [incident("i1", "a1", 1, { resolved: true }), incident("i2", "a1", 2), incident("i3", "a2", 3, { resolved: true })];
  assert.deepEqual(overview(planCards(incidents, [])), { title: "2 assets", text: "1 of 2 resolved", done: 1, total: 2 });
});

test("the overview counts incidents when one has no asset", () => {
  const incidents = [incident("i1", "a1", 1, { resolved: true }), incident("i2", "a1", 2), incident("i3", "", 3)];
  assert.deepEqual(overview(planCards(incidents, [])), { title: "3 incidents", text: "1 of 3 resolved", done: 1, total: 3 });
});

test("the first asset that isn't resolved is open; none when all are", () => {
  assert.equal(firstOpen(planCards([incident("i1", "a1", 1, { resolved: true }), incident("i2", "a2", 2)], [])), "a2");
  assert.equal(firstOpen(planCards([incident("i1", "a1", 1, { resolved: true }), incident("i2", "a2", 2, { resolved: true })], [])), "");
});
