// Tests for inspection templates (BL17). Run with the other shared tests:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answerText, applyKind, buildCondition, checkTemplate, flatten, kindOf, parseCondition, uniqueName, allNames, readTemplate,
  type Question, type Template,
} from "./inspection.ts";

const page = (elements: unknown[]) => JSON.stringify({ pages: [{ name: "p", elements }] });

test("accepts a template with every supported type, a table and Field Service's own properties", () => {
  const t = {
    title: "Lift check", myShowQuestionNumbers: true, defaultLocale: "1030",
    pages: [{ name: "p1", elements: [
      { type: "text", name: "a" }, { type: "text", inputType: "number", name: "b" }, { type: "comment", name: "c" },
      { type: "radiogroup", name: "d", choices: ["Yes", "No"] }, { type: "dropdown", name: "e", choices: [{ value: "1", text: "1 – New" }] },
      { type: "checkbox", name: "f", choices: ["Oil"] }, { type: "file", name: "g" },
      { type: "matrixdynamic", name: "h", displayMode: "list", columns: [{ name: "x", cellType: "text" }, { name: "y", cellType: "checkbox", choices: ["OK"] }] },
    ] }],
  };
  assert.deepEqual(checkTemplate(JSON.stringify(t)), []);
});

test("names each problem the plugin also refuses (BL17.2)", () => {
  assert.deepEqual(checkTemplate("{ nope"), [checkTemplate("{ nope")[0]]);
  assert.match(checkTemplate("{ nope")[0], /^The template isn't valid JSON/);
  assert.deepEqual(checkTemplate("{}"), ["The template has no pages."]);
  assert.deepEqual(checkTemplate(page([])), ["The template has no questions."]);
  assert.deepEqual(checkTemplate(page([{ type: "boolean", name: "b" }])), ['Question "b": the type "boolean" isn\'t supported.']);
  assert.deepEqual(checkTemplate(page([{ type: "text" }])), ["A text question on page 1 has no name."]);
  assert.deepEqual(checkTemplate(page([{ type: "text", name: "a" }, { type: "comment", name: "a" }])), ['The name "a" is used by two questions. Each question needs its own name.']);
  assert.deepEqual(checkTemplate(page([{ type: "dropdown", name: "c" }])), ['Question "c" has no choices.']);
  assert.deepEqual(checkTemplate(page([{ type: "matrixdynamic", name: "m" }])), ['Question "m" is a repeating table without columns.']);
  assert.deepEqual(checkTemplate(page([{ type: "matrixdynamic", name: "m", columns: [{ name: "a", cellType: "file" }] }])), ['Question "m", column "a": the type "file" isn\'t supported.']);
  assert.deepEqual(checkTemplate(page([{ type: "matrixdynamic", name: "m", columns: [{ name: "a" }] }])), ['Question "m", column "a" has no choices.'], "a column is a drop-down by default");
  assert.deepEqual(checkTemplate(page([{ type: "matrixdynamic", name: "m", choices: ["A"], columns: [{ name: "a" }] }])), [], "table-level choices count");
});

test("flattens questions and table columns in order, with kinds and choices", () => {
  const t = readTemplate(page([
    { type: "dropdown", name: "cond", title: "Condition", choices: [{ value: "1", text: "1 – New" }, { value: "2", text: "2 – Good" }] },
    { type: "matrixdynamic", name: "m", title: "Machines", cellType: "text", columns: [{ name: "kind", title: "Machine", cellType: "dropdown", choices: ["Fryer"] }, { name: "ma", inputType: "number" }] },
  ]));
  const f = flatten(t);
  assert.deepEqual(f.map((q) => [q.name, q.key, q.table, q.title, q.kind, q.numericChoices]), [
    ["cond", "cond", undefined, "Condition", "dropdown", true],
    ["m.kind", "kind", "m", "Machines › Machine", "dropdown", false],
    ["m.ma", "ma", "m", "Machines › ma", "number", false],
  ]);
});

test("answer texts follow the plugin's analysis rows (BL17.10)", () => {
  const choice = { kind: "checkbox" as const, choices: new Map([["oil", "Oil"], ["filter", "Filter"]]) };
  assert.equal(answerText(choice, ["oil", "filter"]), "Oil, Filter");
  assert.equal(answerText({ kind: "radiogroup", choices: new Map([["1", "1 – New"]]) }, "1"), "1 – New");
  assert.equal(answerText({ kind: "radiogroup", choices: new Map([["a", "A"]]) }, "other", "Broken hinge"), "Other: Broken hinge");
  assert.equal(answerText({ kind: "file" }, [{ name: "door.jpg", content: "x" }, { name: "b.pdf" }]), "door.jpg, b.pdf");
  assert.equal(answerText({ kind: "number" }, 4.5), "4.5");
  assert.equal(answerText({ kind: "text" }, true), "Yes");
  assert.equal(answerText({ kind: "text" }, ""), null);
  assert.equal(answerText({ kind: "checkbox" }, []), null);
});

test("changing a question's kind keeps what applies and adds what the new kind needs", () => {
  const q: Question = { type: "text", name: "a", title: "A", isRequired: true, placeholder: "x" };
  applyKind(q, "radiogroup");
  assert.deepEqual(q, { type: "radiogroup", name: "a", title: "A", isRequired: true, choices: ["Yes", "No"] });
  applyKind(q, "number");
  assert.deepEqual(q, { type: "text", inputType: "number", name: "a", title: "A", isRequired: true });
  assert.equal(kindOf(q), "number");
  applyKind(q, "matrixdynamic");
  assert.equal(q.type, "matrixdynamic");
  assert.equal(q.columns?.length, 1);
  applyKind(q, "comment");
  assert.deepEqual(Object.keys(q).sort(), ["isRequired", "name", "title", "type"]);
  const col: Question = { name: "c", type: "", cellType: "dropdown", choices: ["A"] };
  applyKind(col, "date", true);
  assert.deepEqual([col.cellType, col.inputType, col.choices, kindOf(col, "dropdown")], ["text", "date", undefined, "date"]);
});

test("one-condition rules read and write SurveyJS expressions", () => {
  assert.deepEqual(parseCondition("{doors} = 'No'"), { question: "doors", op: "is", value: "No" });
  assert.deepEqual(parseCondition("{doors} <> \"Ja\""), { question: "doors", op: "isnot", value: "Ja" });
  assert.deepEqual(parseCondition("{parts} contains 'Oil'"), { question: "parts", op: "contains", value: "Oil" });
  assert.deepEqual(parseCondition("{row.kind} notempty"), { question: "row.kind", op: "answered" });
  assert.deepEqual(parseCondition("{a} empty"), { question: "a", op: "empty" });
  assert.deepEqual(parseCondition("{rating} = 3"), { question: "rating", op: "is", value: "3" });
  assert.equal(parseCondition("{a} = 'x' and {b} = 'y'"), null, "two conditions are edited as text");
  assert.equal(parseCondition(""), null);
  for (const c of [{ question: "a", op: "is", value: "It's" }, { question: "a", op: "isnot", value: "No" }, { question: "row.k", op: "answered" }] as const) {
    assert.deepEqual(parseCondition(buildCondition(c)), c);
  }
});

test("names from question texts are readable and unique", () => {
  const taken = new Set(["doors_close"]);
  assert.equal(uniqueName("Doors close?", taken), "doors_close_2");
  assert.equal(uniqueName("Tilstand før/efter", new Set()), "tilstand_foer_efter");
  assert.equal(uniqueName("???", new Set()), "question");
  const t: Template = { pages: [{ elements: [{ type: "text", name: "a" }] }, { elements: [{ type: "text", name: "b" }] }] };
  assert.deepEqual([...allNames(t)], ["a", "b"]);
});
