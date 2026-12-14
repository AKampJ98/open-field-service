// Open Field Service · inspection templates (D42, BL17).
// Reads and checks an inspection template's SurveyJS JSON for the designer and the checklist:
// the BL17.2 checks (the same as the plugin's Logic/InspectionTemplate.cs; keep them in step),
// the question kinds the designer offers, the flat question list and answer texts for the PDF,
// unique names, and the one-condition "Shown when" rule. Plain data handling, so it runs in the
// browser and in Node tests.

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Choice = string | number | { value: unknown; text?: unknown; [key: string]: unknown };

export interface Question {
  type: string;
  name: string;
  title?: unknown;
  description?: unknown;
  isRequired?: boolean;
  visibleIf?: string;
  inputType?: string;
  choices?: Choice[];
  columns?: Question[];
  cellType?: string;
  [key: string]: unknown;
}

export interface Page {
  name?: string;
  title?: unknown;
  description?: unknown;
  visibleIf?: string;
  elements?: Question[];
  [key: string]: unknown;
}

export interface Template {
  title?: unknown;
  description?: unknown;
  pages: Page[];
  [key: string]: unknown;
}

export const QUESTION_TYPES = ["text", "comment", "radiogroup", "dropdown", "checkbox", "file", "matrixdynamic"];
export const CELL_TYPES = ["text", "comment", "radiogroup", "dropdown", "checkbox"];
const CHOICE_TYPES = ["radiogroup", "dropdown", "checkbox"];

/** What the designer offers: a SurveyJS type, and for text an input type. */
export type Kind = "text" | "number" | "date" | "datetime" | "time" | "comment" | "radiogroup" | "dropdown" | "checkbox" | "file" | "matrixdynamic";

export const KINDS: { kind: Kind; label: string; cell: boolean }[] = [
  { kind: "text", label: "Text", cell: true },
  { kind: "comment", label: "Multiline text", cell: true },
  { kind: "number", label: "Number", cell: true },
  { kind: "date", label: "Date", cell: true },
  { kind: "datetime", label: "Date and time", cell: true },
  { kind: "time", label: "Time", cell: true },
  { kind: "radiogroup", label: "Choice", cell: true },
  { kind: "dropdown", label: "Drop-down", cell: true },
  { kind: "checkbox", label: "Multiple choice", cell: true },
  { kind: "file", label: "Photo or file", cell: false },
  { kind: "matrixdynamic", label: "Repeating table", cell: false },
];

const INPUT_KIND: Record<string, Kind> = { number: "number", date: "date", "datetime-local": "datetime", time: "time" };
const KIND_INPUT: Partial<Record<Kind, string>> = { number: "number", date: "date", datetime: "datetime-local", time: "time" };

/** The kind of a question, or of a table column (whose type is its cellType). */
export function kindOf(q: Question, cellDefault?: string): Kind {
  const type = cellDefault !== undefined ? (q.cellType ?? cellDefault) : q.type;
  if (type === "text") return INPUT_KIND[q.inputType ?? ""] ?? "text";
  return (type as Kind) ?? "text";
}

export const kindLabel = (kind: Kind) => KINDS.find((k) => k.kind === kind)?.label ?? kind;
export const isChoiceKind = (kind: Kind) => kind === "radiogroup" || kind === "dropdown" || kind === "checkbox";

/**
 * Changes a question (or, with asColumn, a table column) to another kind: its type or cellType
 * and input type, choices or columns when the new kind needs them, and nothing that no longer
 * applies. Other properties stay.
 */
export function applyKind(q: Question, kind: Kind, asColumn = false): void {
  const base = KIND_INPUT[kind] || kind === "text" ? "text" : kind;
  if (asColumn) q.cellType = base; else q.type = base;
  if (KIND_INPUT[kind]) q.inputType = KIND_INPUT[kind]; else delete q.inputType;
  if (kind !== "number") { delete q.min; delete q.max; }
  if (kind !== "comment") delete q.rows;
  if (kind !== "text") delete q.placeholder;
  if (isChoiceKind(kind)) { if (!Array.isArray(q.choices) || q.choices.length === 0) q.choices = ["Yes", "No"]; }
  else delete q.choices;
  if (kind !== "file") { delete q.allowMultiple; delete q.acceptedTypes; }
  if (kind === "matrixdynamic") {
    if (!Array.isArray(q.columns) || q.columns.length === 0) q.columns = [{ name: "item", title: "Item", cellType: "text" } as Question];
    if (q.rowCount === undefined) q.rowCount = 1;
  } else {
    for (const k of ["columns", "rowCount", "minRowCount", "maxRowCount", "addRowText", "removeRowText", "displayMode", "cellType"]) if (!asColumn || k !== "cellType") delete q[k];
  }
}

/** A plain or translated text ({ "default": …, "da": … }). */
export function textOf(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() ? value : undefined;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (typeof o.default === "string" && o.default.trim()) return o.default;
    for (const v of Object.values(o)) if (typeof v === "string" && v.trim()) return v;
  }
  return undefined;
}

const scalar = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
};

/** Choice value → text. */
export function choiceMap(choices: Choice[] | undefined): Map<string, string> | undefined {
  if (!Array.isArray(choices) || choices.length === 0) return undefined;
  const m = new Map<string, string>();
  for (const c of choices) {
    if (c && typeof c === "object") { const v = scalar(c.value); if (v !== null) m.set(v, textOf(c.text) ?? v); }
    else { const v = scalar(c); if (v !== null) m.set(v, v); }
  }
  return m;
}

/** Reads a template's JSON, or null when it isn't a JSON object. */
export function readTemplate(json: string | null | undefined): Template | null {
  if (!json || !json.trim()) return null;
  try {
    const t = JSON.parse(json);
    return t && typeof t === "object" && !Array.isArray(t) ? (t as Template) : null;
  } catch { return null; }
}

/** The BL17.2 checks: problems with the template, each naming the question. Empty when it can be published. */
export function checkTemplate(input: string | Template | null | undefined): string[] {
  let t: Template | null;
  if (typeof input === "string") {
    try { t = JSON.parse(input); } catch (e) { return [`The template isn't valid JSON: ${(e as Error).message}`]; }
  } else t = input ?? null;
  const pages = t && typeof t === "object" ? (t as Template).pages : null;
  if (!Array.isArray(pages) || pages.length === 0) return ["The template has no pages."];
  const problems: string[] = [];
  const names = new Set<string>();
  let questions = 0;
  pages.forEach((p, i) => {
    const elements = p && Array.isArray(p.elements) ? p.elements : [];
    for (const q of elements) {
      const pageNo = i + 1;
      if (!q || typeof q !== "object") { problems.push(`Page ${pageNo} has an element that isn't a question.`); continue; }
      const label = q.name ? `Question "${q.name}"` : `A question on page ${pageNo}`;
      if (!q.type) { problems.push(`${label} has no type.`); continue; }
      if (!QUESTION_TYPES.includes(q.type)) { problems.push(`${label}: the type "${q.type}" isn't supported.`); continue; }
      if (typeof q.name !== "string" || !q.name.trim()) { problems.push(`A ${q.type} question on page ${pageNo} has no name.`); continue; }
      if (names.has(q.name)) { problems.push(`The name "${q.name}" is used by two questions. Each question needs its own name.`); continue; }
      names.add(q.name);
      if (q.type === "matrixdynamic") {
        if (!Array.isArray(q.columns) || q.columns.length === 0) { problems.push(`${label} is a repeating table without columns.`); continue; }
        const colNames = new Set<string>();
        for (const c of q.columns) {
          if (!c || typeof c.name !== "string" || !c.name.trim()) { problems.push(`${label} has a column without a name.`); continue; }
          if (colNames.has(c.name)) { problems.push(`${label}: the column name "${c.name}" is used twice.`); continue; }
          colNames.add(c.name);
          const cellType = c.cellType ?? q.cellType ?? "dropdown";
          if (!CELL_TYPES.includes(cellType)) { problems.push(`${label}, column "${c.name}": the type "${cellType}" isn't supported.`); continue; }
          const choices = c.choices ?? (q.choices as Choice[] | undefined);
          if (CHOICE_TYPES.includes(cellType) && (!Array.isArray(choices) || choices.length === 0) && c.choicesFromQuestion === undefined) {
            problems.push(`${label}, column "${c.name}" has no choices.`); continue;
          }
          questions++;
        }
        continue;
      }
      if (CHOICE_TYPES.includes(q.type) && (!Array.isArray(q.choices) || q.choices.length === 0) && q.choicesFromQuestion === undefined) {
        problems.push(`${label} has no choices.`); continue;
      }
      questions++;
    }
  });
  if (questions === 0 && problems.length === 0) problems.push("The template has no questions.");
  return problems;
}

export interface FlatQuestion {
  /** "pressure", or "table.column". */
  name: string;
  /** The answer's key: the question's name, or the column's name in a table row. */
  key: string;
  /** For a table column: the table's name. */
  table?: string;
  title: string;
  kind: Kind;
  choices?: Map<string, string>;
  /** Every choice value is a number, such as a rating from 1 to 6. */
  numericChoices: boolean;
}

/** Every question and table column in order, as the analysis rows and the PDF see them. */
export function flatten(t: Template | null): FlatQuestion[] {
  const out: FlatQuestion[] = [];
  for (const p of t?.pages ?? []) for (const q of p?.elements ?? []) {
    if (!q || !QUESTION_TYPES.includes(q.type) || !q.name) continue;
    if (q.type === "matrixdynamic") {
      const tableTitle = textOf(q.title) ?? q.name;
      for (const c of q.columns ?? []) {
        if (!c?.name) continue;
        const choices = choiceMap(c.choices ?? (q.choices as Choice[] | undefined));
        out.push({ name: `${q.name}.${c.name}`, key: c.name, table: q.name, title: `${tableTitle} › ${textOf(c.title) ?? c.name}`,
          kind: kindOf(c, q.cellType ?? "dropdown"), choices, numericChoices: isNumeric(choices) });
      }
      continue;
    }
    const choices = choiceMap(q.choices);
    out.push({ name: q.name, key: q.name, title: textOf(q.title) ?? q.name, kind: kindOf(q), choices, numericChoices: isNumeric(choices) });
  }
  return out;
}

const isNumeric = (m: Map<string, string> | undefined) => !!m && m.size > 0 && [...m.keys()].every((k) => k.trim() !== "" && !isNaN(Number(k)));

/** An answer as text: choice texts, file names, numbers and texts as written; null when unanswered. */
export function answerText(q: { kind: Kind; choices?: Map<string, string> }, value: unknown, otherComment?: unknown): string | null {
  const one = (v: unknown): string | null => {
    const s = scalar(v);
    if (s === null) return null;
    if (s === "other" && typeof otherComment === "string" && otherComment.trim() && !q.choices?.has("other")) return `Other: ${otherComment}`;
    return q.choices?.get(s) ?? s;
  };
  if (value === null || value === undefined || value === "") return null;
  if (Array.isArray(value)) {
    const parts = q.kind === "file"
      ? value.map((f) => (f && typeof f === "object" ? scalar((f as Record<string, unknown>).name) : null))
      : value.map(one);
    const text = parts.filter((s): s is string => !!s).join(", ");
    return text || null;
  }
  if (typeof value === "object") return null;
  return one(value);
}

/** Every question name in the template. */
export function allNames(t: Template | null): Set<string> {
  const s = new Set<string>();
  for (const p of t?.pages ?? []) for (const q of p?.elements ?? []) if (q?.name) s.add(q.name);
  return s;
}

/** A name made from a text: lower case letters, digits and underscores, unique among taken. */
export function uniqueName(text: string, taken: Set<string>, fallback = "question"): string {
  const base = (text ?? "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[æÆ]/g, "ae").replace(/[øØ]/g, "oe").replace(/[åÅ]/g, "aa").replace(/ß/g, "ss")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40).replace(/_+$/g, "") || fallback;
  let name = base, n = 2;
  while (taken.has(name)) name = `${base}_${n++}`;
  return name;
}

// ---------- Shown when: one condition ----------

export type Operator = "is" | "isnot" | "contains" | "answered" | "empty";
export interface Condition { question: string; op: Operator; value?: string }

export const OPERATORS: { op: Operator; label: string; needsValue: boolean }[] = [
  { op: "is", label: "is", needsValue: true },
  { op: "isnot", label: "is not", needsValue: true },
  { op: "contains", label: "contains", needsValue: true },
  { op: "answered", label: "is answered", needsValue: false },
  { op: "empty", label: "is empty", needsValue: false },
];

const QUOTED = String.raw`'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"`;
const SIMPLE = new RegExp(String.raw`^\s*\{([A-Za-z0-9_.\-]+)\}\s*(?:(=|<>|!=|contains)\s*(?:${QUOTED}|(-?\d+(?:\.\d+)?))|(notempty|empty))\s*$`, "i");

/** The one-condition form of a rule, or null when it is empty or more than one condition. */
export function parseCondition(expression: string | undefined | null): Condition | null {
  if (!expression || !expression.trim()) return null;
  const m = SIMPLE.exec(expression);
  if (!m) return null;
  const [, question, operator, single, double, number, emptiness] = m;
  if (emptiness) return { question, op: emptiness.toLowerCase() === "notempty" ? "answered" : "empty" };
  const value = (single ?? double ?? number ?? "").replace(/\\(.)/g, "$1");
  const op: Operator = operator.toLowerCase() === "contains" ? "contains" : operator === "=" ? "is" : "isnot";
  return { question, op, value };
}

/** A rule's expression for one condition. */
export function buildCondition(c: Condition): string {
  const q = `{${c.question}}`;
  if (c.op === "answered") return `${q} notempty`;
  if (c.op === "empty") return `${q} empty`;
  const v = c.value ?? "";
  const quoted = v.includes("'") ? `"${v.replace(/(["\\])/g, "\\$1")}"` : `'${v.replace(/\\/g, "\\\\")}'`;
  const op = c.op === "is" ? "=" : c.op === "isnot" ? "<>" : "contains";
  return `${q} ${op} ${quoted}`;
}
