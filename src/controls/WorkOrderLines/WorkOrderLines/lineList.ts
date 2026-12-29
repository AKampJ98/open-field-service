// One kind of a work order's lines (D49): its service tasks, products or services, read once and drawn in one or more panels.
// - Tasks: tick sets % Complete to 100, untick back to 0. A task with an inspection shows a checklist
//   icon and is ticked by its checklist only (BL17.7); tapping it opens the task.
// - Products and services: tick sets Line Status to Used, untick back to Estimated (BL08). Products have
//   − / + for Quantity, within the product's Decimals Supported (BL08.4).
// - One column chosen by whoever configures the form can be edited on every row, such as a task's Description.
// - + Add picks several at once; new lines are Used and get the product's unit and price (BL08.3,
//   BL08.9), new tasks their task type's name, duration, description and inspection (BL17.4). Form
//   scripts don't run here, so the control sets these itself. Scan adds a product by its Product ID (BL08.12).
// - Tapping a row opens the record in a dialog. Lines added from a booking get that booking (BL08.6), and lines
//   added on an asset's card its incident and asset (BL08.15).

import { IInputs } from "./generated/ManifestTypes";
import { FORMATTED, cleanId, el } from "../../shared/dom";
import { num } from "../../shared/assetdata";
import { fit, icon, progressBar } from "./ui";
import { ESTIMATED, USED, PRODUCT_TYPES, durationText, parseQuantity, stepQuantity, quantityText, matches, progressText, isDone, stepDuration, parseDuration, hoursText, type Pickable } from "../../shared/lines";

export type Kind = "tasks" | "products" | "services";
type Entity = ComponentFramework.WebApi.Entity;

interface Spec {
  table: string; label: string; noun: string; plural: string; select: string[];
  /** The line's product or service lookup, for products and services. */
  itemColumn?: string; itemNav?: string;
}

/** What every line is sorted and placed by. */
const PLACE = ["ofs_lineorder", "createdon", "_ofs_workorderincident_value", "_ofs_customerasset_value"];

const SPECS: Record<Kind, Spec> = {
  tasks: { table: "ofs_workorderservicetask", label: "Service tasks", noun: "service task", plural: "service tasks",
    select: ["ofs_name", "_ofs_tasktype_value", "ofs_percentcomplete", "ofs_estimatedduration", "ofs_inspectionenabled", "_ofs_inspection_value", ...PLACE] },
  products: { table: "ofs_workorderproduct", label: "Products", noun: "product", plural: "products", itemColumn: "_ofs_product_value", itemNav: "ofs_Product",
    select: ["ofs_name", "_ofs_product_value", "ofs_quantity", "_ofs_unit_value", "ofs_linestatus", "ofs_unitamount", "ofs_totalamount", "_ofs_warehouse_value", ...PLACE] },
  services: { table: "ofs_workorderservice", label: "Services", noun: "service", plural: "services", itemColumn: "_ofs_service_value", itemNav: "ofs_Service",
    select: ["ofs_name", "_ofs_service_value", "ofs_duration", "ofs_estimateduration", "_ofs_unit_value", "ofs_linestatus", "ofs_unitamount", "ofs_totalamount", ...PLACE] },
};

const MAX_PICKABLE = 5000; // as Field Service's multi-add panel offline

export interface Line {
  /** The incident it came from and that incident's asset; empty for lines added to the whole work order. */
  incidentId: string; assetId: string;
  id: string; name: string; done: boolean; inspection: boolean; minutes: number | null;
  /** A service's Estimate Duration; minutes is its Duration, the actual one. */
  estimate: number | null;
  quantity: number | null; unit: string; amount: number | null; itemId: string; edit: unknown;
  /** A product's Warehouse, by name (D50); empty for services and tasks. */
  warehouse: string;
  /** The line's currency symbol, read from its Unit Amount: Total Amount is a decimal formula column without one. */
  symbol: string;
}

interface Item extends Pickable {
  sub: string; checklist: boolean; unitId?: string; price?: number | null; minutes?: number | null; description?: string; inspectionId?: string;
}

interface EditMeta {
  column: string; label: string; type: "text" | "memo" | "number" | "choice" | "boolean";
  max?: number; options?: { value: number; label: string }[]; integer?: boolean; suffix?: string;
}

interface RowView {
  el: HTMLElement; tick: HTMLButtonElement; meta: HTMLElement; qty?: HTMLInputElement; qtyNote?: HTMLElement;
  dur?: HTMLInputElement; durNote?: HTMLElement; durHint?: HTMLElement;
}

/** "€" from "€120.00", "kr." from "120,00 kr.": what is left of a formatted money value without its number. */
const currencySymbol = (formatted: unknown): string => String(formatted ?? "").replace(/[\d\s\u00a0.,'’()+-]/g, "");

/** What a list needs of the control around it. */
export interface Owner {
  readonly context: ComponentFramework.Context<IInputs>;
  readonly workOrderId: string;
  /** The booking around the work order, when the control sits on a booking's form component (BL08.6). */
  readonly bookingId: string;
  readonly readOnly: boolean;
  /** Reads the lines again, after one was added or opened. */
  reload(): Promise<void>;
  /** A line was ticked or unticked. */
  progress(): void;
}
/** Where a new line goes: under an incident, its asset, or, with neither, on the work order only. */
export interface Target { incidentId: string; assetId: string; label: string }
interface Panel { root: HTMLElement; header: HTMLElement; alert: HTMLElement; lines: Line[]; target: Target | null; canAdd: boolean }

export class LineList {
  public lines: Line[] = [];
  /** Why the lines couldn't be read; empty when they were. */
  public message = "";
  private readonly spec: Spec;
  private panels: Panel[] = [];
  private views = new Map<string, RowView>();
  private decimals = new Map<string, number>();
  private edit: EditMeta | null = null;
  private saveTimers = new Map<string, number>();
  private sheet: HTMLElement | null = null;

  public constructor(private readonly owner: Owner, public readonly kind: Kind, private readonly editColumn: string) {
    this.spec = SPECS[kind];
  }

  private get context(): ComponentFramework.Context<IInputs> { return this.owner.context; }
  private get readOnly(): boolean { return this.owner.readOnly; }

  public dispose(): void {
    this.saveTimers.forEach((t) => window.clearTimeout(t));
    this.closeSheet();
  }

  // ---- Data ----

  /** Reads the work order's lines; what couldn't be read is in the list's message. */
  public async read(): Promise<{ lines: Line[]; message: string }> {
    try {
      const select = [...this.spec.select, ...(this.edit && !this.spec.select.includes(this.edit.column) ? [this.edit.column] : [])];
      const filter = `_ofs_workorder_value eq ${this.owner.workOrderId} and statecode eq 0`;
      const res = await this.context.webAPI.retrieveMultipleRecords(this.spec.table, `?$select=${select.join(",")}&$filter=${filter}`);
      const lines = res.entities.slice().sort((a, b) =>
        (num(a.ofs_lineorder) ?? Number.MAX_SAFE_INTEGER) - (num(b.ofs_lineorder) ?? Number.MAX_SAFE_INTEGER) ||
        String(a.createdon ?? "").localeCompare(String(b.createdon ?? ""))).map((r) => this.toLine(r));
      if (this.kind === "products") await this.loadDecimals(lines);
      return { lines, message: "" };
    } catch (e) {
      return { lines: this.lines, message: `Couldn't load the ${this.spec.plural}. ${this.errorText(e)}` };
    }
  }

  private toLine(r: Entity): Line {
    const id = cleanId(r[`${this.spec.table}id`]);
    // A line without a name shows its task type, product or service.
    const fallback = this.kind === "tasks" ? r[`_ofs_tasktype_value${FORMATTED}`] : r[`${this.spec.itemColumn}${FORMATTED}`];
    const name = String(r.ofs_name || fallback || `Unnamed ${this.spec.noun}`);
    const base = { id, name, incidentId: cleanId(r._ofs_workorderincident_value), assetId: cleanId(r._ofs_customerasset_value), edit: this.edit ? r[this.edit.column] : undefined, itemId: "", quantity: null, unit: "", warehouse: "", amount: null, minutes: null, estimate: null, inspection: false, done: false, symbol: "" };
    if (this.kind === "tasks") {
      return { ...base, done: isDone(num(r.ofs_percentcomplete)), inspection: r.ofs_inspectionenabled === true || !!r._ofs_inspection_value, minutes: num(r.ofs_estimatedduration) };
    }
    return {
      ...base,
      itemId: cleanId(r[this.spec.itemColumn as string]),
      done: r.ofs_linestatus === USED,
      quantity: num(r.ofs_quantity),
      minutes: num(r.ofs_duration),
      estimate: num(r.ofs_estimateduration),
      unit: String(r[`_ofs_unit_value${FORMATTED}`] ?? ""),
      warehouse: String(r[`_ofs_warehouse_value${FORMATTED}`] ?? ""),
      amount: num(r.ofs_totalamount),
      symbol: currencySymbol(r[`ofs_unitamount${FORMATTED}`]),
    };
  }

  /** Each product's Decimals Supported (BL08.4); 2 when not set, as on the form. */
  private async loadDecimals(lines: Line[]): Promise<void> {
    const ids = [...new Set(lines.map((l) => l.itemId).filter((id) => id && !this.decimals.has(id)))];
    if (!ids.length) return;
    try {
      const res = await this.context.webAPI.retrieveMultipleRecords("ofs_product",
        `?$select=ofs_productid,ofs_quantitydecimal&$filter=${ids.map((id) => `ofs_productid eq ${id}`).join(" or ")}`);
      for (const p of res.entities) this.decimals.set(cleanId(p.ofs_productid), num(p.ofs_quantitydecimal) ?? 2);
    } catch { /* the default applies */ }
  }

  /** The Editable column's type and label, so the row shows the right input. */
  public async loadEditMeta(): Promise<void> {
    if (!this.editColumn) return;
    try {
      const md = await this.context.utils.getEntityMetadata(this.spec.table, [this.editColumn]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const attrs: any = md.Attributes;
      const a = attrs?.get?.(this.editColumn) ?? attrs?.[this.editColumn];
      if (!a) throw new Error("not found");
      const d = a.attributeDescriptor ?? a;
      const type: number = a.AttributeType ?? d.Type;
      const label = String(a.DisplayName ?? d.DisplayName ?? this.editColumn);
      const options = (d.OptionSet ?? a.OptionSet ?? []).map((o: { Value: number; Label: string }) => ({ value: o.Value, label: o.Label }));
      const format = String(d.Format ?? "").toLowerCase();
      const meta: Record<number, EditMeta["type"]> = { 0: "boolean", 3: "number", 4: "number", 5: "number", 7: "memo", 8: "number", 11: "choice", 14: "text" };
      if (!(type in meta)) {
        console.warn(`Work Order Lines: ${this.editColumn} has a column type the row can't edit; it is left out.`);
        return;
      }
      this.edit = {
        column: this.editColumn, label, type: meta[type], max: num(d.MaxLength) ?? undefined, options,
        integer: type === 5, suffix: format === "duration" ? "min" : undefined,
      };
    } catch {
      console.warn(`Work Order Lines: the column ${this.editColumn} wasn't found on ${this.spec.table}; it is left out.`);
    }
  }

  private async update(line: Line, values: Entity): Promise<boolean> {
    try {
      await this.context.webAPI.updateRecord(this.spec.table, line.id, values);
      return true;
    } catch (e) {
      this.showError(`Couldn't save ${line.name}. ${this.errorText(e)}`, this.panelOf(line));
      return false;
    }
  }

  /** The total after a change: a formula column the server works out (offline it follows when the phone syncs). */
  private async refreshAmount(line: Line): Promise<void> {
    try {
      const r = await this.context.webAPI.retrieveRecord(this.spec.table, line.id, "?$select=ofs_totalamount");
      line.amount = num(r.ofs_totalamount);
      this.updateRow(line);
    } catch { /* keeps the old total */ }
  }

  private money(value: number, symbol: string): string {
    return symbol ? this.context.formatting.formatCurrency(value, 2, symbol) : this.context.formatting.formatCurrency(value, 2);
  }

  private errorText(e: unknown): string {
    const m = (e as { message?: string })?.message;
    return m ? String(m) : "";
  }

  // ---- Rendering ----

  /** Forgets the panels drawn before, ahead of drawing them again. */
  public clear(): void {
    this.panels = [];
    this.views.clear();
  }

  /** All the work order's lines in a bordered panel of their own. */
  public panel(loaded: boolean): HTMLElement {
    const p = this.newPanel(`ofs-wol ofs-wol-${this.kind}`, this.lines, null, true);
    const list = el("div", "ofs-wol-list");
    list.setAttribute("role", "list");
    p.root.append(list);
    if (this.message) this.showError(this.message, p, false);
    if (!loaded) list.append(el("div", "ofs-wol-empty", "Loading…"));
    else if (!this.owner.workOrderId) list.append(el("div", "ofs-wol-empty", "Save the work order first."));
    else if (!this.lines.length) list.append(el("div", "ofs-wol-empty", this.readOnly ? `No ${this.spec.plural}.` : `No ${this.spec.plural} yet. Add them with + Add.`));
    else for (const line of this.lines) list.append(this.renderRow(line));
    return p.root;
  }

  /** Some of the lines, inside an asset's card; what is added there gets the target's incident and asset. */
  public part(lines: Line[], target: Target, canAdd: boolean): HTMLElement {
    const p = this.newPanel(`ofs-wol-part ofs-wol-${this.kind}`, lines, target, canAdd);
    if (lines.length) {
      const list = el("div", "ofs-wol-list");
      list.setAttribute("role", "list");
      list.append(...lines.map((l) => this.renderRow(l)));
      p.root.append(list);
    }
    return p.root;
  }

  private newPanel(cls: string, lines: Line[], target: Target | null, canAdd: boolean): Panel {
    const p: Panel = { root: el("div", cls), header: el("div", "ofs-wol-head"), alert: el("div", "ofs-wol-alert"), lines, target, canAdd };
    p.alert.setAttribute("role", "alert");
    p.root.append(p.header, p.alert);
    this.panels.push(p);
    this.renderHeader(p);
    return p;
  }

  private panelOf(line: Line): Panel | undefined { return this.panels.find((p) => p.lines.includes(line)); }

  private renderHeader(p: Panel): void {
    p.header.replaceChildren();
    const titles = el("div", "ofs-wol-titles");
    titles.append(el("div", "ofs-wol-title", this.spec.label));
    const done = p.lines.filter((l) => l.done).length;
    const count = el("div", "ofs-wol-count", progressText(done, p.lines.length, this.kind));
    titles.append(count);
    const actions = el("div", "ofs-wol-actions");
    const to = p.target ? ` to ${p.target.label}` : "";
    if (!this.readOnly && p.canAdd) {
      const add = this.button("Add", "plus", p.target ? "ofs-wol-btn" : "ofs-wol-btn ofs-wol-btn-primary");
      add.setAttribute("aria-label", `Add ${this.spec.plural}${to}`);
      add.addEventListener("click", () => void this.openSheet(p));
      actions.append(add);
      // Scan needs the device's camera: phones and tablets (BL08.12).
      const formFactor = this.context.client.getFormFactor();
      if (this.kind === "products" && (formFactor === 2 || formFactor === 3)) {
        const scan = this.button("Scan", "scan", "ofs-wol-btn");
        scan.setAttribute("aria-label", `Scan a product${to}`);
        scan.addEventListener("click", () => void this.scan(p));
        actions.append(scan);
      }
    }
    p.header.append(titles, actions);
    // An asset's card has its own progress bar.
    if (this.kind === "tasks" && p.lines.length && !p.target) p.header.append(progressBar(done, p.lines.length, "Service tasks done"));
  }

  private button(text: string, iconName: string, cls: string): HTMLButtonElement {
    const b = el("button", cls);
    b.type = "button";
    b.append(icon(iconName), el("span", undefined, text));
    return b;
  }

  private renderRow(line: Line): HTMLElement {
    const row = el("div", "ofs-wol-row");
    row.setAttribute("role", "listitem");

    // Tick: done for a task, Used for a line. A task with an inspection is ticked by its checklist.
    const tick = el("button", "ofs-wol-tick");
    tick.type = "button";
    tick.setAttribute("role", "checkbox");
    tick.append(icon("check", "ofs-wol-tick-mark"));
    tick.addEventListener("click", (ev) => { ev.stopPropagation(); void this.toggle(line); });

    // Name and details; tapping opens the record in a dialog.
    const main = el("button", "ofs-wol-main");
    main.type = "button";
    main.setAttribute("aria-label", `Open ${line.name}`);
    const name = el("span", "ofs-wol-name", line.name);
    const titleRow = el("span", "ofs-wol-name-row");
    titleRow.append(name);
    if (line.inspection) {
      const c = el("span", "ofs-wol-checklist");
      c.title = "Has a checklist";
      c.append(icon("checklist"), el("span", "ofs-wol-sr", "Has a checklist"));
      titleRow.append(c);
    }
    const meta = el("span", "ofs-wol-meta");
    main.append(titleRow, meta);
    main.addEventListener("click", () => void this.open(line));

    const open = el("button", "ofs-wol-open");
    open.type = "button";
    open.setAttribute("aria-label", `Open ${line.name}`);
    open.tabIndex = -1;
    open.append(icon("chevron"));
    open.addEventListener("click", () => void this.open(line));

    row.append(tick, main, open);
    const view: RowView = { el: row, tick, meta };

    if (this.kind === "products") {
      const stepper = el("div", "ofs-wol-stepper");
      const minus = el("button", "ofs-wol-step");
      minus.type = "button";
      minus.setAttribute("aria-label", `One less ${line.name}`);
      minus.append(icon("minus"));
      const qty = el("input", "ofs-wol-qty");
      qty.type = "text";
      qty.inputMode = "decimal";
      qty.setAttribute("aria-label", `Quantity of ${line.name}`);
      const plus = el("button", "ofs-wol-step");
      plus.type = "button";
      plus.setAttribute("aria-label", `One more ${line.name}`);
      plus.append(icon("plus"));
      const unit = el("span", "ofs-wol-unit", line.unit);
      const note = el("div", "ofs-wol-note");
      minus.addEventListener("click", () => this.step(line, -1));
      plus.addEventListener("click", () => this.step(line, 1));
      qty.addEventListener("keydown", (ev) => { if (ev.key === "Enter") qty.blur(); });
      qty.addEventListener("blur", () => void this.typedQuantity(line, qty.value));
      [minus, plus, qty].forEach((c) => { c.disabled = this.readOnly; });
      stepper.append(minus, qty, plus, unit);
      row.append(stepper, note);
      view.qty = qty;
      view.qtyNote = note;
    }
    if (this.kind === "services") {
      // The estimated duration while the line is Estimated, the actual one once it is Used.
      const stepper = el("div", "ofs-wol-stepper");
      const minus = el("button", "ofs-wol-step");
      minus.type = "button";
      minus.setAttribute("aria-label", `Half an hour less for ${line.name}`);
      minus.append(icon("minus"));
      const dur = el("input", "ofs-wol-qty ofs-wol-dur");
      dur.type = "text";
      dur.inputMode = "decimal";
      dur.placeholder = "0 h";
      const plus = el("button", "ofs-wol-step");
      plus.type = "button";
      plus.setAttribute("aria-label", `Half an hour more for ${line.name}`);
      plus.append(icon("plus"));
      const hint = el("span", "ofs-wol-unit");
      const note = el("div", "ofs-wol-note");
      minus.addEventListener("click", () => this.stepDuration(line, -1));
      plus.addEventListener("click", () => this.stepDuration(line, 1));
      // Typed as hours, such as 3,5; shown as "3 h 30 min" otherwise.
      dur.addEventListener("focus", () => { dur.value = hoursText(this.shownDuration(line)); dur.select(); });
      dur.addEventListener("keydown", (ev) => { if (ev.key === "Enter") dur.blur(); });
      dur.addEventListener("blur", () => void this.typedDuration(line, dur.value));
      [minus, plus, dur].forEach((c) => { c.disabled = this.readOnly; });
      stepper.append(minus, dur, plus, hint);
      row.append(stepper, note);
      view.dur = dur;
      view.durNote = note;
      view.durHint = hint;
    }
    if (this.edit) row.append(this.renderEdit(line));

    this.views.set(line.id, view);
    this.updateRow(line);
    return row;
  }

  /** Brings a row's state up to date without rebuilding it, so focus and typing are kept. */
  private updateRow(line: Line): void {
    const v = this.views.get(line.id);
    if (!v) return;
    const locked = this.kind === "tasks" && line.inspection;
    v.el.classList.toggle("ofs-wol-done", line.done);
    v.tick.classList.toggle("ofs-wol-locked", locked);
    v.tick.setAttribute("aria-checked", String(line.done));
    v.tick.disabled = this.readOnly;
    const word = this.kind === "tasks" ? "done" : "used";
    v.tick.setAttribute("aria-label", locked ? `${line.name}: completes with its checklist` : `${line.name}: ${line.done ? word : `not ${word}`}`);
    v.tick.title = locked ? "Completes with its checklist" : line.done ? `Mark as not ${word}` : `Mark as ${word}`;

    v.meta.replaceChildren();
    if (this.kind === "tasks") {
      const parts = [line.done ? "Done" : "", durationText(line.minutes)].filter(Boolean);
      v.meta.textContent = parts.join(" · ");
    } else {
      const chip = el("span", `ofs-wol-chip ${line.done ? "ofs-wol-chip-used" : ""}`, line.done ? "Used" : "Estimated");
      v.meta.append(chip);
      // A used service also shows its estimate, beside the actual duration it is changed to.
      const extra = [
        this.kind === "services" && line.done && line.estimate !== null ? `est. ${durationText(line.estimate)}` : "",
        line.warehouse ? `from ${line.warehouse}` : "", // D50: the product's warehouse
        line.amount !== null ? this.money(line.amount, line.symbol) : "",
      ].filter(Boolean);
      if (extra.length) v.meta.append(el("span", "ofs-wol-meta-text", extra.join(" · ")));
    }
    if (v.qty && document.activeElement !== v.qty) v.qty.value = quantityText(line.quantity);
    if (v.dur) {
      const which = line.done ? "Actual duration" : "Estimated duration";
      v.dur.setAttribute("aria-label", `${which} of ${line.name}`);
      if (document.activeElement !== v.dur) v.dur.value = durationText(this.shownDuration(line));
      if (v.durHint) v.durHint.textContent = line.done ? "actual" : "estimated";
    }
  }

  private renderEdit(line: Line): HTMLElement {
    const meta = this.edit as EditMeta;
    const box = el("label", "ofs-wol-edit");
    const caption = el("span", "ofs-wol-edit-label", meta.label);
    const status = el("span", "ofs-wol-edit-status");
    status.setAttribute("aria-live", "polite");
    const head = el("span", "ofs-wol-edit-head");
    head.append(caption, status);
    box.append(head);
    const save = async (value: unknown): Promise<void> => {
      if (value === line.edit) return;
      status.textContent = "Saving…";
      status.className = "ofs-wol-edit-status";
      if (await this.update(line, { [meta.column]: value })) {
        line.edit = value;
        status.textContent = "Saved";
        window.setTimeout(() => { if (status.textContent === "Saved") status.textContent = ""; }, 2000);
      } else {
        status.textContent = "Not saved";
        status.className = "ofs-wol-edit-status ofs-wol-edit-error";
      }
    };
    let input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    if (meta.type === "memo") {
      // One line, growing only as the text needs more.
      const t = el("textarea", "ofs-wol-input ofs-wol-memo");
      t.rows = 1;
      t.value = String(line.edit ?? "");
      if (meta.max) t.maxLength = meta.max;
      t.addEventListener("input", () => fit(t));
      window.requestAnimationFrame(() => fit(t));
      t.addEventListener("blur", () => void save(t.value.trim() ? t.value : null));
      input = t;
    } else if (meta.type === "choice") {
      const s = el("select", "ofs-wol-input");
      s.append(new Option("—", ""));
      for (const o of meta.options ?? []) s.append(new Option(o.label, String(o.value)));
      s.value = line.edit === null || line.edit === undefined ? "" : String(line.edit);
      s.addEventListener("change", () => void save(s.value === "" ? null : Number(s.value)));
      input = s;
    } else if (meta.type === "boolean") {
      const c = el("input", "ofs-wol-switch");
      c.type = "checkbox";
      c.checked = line.edit === true;
      c.addEventListener("change", () => void save(c.checked));
      box.classList.add("ofs-wol-edit-inline");
      input = c;
    } else {
      const i = el("input", "ofs-wol-input");
      i.type = "text";
      if (meta.type === "number") i.inputMode = meta.integer ? "numeric" : "decimal";
      if (meta.max) i.maxLength = meta.max;
      i.value = line.edit === null || line.edit === undefined ? "" : String(line.edit);
      i.addEventListener("keydown", (ev) => { if (ev.key === "Enter") i.blur(); });
      i.addEventListener("blur", () => {
        const text = i.value.trim();
        if (meta.type !== "number") { void save(text || null); return; }
        if (!text) { void save(null); return; }
        const n = Number(text.replace(",", "."));
        if (!Number.isFinite(n) || (meta.integer && !Number.isInteger(n))) {
          status.textContent = meta.integer ? "Enter a whole number" : "Enter a number";
          status.className = "ofs-wol-edit-status ofs-wol-edit-error";
          return;
        }
        void save(n);
      });
      input = i;
    }
    input.disabled = this.readOnly;
    if (meta.suffix) {
      const wrap = el("span", "ofs-wol-input-wrap");
      wrap.append(input, el("span", "ofs-wol-suffix", meta.suffix));
      box.append(wrap);
    } else {
      box.append(input);
    }
    return box;
  }

  private showError(text: string, panel = this.panels[0] as Panel | undefined, autoHide = true): void {
    const alert = panel?.alert;
    if (!alert) return;
    alert.textContent = text;
    alert.classList.add("ofs-wol-alert-on");
    if (autoHide) {
      window.setTimeout(() => {
        if (alert.textContent === text) { alert.textContent = ""; alert.classList.remove("ofs-wol-alert-on"); }
      }, 6000);
    }
  }

  // ---- Actions ----

  private async toggle(line: Line): Promise<void> {
    if (this.readOnly) return;
    if (this.kind === "tasks" && line.inspection) { await this.open(line); return; } // BL17.7: the checklist ticks it
    const done = !line.done;
    line.done = done;
    this.updateRow(line);
    this.ticked(line);
    const values: Entity = this.kind === "tasks" ? { ofs_percentcomplete: done ? 100 : 0 } : { ofs_linestatus: done ? USED : ESTIMATED };
    // A service set to Used without an actual duration starts from the estimate (Duration's default).
    const fill = this.kind === "services" && done && line.minutes === null && line.estimate !== null;
    if (fill) { values.ofs_duration = line.estimate; line.minutes = line.estimate; this.updateRow(line); }
    if (!(await this.update(line, values))) {
      line.done = !done;
      if (fill) line.minutes = null;
      this.updateRow(line);
      this.ticked(line);
    } else if (fill) {
      await this.refreshAmount(line);
    }
  }

  private ticked(line: Line): void {
    const p = this.panelOf(line);
    if (p) this.renderHeader(p);
    this.owner.progress();
  }

  /** The duration a service row shows and changes: the estimate until the line is Used. */
  private shownDuration(line: Line): number | null {
    return line.done ? line.minutes : line.estimate;
  }

  private setDuration(line: Line, minutes: number): { column: string; value: number } {
    if (line.done) line.minutes = minutes; else line.estimate = minutes;
    return { column: line.done ? "ofs_duration" : "ofs_estimateduration", value: minutes };
  }

  private stepDuration(line: Line, by: 1 | -1): void {
    if (this.readOnly) return;
    const change = this.setDuration(line, stepDuration(this.shownDuration(line), by));
    this.views.get(line.id)?.durNote?.replaceChildren();
    this.updateRow(line);
    // A few taps in a row save once, to the column shown when tapped.
    window.clearTimeout(this.saveTimers.get(line.id));
    this.saveTimers.set(line.id, window.setTimeout(() => void this.saveDuration(line, change), 600));
  }

  private async typedDuration(line: Line, text: string): Promise<void> {
    const v = this.views.get(line.id);
    const shown = this.shownDuration(line);
    if (!text.trim() && shown === null) { this.updateRow(line); return; }
    if (text.trim() === hoursText(shown) || text.trim() === durationText(shown)) { v?.durNote?.replaceChildren(); this.updateRow(line); return; }
    const parsed = parseDuration(text);
    if ("error" in parsed) {
      if (v?.durNote) v.durNote.textContent = parsed.error;
      return;
    }
    v?.durNote?.replaceChildren();
    const change = this.setDuration(line, parsed.value);
    this.updateRow(line);
    window.clearTimeout(this.saveTimers.get(line.id));
    await this.saveDuration(line, change);
  }

  private async saveDuration(line: Line, change: { column: string; value: number }): Promise<void> {
    this.saveTimers.delete(line.id);
    if (await this.update(line, { [change.column]: change.value })) await this.refreshAmount(line);
  }

  private step(line: Line, by: 1 | -1): void {
    if (this.readOnly) return;
    line.quantity = stepQuantity(line.quantity ?? 0, by);
    this.views.get(line.id)?.qtyNote?.replaceChildren();
    this.updateRow(line);
    // A few taps in a row save once.
    window.clearTimeout(this.saveTimers.get(line.id));
    this.saveTimers.set(line.id, window.setTimeout(() => void this.saveQuantity(line), 600));
  }

  private async typedQuantity(line: Line, text: string): Promise<void> {
    const note = this.views.get(line.id)?.qtyNote;
    if (text.trim() === quantityText(line.quantity)) { note?.replaceChildren(); return; }
    const parsed = parseQuantity(text, this.decimals.get(line.itemId) ?? 2);
    if ("error" in parsed) {
      if (note) note.textContent = parsed.error;
      return;
    }
    note?.replaceChildren();
    line.quantity = parsed.value;
    this.updateRow(line);
    await this.saveQuantity(line);
  }

  private async saveQuantity(line: Line): Promise<void> {
    this.saveTimers.delete(line.id);
    if (await this.update(line, { ofs_quantity: line.quantity })) await this.refreshAmount(line);
  }

  private async open(line: Line): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = (window as any).Xrm?.Navigation;
    try {
      if (nav?.navigateTo) {
        await nav.navigateTo({ pageType: "entityrecord", entityName: this.spec.table, entityId: line.id },
          { target: 2, position: 1, width: { value: 92, unit: "%" }, height: { value: 92, unit: "%" } });
      } else {
        await this.context.navigation.openForm({ entityName: this.spec.table, entityId: line.id });
      }
    } catch { /* closed */ }
    await this.owner.reload();
  }

  /** The body of a new line: Used, with the product's unit and price, or the task type's defaults. */
  private newLine(item: Item, target: Target | null): Entity {
    const body: Entity = { "ofs_WorkOrder@odata.bind": `/ofs_workorders(${this.owner.workOrderId})`, ofs_name: item.name };
    if (this.owner.bookingId) body["ofs_Booking@odata.bind"] = `/ofs_bookableresourcebookings(${this.owner.bookingId})`;
    // BL08.15: added on an asset's card
    if (target?.incidentId) body["ofs_WorkOrderIncident@odata.bind"] = `/ofs_workorderincidents(${target.incidentId})`;
    if (target?.assetId) body["ofs_CustomerAsset@odata.bind"] = `/ofs_customerassets(${target.assetId})`;
    if (this.kind === "tasks") {
      body["ofs_TaskType@odata.bind"] = `/ofs_servicetasktypes(${item.id})`;
      if (item.minutes !== null && item.minutes !== undefined) body.ofs_estimatedduration = item.minutes;
      if (item.description) body.ofs_description = item.description;
      if (item.inspectionId) { // BL17.4; the plugin adds the version (BL17.5)
        body["ofs_inspection@odata.bind"] = `/ofs_inspections(${item.inspectionId})`;
        body.ofs_inspectionenabled = true;
      }
      return body;
    }
    body[`${this.spec.itemNav}@odata.bind`] = `/ofs_products(${item.id})`;
    if (item.unitId) body["ofs_Unit@odata.bind"] = `/ofs_uoms(${item.unitId})`; // BL08.3
    if (item.price !== null && item.price !== undefined) body.ofs_unitamount = item.price; // BL08.9
    body.ofs_linestatus = USED; // D49
    if (this.kind === "products") body.ofs_quantity = 1;
    return body;
  }

  private async addItems(items: Item[], panel: Panel): Promise<boolean> {
    const failed: string[] = [];
    for (const item of items) {
      try {
        await this.context.webAPI.createRecord(this.spec.table, this.newLine(item, panel.target));
      } catch (e) {
        failed.push(`Couldn't add ${item.name}. ${this.errorText(e)}`);
      }
    }
    await this.owner.reload();
    // The panel was drawn again: the same one is where new lines go to the same place.
    const now = this.panels.find((p) => p.canAdd && p.target?.incidentId === panel.target?.incidentId && p.target?.assetId === panel.target?.assetId);
    if (failed.length) this.showError(failed.join(" "), now);
    return !failed.length;
  }

  /** What + Add offers: active products, services or service task types, read once. */
  private async loadItems(): Promise<Item[]> {
    const api = this.context.webAPI;
    const all: Entity[] = [];
    let query: string;
    let table: string;
    if (this.kind === "tasks") {
      table = "ofs_servicetasktype";
      query = "?$select=ofs_servicetasktypeid,ofs_name,ofs_estimatedduration,ofs_description,_ofs_inspection_value&$filter=statecode eq 0&$orderby=ofs_name";
    } else {
      table = "ofs_product";
      const types = this.kind === "products" ? [PRODUCT_TYPES.inventory, PRODUCT_TYPES.nonInventory] : [PRODUCT_TYPES.service];
      query = `?$select=ofs_productid,ofs_name,ofs_productnumber,ofs_price,_ofs_defaultuomid_value&$filter=statecode eq 0 and (${types.map((t) => `ofs_fieldserviceproducttype eq ${t}`).join(" or ")})&$orderby=ofs_name`;
    }
    let res = await api.retrieveMultipleRecords(table, query, 500);
    all.push(...res.entities);
    while (res.nextLink && all.length < MAX_PICKABLE) {
      res = await api.retrieveMultipleRecords(table, `?${res.nextLink.split("?")[1]}`, 500);
      all.push(...res.entities);
    }
    return all.map((r) => this.toItem(r));
  }

  private toItem(r: Entity): Item {
    if (this.kind === "tasks") {
      const minutes = num(r.ofs_estimatedduration);
      return {
        id: cleanId(r.ofs_servicetasktypeid), name: String(r.ofs_name ?? ""), sub: durationText(minutes), minutes,
        description: r.ofs_description ? String(r.ofs_description) : undefined, inspectionId: cleanId(r._ofs_inspection_value) || undefined,
        checklist: !!r._ofs_inspection_value,
      };
    }
    const price = num(r.ofs_price);
    const unit = String(r[`_ofs_defaultuomid_value${FORMATTED}`] ?? "");
    return {
      id: cleanId(r.ofs_productid), name: String(r.ofs_name ?? ""), number: r.ofs_productnumber ? String(r.ofs_productnumber) : undefined,
      unitId: cleanId(r._ofs_defaultuomid_value) || undefined, price, checklist: false,
      sub: [r.ofs_productnumber, unit, price !== null ? String(r[`ofs_price${FORMATTED}`] ?? this.money(price, "")) : ""].filter(Boolean).join(" · "),
    };
  }

  /** BL08.12: scans a barcode, finds the active product with that Product ID and adds it as Used, Quantity 1. */
  private async scan(panel: Panel): Promise<void> {
    let code = "";
    try {
      code = String((await this.context.device.getBarcodeValue()) ?? "").trim();
    } catch (e) {
      this.showError(`Scanning needs the camera in the Power Apps mobile app. ${this.errorText(e)}`, panel);
      return;
    }
    if (!code) return;
    try {
      const filter = `statecode eq 0 and ofs_productnumber eq '${code.replace(/'/g, "''")}' and (ofs_fieldserviceproducttype eq ${PRODUCT_TYPES.inventory} or ofs_fieldserviceproducttype eq ${PRODUCT_TYPES.nonInventory})`;
      const res = await this.context.webAPI.retrieveMultipleRecords("ofs_product",
        `?$select=ofs_productid,ofs_name,ofs_productnumber,ofs_price,_ofs_defaultuomid_value&$filter=${filter}&$top=1`);
      const p = res.entities[0];
      if (!p) {
        await this.context.navigation.openAlertDialog({ text: `Product not found: no active product has the Product ID ${code}.` });
        return;
      }
      await this.addItems([this.toItem(p)], panel);
    } catch (e) {
      this.showError(`Couldn't add the scanned product. ${this.errorText(e)}`, panel);
    }
  }

  // ---- The add panel ----

  private async openSheet(panel: Panel): Promise<void> {
    this.closeSheet();
    const overlay = el("div", "ofs-wol-overlay");
    const sheet = el("div", "ofs-wol-sheet");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", `Add ${this.spec.plural}${panel.target ? ` to ${panel.target.label}` : ""}`);
    overlay.append(sheet);
    overlay.addEventListener("click", (ev) => { if (ev.target === overlay) this.closeSheet(); });
    overlay.addEventListener("keydown", (ev) => { if (ev.key === "Escape") this.closeSheet(); });

    const head = el("div", "ofs-wol-sheet-head");
    const close = el("button", "ofs-wol-icon-btn");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.append(icon("close"));
    close.addEventListener("click", () => this.closeSheet());
    const titles = el("div", "ofs-wol-sheet-titles");
    titles.append(el("div", "ofs-wol-sheet-title", `Add ${this.spec.plural}`));
    if (panel.target) titles.append(el("div", "ofs-wol-meta", `To ${panel.target.label}`));
    head.append(titles, close);

    const searchBox = el("div", "ofs-wol-search");
    const search = el("input", "ofs-wol-search-input");
    search.type = "search";
    search.placeholder = this.kind === "products" ? "Search name or Product ID" : "Search";
    search.setAttribute("aria-label", `Search ${this.spec.plural}`);
    searchBox.append(icon("search"), search);

    const list = el("div", "ofs-wol-pick-list");
    list.append(el("div", "ofs-wol-empty", "Loading…"));
    const foot = el("div", "ofs-wol-sheet-foot");
    const hint = el("div", "ofs-wol-hint", this.kind === "tasks" ? "" : `Added as Used. Change the ${this.kind === "products" ? "quantity" : "duration"} in the list.`);
    const add = el("button", "ofs-wol-btn ofs-wol-btn-primary ofs-wol-btn-wide");
    add.type = "button";
    foot.append(hint, add);
    sheet.append(head, searchBox, list, foot);
    // On the page itself, so the panel covers the screen and isn't clipped by the form's sections.
    document.body.append(overlay);
    this.sheet = overlay;
    search.focus();

    const chosen = new Set<string>();
    let items: Item[] = [];
    const refreshAdd = (): void => {
      add.textContent = chosen.size ? `Add ${chosen.size}` : "Add";
      add.disabled = !chosen.size;
    };
    const draw = (): void => {
      list.replaceChildren();
      const shown = items.filter((i) => matches(i, search.value)).slice(0, 200);
      if (!shown.length) { list.append(el("div", "ofs-wol-empty", items.length ? "Nothing matches." : `No active ${this.spec.plural}.`)); return; }
      for (const item of shown) {
        const row = el("label", "ofs-wol-pick");
        const box = el("input", "ofs-wol-pick-box");
        box.type = "checkbox";
        box.checked = chosen.has(item.id);
        box.addEventListener("change", () => {
          if (box.checked) chosen.add(item.id); else chosen.delete(item.id);
          row.classList.toggle("ofs-wol-picked", box.checked);
          refreshAdd();
        });
        row.classList.toggle("ofs-wol-picked", box.checked);
        const text = el("span", "ofs-wol-pick-text");
        const nameRow = el("span", "ofs-wol-name-row");
        nameRow.append(el("span", "ofs-wol-name", item.name));
        if (item.checklist) {
          const c = el("span", "ofs-wol-checklist");
          c.title = "Has a checklist";
          c.append(icon("checklist"), el("span", "ofs-wol-sr", "Has a checklist"));
          nameRow.append(c);
        }
        text.append(nameRow);
        if (item.sub) text.append(el("span", "ofs-wol-meta", item.sub));
        row.append(box, text);
        list.append(row);
      }
      if (items.filter((i) => matches(i, search.value)).length > shown.length) list.append(el("div", "ofs-wol-hint", "Search to see more."));
    };
    search.addEventListener("input", draw);
    const addChosen = async (): Promise<void> => {
      add.disabled = true;
      add.textContent = "Adding…";
      if (await this.addItems(items.filter((i) => chosen.has(i.id)), panel)) this.closeSheet();
      else refreshAdd();
    };
    add.addEventListener("click", () => void addChosen());
    refreshAdd();
    try {
      items = await this.loadItems();
    } catch (e) {
      list.replaceChildren(el("div", "ofs-wol-empty", `Couldn't load the ${this.spec.plural}. ${this.errorText(e)}`));
      return;
    }
    if (this.sheet === overlay) draw();
  }

  private closeSheet(): void {
    this.sheet?.remove();
    this.sheet = null;
  }
}
