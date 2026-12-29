// The Add assets window (BL03.16, BL22.19): the customer's assets or all of them, searched by name or tag, several
// ticked at once. On a case it can give them an incident type and a description; on a work order every incident
// needs a type, and the window says how much work the incidents add before they are made.

import { el, plural } from "../../shared/dom";
import { durationText } from "../../shared/lines";
import { assetLine, planIncidents, type Asset, type Primary } from "../../shared/assets";
import { addedMinutes, searchAssets, type AssetPage, type IncidentType, type Kind, type Parent } from "./data";
import { button, icon, problem, typeSelect } from "./ui";

export interface PickerOptions {
  api: ComponentFramework.WebApi; kind: Kind; parent: Parent; types: IncidentType[]; primary: Primary | null;
  /** The assets already on the case or work order. */
  present: Set<string>;
  /** Opens the form for a new customer asset; null when the user can't make one. */
  createAsset: (() => Promise<Asset | null>) | null;
  /** Adds the assets one by one; returns those that failed, and why. */
  add: (assets: Asset[], typeId: string, description: string, progress: (done: number) => void) => Promise<{ failed: Asset[]; reason: string }>;
  onClosed: () => void;
}

type Scope = "account" | "all";

export class Picker {
  private readonly overlay = el("div", "ofs-al-overlay");
  private readonly list = el("div", "ofs-al-pick-list");
  private readonly alert = el("div", "ofs-al-alert");
  private readonly summary = el("div", "ofs-al-hint");
  private readonly search = el("input", "ofs-al-search-input");
  private readonly add: HTMLButtonElement;
  private readonly type: HTMLSelectElement;
  private readonly note = el("textarea", "ofs-al-input ofs-al-memo");
  private readonly tabs = new Map<Scope, HTMLButtonElement>();
  /** The ticked assets, in the order they were ticked: the first one can go on the primary incident. */
  private readonly chosen = new Map<string, Asset>();
  private scope: Scope;
  private shown: Asset[] = [];
  private next: AssetPage["next"] = null;
  private token = 0;
  private timer: number | undefined;
  private minutes: { own: number; services: number } | null = null;
  private typeToken = 0;
  private busy = false;
  private closed = false;

  constructor(private readonly o: PickerOptions) {
    const onCase = o.kind === "caseAssets";
    this.scope = o.parent.accountId ? "account" : "all";
    const sheet = el("div", "ofs-al-sheet");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", "Add assets");
    this.overlay.append(sheet);
    this.overlay.addEventListener("mousedown", (ev) => { if (ev.target === this.overlay) this.close(); });
    this.overlay.addEventListener("keydown", (ev) => this.onKey(ev));

    const head = el("div", "ofs-al-sheet-head");
    head.append(el("div", "ofs-al-sheet-title", "Add assets"), button("ofs-al-iconbtn", "", () => this.close(), { icon: "close", label: "Close" }));
    const tabs = el("div", "ofs-al-tabs");
    if (o.parent.accountId) {
      tabs.setAttribute("role", "tablist");
      for (const [scope, words] of [["account", o.parent.accountName || "This customer"], ["all", "All assets"]] as [Scope, string][]) {
        const b = button("ofs-al-tab", words, () => { this.scope = scope; void this.load(); });
        b.setAttribute("role", "tab");
        this.tabs.set(scope, b);
        tabs.append(b);
      }
    }
    const box = el("div", "ofs-al-search");
    this.search.type = "search";
    this.search.placeholder = "Search name or asset tag";
    this.search.setAttribute("aria-label", "Search assets");
    this.search.addEventListener("input", () => { window.clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.load(), 250); });
    box.append(icon("search"), this.search);
    this.alert.setAttribute("role", "alert");

    const foot = el("div", "ofs-al-sheet-foot");
    this.type = typeSelect(o.types, o.parent.typeId, o.parent.typeName, onCase ? (o.parent.typeId ? `Case's type (${o.parent.typeName})` : "None") : "Choose an incident type", "Incident type for the ticked assets");
    if (onCase) this.type.value = "";
    this.type.addEventListener("change", () => void this.readMinutes());
    const typeField = el("label", "ofs-al-field");
    typeField.append(el("span", "ofs-al-caption", onCase ? "Incident type (optional)" : "Incident type for all of them"), this.type);
    foot.append(typeField);
    if (onCase) {
      this.note.rows = 1;
      this.note.maxLength = 2000;
      this.note.setAttribute("aria-label", "Description for the ticked assets");
      const field = el("label", "ofs-al-field");
      field.append(el("span", "ofs-al-caption", "Description (optional)"), this.note);
      foot.append(field);
    }
    this.add = button("ofs-al-btn ofs-al-primary", "Add", () => void this.save());
    const last = el("div", "ofs-al-foot-row");
    this.summary.setAttribute("aria-live", "polite");
    last.append(this.summary, this.add);
    foot.append(last);
    const tools = el("div", "ofs-al-tools");
    if (o.createAsset) tools.append(button("ofs-al-link", "New asset", () => void this.create(), { icon: "plus" }));
    sheet.append(head, ...(o.parent.accountId ? [tabs] : []), box, tools, this.alert, this.list, foot);
    // On the page itself, so the window covers the screen and isn't clipped by the form's sections.
    document.body.append(this.overlay);
    this.search.focus();
    this.refresh();
    void this.load();
    if (!onCase) void this.readMinutes();
  }

  public close(): void {
    if (this.closed || this.busy) return;
    this.dispose();
    this.o.onClosed();
  }

  /** Takes the window away without telling the list, when the control itself goes. */
  public dispose(): void {
    this.closed = true;
    window.clearTimeout(this.timer);
    this.overlay.remove();
  }

  private onKey(ev: KeyboardEvent): void {
    // The form around it listens too: Escape would close a form that is open as a dialog.
    ev.stopPropagation();
    if (ev.key === "Escape") { this.close(); return; }
    if (ev.key !== "Tab") return;
    const all = Array.from(this.overlay.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select, textarea"));
    const first = all[0], last = all[all.length - 1];
    if (ev.shiftKey ? document.activeElement === first : document.activeElement === last) { ev.preventDefault(); (ev.shiftKey ? last : first).focus(); }
  }

  private say(words: string): void {
    this.alert.textContent = words;
    this.alert.classList.toggle("ofs-al-on", !!words);
  }

  private async load(): Promise<void> {
    const token = ++this.token;
    for (const [scope, b] of this.tabs) { b.classList.toggle("ofs-al-tab-on", scope === this.scope); b.setAttribute("aria-selected", String(scope === this.scope)); }
    this.list.replaceChildren(el("div", "ofs-al-empty", "Loading…"));
    try {
      const page = await searchAssets(this.o.api, this.search.value, this.scope === "account" ? this.o.parent.accountId : null);
      if (token !== this.token) return;
      this.shown = page.assets;
      this.next = page.next;
      this.draw();
    } catch (e) {
      if (token === this.token) this.list.replaceChildren(el("div", "ofs-al-empty", problem("Couldn't load the assets.", e)));
    }
  }

  private async more(): Promise<void> {
    const token = this.token, next = this.next;
    if (!next) return;
    this.next = null;
    try {
      const page = await next();
      if (token !== this.token) return;
      this.shown = [...this.shown, ...page.assets];
      this.next = page.next;
    } catch (e) {
      if (token !== this.token) return;
      this.next = next;
      this.say(problem("Couldn't load more assets.", e));
    }
    this.draw();
  }

  private draw(): void {
    const scroll = this.list.scrollTop;
    this.list.replaceChildren();
    if (!this.shown.length) {
      this.list.append(el("div", "ofs-al-empty", this.search.value.trim() ? "No asset has that name or tag." : this.scope === "account" ? "This customer has no assets." : "There are no assets."));
      return;
    }
    if (this.shown.length > 1) {
      const row = this.row(`Select all ${this.shown.length} shown`, "", "", (on) => {
        for (const a of this.shown) if (on) this.chosen.set(a.id, a); else this.chosen.delete(a.id);
        this.draw();
        this.refresh();
      });
      row.root.classList.add("ofs-al-pick-all");
      row.box.checked = this.shown.every((a) => this.chosen.has(a.id));
      row.box.indeterminate = !row.box.checked && this.shown.some((a) => this.chosen.has(a.id));
      this.list.append(row.root);
    }
    const all = this.list.querySelector<HTMLInputElement>(".ofs-al-pick-all input");
    for (const a of this.shown) {
      const row = this.row(a.name || "Unnamed asset", assetLine(a, this.scope === "all"), this.o.present.has(a.id) ? "Already added" : "", (on) => {
        if (on) this.chosen.set(a.id, a); else this.chosen.delete(a.id);
        row.root.classList.toggle("ofs-al-picked", on);
        if (all) { all.checked = this.shown.every((x) => this.chosen.has(x.id)); all.indeterminate = !all.checked && this.shown.some((x) => this.chosen.has(x.id)); }
        this.refresh();
      });
      row.box.checked = this.chosen.has(a.id);
      row.root.classList.toggle("ofs-al-picked", row.box.checked);
      this.list.append(row.root);
    }
    if (this.next) this.list.append(button("ofs-al-btn ofs-al-more", "Show more", () => void this.more()));
    this.list.scrollTop = scroll;
  }

  private row(name: string, sub: string, chip: string, onChange: (on: boolean) => void): { root: HTMLElement; box: HTMLInputElement } {
    const root = el("label", "ofs-al-pick"), box = el("input", "ofs-al-check"), words = el("span", "ofs-al-pick-text"), top = el("span", "ofs-al-name-row");
    box.type = "checkbox";
    box.addEventListener("change", () => onChange(box.checked));
    top.append(el("span", "ofs-al-name", name));
    if (chip) top.append(el("span", "ofs-al-chip", chip));
    words.append(top);
    if (sub) words.append(el("span", "ofs-al-meta", sub));
    root.append(box, words);
    return { root, box };
  }

  /** What one incident of the chosen type adds, services included. */
  private async readMinutes(): Promise<void> {
    const token = ++this.typeToken;
    this.minutes = null;
    this.refresh();
    const type = this.o.types.find((t) => t.id === this.type.value);
    if (this.o.kind !== "incidents" || !type) return;
    try {
      const m = await addedMinutes(this.o.api, type);
      if (token === this.typeToken) this.minutes = m;
    } catch { /* the window then leaves the time out */ }
    this.refresh();
  }

  private refresh(): void {
    if (this.busy) return;
    const n = this.chosen.size;
    this.add.lastElementChild!.textContent = n ? `Add ${plural(n, "asset", "assets")}` : "Add";
    this.add.disabled = !n || (this.o.kind === "incidents" && !this.type.value);
    if (this.o.kind === "caseAssets") { this.summary.textContent = ""; return; }
    if (!n || !this.type.value) { this.summary.textContent = n ? "Choose an incident type first." : ""; return; }
    const plan = planIncidents([...this.chosen.values()], this.type.value, this.o.primary);
    const minutes = this.minutes ? (this.minutes.own + this.minutes.services) * plan.create.length : 0;
    this.summary.textContent = [
      plan.onPrimary ? `${plan.onPrimary.name} goes on the primary incident.` : "",
      plan.create.length ? `${plural(plan.create.length, "new incident", "new incidents")}${minutes ? `, adds ${durationText(minutes)}` : ""}.` : "",
    ].filter(Boolean).join(" ");
  }

  private async create(): Promise<void> {
    // The form opens over the page, so the window steps aside until it is closed.
    this.overlay.style.display = "none";
    let made: Asset | null = null;
    try { made = await this.o.createAsset!(); } catch (e) { this.say(problem("Couldn't open the form for a new asset.", e)); }
    if (this.closed) return;
    this.overlay.style.display = "";
    if (!made) return;
    this.chosen.set(made.id, made);
    this.refresh();
    await this.load();
    // A new asset that the list doesn't show, for example because it is another customer's, is still ticked: show it first.
    if (!this.shown.some((a) => a.id === made!.id)) { this.shown = [made, ...this.shown]; this.draw(); }
  }

  private async save(): Promise<void> {
    const assets = [...this.chosen.values()];
    if (!assets.length || this.busy) return;
    this.busy = true;
    this.say("");
    this.overlay.classList.add("ofs-al-busy");
    this.add.disabled = true;
    const progress = (done: number) => { this.add.lastElementChild!.textContent = `Adding ${Math.min(done + 1, assets.length)} of ${assets.length}…`; };
    progress(0);
    const { failed, reason } = await this.o.add(assets, this.type.value, this.note.value.trim(), progress);
    this.busy = false;
    if (this.closed) return;
    this.overlay.classList.remove("ofs-al-busy");
    if (!failed.length) { this.close(); return; }
    // The ones that worked are done; the rest stay ticked, to try again.
    this.chosen.clear();
    for (const a of failed) this.chosen.set(a.id, a);
    for (const a of assets) if (!this.chosen.has(a.id)) this.o.present.add(a.id);
    this.say(`Added ${assets.length - failed.length} of ${assets.length}. Not added: ${failed.map((a) => a.name).join(", ")}. ${reason}`);
    this.draw();
    this.refresh();
  }
}
