// Open Field Service · agreement recurrence editor (D41, BL16.17).
// A field control on the agreement booking setup form, bound to Recurrence Settings, in place of
// Field Service's Booking Recurrence dialog. It shows the pattern as choices, writes Field Service's
// recurrence XML (shared/recurrence.ts) and says in a sentence what the pattern means. The
// booking dates themselves are made by the plugin when the setup is saved (BL16.5–BL16.6).

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { defaultRecurrence, describeRecurrence, parseRecurrence, serializeRecurrence, type Period, type Recurrence } from "../../shared/recurrence";

const weekdayName = (n: number) => new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + n))); // 1 Jan 2023 was a Sunday
const monthName = (n: number) => new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2023, n - 1, 1)));
const dateName = (ymd: string) => new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
const NAMES = { weekday: weekdayName, month: monthName, date: dateName };
const ORDINALS = [[1, "first"], [2, "second"], [3, "third"], [4, "fourth"], [5, "last"]] as const;
const UNITS: Record<Period, [string, string]> = { daily: ["day", "days"], weekly: ["week", "weeks"], monthly: ["month", "months"], yearly: ["year", "years"] };

export class AgreementRecurrence implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private root!: HTMLDivElement;
  private notify!: () => void;
  private context!: ComponentFramework.Context<IInputs>;
  private value: string | null = null;
  private model!: Recurrence;
  /** True while the column is empty and nothing has been chosen: the default is shown but not written. */
  private untouched = false;
  private disabled = false;
  private idSeed = Math.random().toString(36).slice(2, 8);

  public init(context: ComponentFramework.Context<IInputs>, notifyOutputChanged: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.notify = notifyOutputChanged;
    this.root = document.createElement("div");
    this.root.className = "ofs-rec";
    container.appendChild(this.root);
    this.load(context.parameters.recurrence.raw ?? null);
    this.disabled = context.mode.isControlDisabled;
    this.render();
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const raw = context.parameters.recurrence.raw ?? null;
    const disabled = context.mode.isControlDisabled;
    // Redraw only when the value changed from outside, or the form locked or unlocked the field,
    // so typing in a box is never interrupted.
    if (raw !== this.value) { this.load(raw); this.render(); }
    else if (disabled !== this.disabled) { this.disabled = disabled; this.render(); }
  }

  public getOutputs(): IOutputs {
    return { recurrence: this.value ?? undefined };
  }

  public destroy(): void { /* nothing to release */ }

  private load(raw: string | null): void {
    this.value = raw;
    const parsed = parseRecurrence(raw);
    this.untouched = !parsed;
    this.model = parsed ?? defaultRecurrence(new Date());
  }

  /** Applies a change, writes the XML and redraws. */
  private change(apply: (r: Recurrence) => void, redraw = true): void {
    apply(this.model);
    if (this.model.period === "weekly" && this.model.days.length === 0) this.model.days = [new Date().getDay()];
    this.untouched = false;
    this.value = serializeRecurrence(this.model);
    this.notify();
    if (redraw) this.render(); else this.renderSummary();
  }

  private firstDayOfWeek(): number {
    return this.context.userSettings?.dateFormattingInfo?.firstDayOfWeek ?? 1;
  }

  // ---------- Drawing ----------

  private render(): void {
    const r = this.model;
    this.root.replaceChildren();
    this.root.classList.toggle("ofs-rec-disabled", this.disabled);

    // Repeats [Monthly] every [1] month(s)
    const period = select("Repeats", [["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["yearly", "Yearly"]], r.period, (v) => this.change((m) => { m.period = v as Period; }));
    const every = numberInput("Every", r.every, 1, 99, (n) => this.change((m) => { m.every = n; }, false));
    const unit = el("span", "ofs-rec-unit", r.every === 1 ? UNITS[r.period][0] : UNITS[r.period][1]);
    this.root.append(row("Repeats", period, ...(r.period === "daily" && r.dailyWeekdays ? [] : [el("span", "ofs-rec-text", "every"), every, unit])));

    if (r.period === "daily") {
      const name = this.name("daily");
      this.root.append(row("", radio(name, "Every N days", !r.dailyWeekdays, () => this.change((m) => { m.dailyWeekdays = false; }), `every ${r.every === 1 ? "day" : `${r.every} days`}`),
        radio(name, "Every weekday", r.dailyWeekdays, () => this.change((m) => { m.dailyWeekdays = true; }), "every weekday, Monday to Friday")));
    }

    if (r.period === "weekly") {
      const days = el("div", "ofs-rec-days");
      for (let i = 0; i < 7; i++) {
        const d = (this.firstDayOfWeek() + i) % 7;
        days.append(checkbox(weekdayName(d), r.days.includes(d), (on) => this.change((m) => {
          m.days = on ? [...m.days, d] : m.days.filter((x) => x !== d);
        })));
      }
      this.root.append(row("On", days));
    }

    if (r.period === "monthly" || r.period === "yearly") {
      const name = this.name("by");
      if (r.period === "yearly") {
        this.root.append(row("In", select("Month", Array.from({ length: 12 }, (_, i) => [String(i + 1), monthName(i + 1)] as [string, string]), String(r.month),
          (v) => this.change((m) => { m.month = Number(v); }))));
      }
      // The option not chosen is muted, but still works: using its inputs chooses it.
      const byDay = el("span", `ofs-rec-choice${r.byWeekday ? " ofs-rec-inactive" : ""}`);
      byDay.append(radio(name, "On a day of the month", !r.byWeekday, () => this.change((m) => { m.byWeekday = false; }), "on day"),
        numberInput("Day of the month", r.day, 1, 31, (n) => this.change((m) => { m.day = n; m.byWeekday = false; }, false)));
      const byWeekday = el("span", `ofs-rec-choice${r.byWeekday ? "" : " ofs-rec-inactive"}`);
      const ordinal = select("Which", ORDINALS.map(([n, l]) => [String(n), l] as [string, string]), String(r.week), (v) => this.change((m) => { m.week = Number(v); m.byWeekday = true; }));
      const weekday = select("Weekday", Array.from({ length: 7 }, (_, i) => { const d = (this.firstDayOfWeek() + i) % 7; return [String(d), weekdayName(d)] as [string, string]; }), String(r.weekday),
        (v) => this.change((m) => { m.weekday = Number(v); m.byWeekday = true; }));
      byWeekday.append(radio(name, "On a weekday of the month", r.byWeekday, () => this.change((m) => { m.byWeekday = true; }), "on the"), ordinal, weekday);
      this.root.append(row(r.period === "yearly" ? "" : "On", byDay), row("", byWeekday));
    }

    // Starts
    const start = dateInput("Starts", r.start, (v) => this.change((m) => { m.start = v; }, false));
    this.root.append(row("Starts", start, el("span", "ofs-rec-hint", "Empty: the agreement's start date")));

    // Ends
    const endName = this.name("end");
    const endBy = dateInput("End date", r.endBy, (v) => this.change((m) => { m.endBy = v; m.end = "endBy"; }, false));
    const endAfter = numberInput("Number of visits", r.endAfter ?? 10, 1, 999, (n) => this.change((m) => { m.endAfter = n; m.end = "endAfter"; }, false));
    const ends = el("div", "ofs-rec-ends");
    const endOn = el("span", `ofs-rec-choice${r.end === "endBy" ? "" : " ofs-rec-inactive"}`);
    endOn.append(radio(endName, "End on a date", r.end === "endBy", () => this.change((m) => { m.end = "endBy"; if (!m.endBy) m.endBy = m.start; }), "on"), endBy);
    const endCount = el("span", `ofs-rec-choice${r.end === "endAfter" ? "" : " ofs-rec-inactive"}`);
    endCount.append(radio(endName, "End after a number of visits", r.end === "endAfter", () => this.change((m) => { m.end = "endAfter"; if (!m.endAfter) m.endAfter = 10; }), "after"), endAfter, el("span", "ofs-rec-text", "visits"));
    ends.append(radio(endName, "End when the agreement ends", r.end === "noEnd", () => this.change((m) => { m.end = "noEnd"; }), "when the agreement ends"), endOn, endCount);
    this.root.append(row("Ends", ends));

    // Extra visits: one-off dates on top of the pattern (Field Service's Custom Dates)
    const extra = el("div", "ofs-rec-extra");
    for (const d of r.extra) {
      const chip = el("span", "ofs-rec-chip", dateName(d));
      const remove = button("×", `Remove ${dateName(d)}`, () => this.change((m) => { m.extra = m.extra.filter((x) => x !== d); }));
      chip.append(remove);
      extra.append(chip);
    }
    const add = dateInput("Add a date", null, () => undefined);
    const addButton = button("+ Add date", "Add the chosen date", () => {
      if (!add.value) { add.focus(); return; }
      const v = add.value;
      this.change((m) => { if (!m.extra.includes(v)) m.extra = [...m.extra, v].sort(); });
    });
    extra.append(add, addButton);
    this.root.append(row("Extra visits", extra),
      row("", el("span", "ofs-rec-hint", "One-off visits on top of the pattern, such as an extra check before the summer. They count only together with the pattern.")));

    this.root.append(el("div", "ofs-rec-summary"));
    this.renderSummary();
    if (this.disabled) for (const c of Array.from(this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>("input, select, button"))) c.disabled = true;
  }

  private renderSummary(): void {
    const summary = this.root.querySelector(".ofs-rec-summary");
    if (!summary) return;
    summary.textContent = this.untouched
      ? `No recurrence yet: choose when visits happen. Suggested: ${describeRecurrence(this.model, NAMES, this.firstDayOfWeek())}`
      : describeRecurrence(this.model, NAMES, this.firstDayOfWeek());
    summary.classList.toggle("ofs-rec-empty", this.untouched);
    const unit = this.root.querySelector(".ofs-rec-unit");
    if (unit) unit.textContent = this.model.every === 1 ? UNITS[this.model.period][0] : UNITS[this.model.period][1];
  }

  private name(part: string): string {
    return `ofs-rec-${part}-${this.idSeed}`;
  }
}

// ---------- Small DOM helpers ----------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function row(label: string, ...content: Node[]): HTMLDivElement {
  const r = el("div", "ofs-rec-row");
  r.append(el("span", "ofs-rec-label", label), ...content);
  return r;
}

function select(label: string, options: [string, string][], value: string, onChange: (v: string) => void): HTMLSelectElement {
  const s = el("select", "ofs-rec-input");
  s.setAttribute("aria-label", label);
  for (const [v, text] of options) {
    const o = el("option", "", text);
    o.value = v;
    s.append(o);
  }
  s.value = value;
  s.addEventListener("change", () => onChange(s.value));
  return s;
}

function numberInput(label: string, value: number, min: number, max: number, onChange: (n: number) => void): HTMLInputElement {
  const i = el("input", "ofs-rec-input ofs-rec-number");
  i.type = "number";
  i.min = String(min);
  i.max = String(max);
  i.value = String(value);
  i.setAttribute("aria-label", label);
  i.addEventListener("input", () => {
    const n = Number.parseInt(i.value, 10);
    if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
  });
  i.addEventListener("change", () => {
    const n = Math.max(min, Math.min(max, Number.parseInt(i.value, 10) || min));
    i.value = String(n);
    onChange(n);
  });
  return i;
}

function dateInput(label: string, value: string | null, onChange: (v: string | null) => void): HTMLInputElement {
  const i = el("input", "ofs-rec-input");
  i.type = "date";
  i.value = value ?? "";
  i.setAttribute("aria-label", label);
  i.addEventListener("change", () => onChange(i.value || null));
  return i;
}

function radio(name: string, label: string, checked: boolean, onChoose: () => void, text: string): HTMLLabelElement {
  const wrap = el("label", "ofs-rec-radio");
  const i = el("input");
  i.type = "radio";
  i.name = name;
  i.checked = checked;
  i.setAttribute("aria-label", label);
  i.addEventListener("change", () => { if (i.checked) onChoose(); });
  wrap.append(i, document.createTextNode(text));
  return wrap;
}

function checkbox(label: string, checked: boolean, onChange: (on: boolean) => void): HTMLLabelElement {
  const wrap = el("label", `ofs-rec-day${checked ? " ofs-rec-day-on" : ""}`);
  const i = el("input");
  i.type = "checkbox";
  i.checked = checked;
  i.addEventListener("change", () => onChange(i.checked));
  wrap.append(i, document.createTextNode(label.slice(0, 3)));
  wrap.title = label;
  return wrap;
}

function button(text: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", "ofs-rec-btn", text);
  b.type = "button";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
}
