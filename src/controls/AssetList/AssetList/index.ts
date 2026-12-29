// Open Field Service · Asset List (D54): what a case or a work order is about, shown as assets.
// - On a case (BL22.19): the case's assets with their tag and location. The incident type, the description and Add to
//   Work Order are changed in the list; a row shows the work order it went to. The asset's name opens the asset itself.
// - On a work order (BL03.17): the incidents, grouped by asset, those without an asset last. An incident is marked
//   resolved here and opens in its own form, with its products, services and tasks.
// - Add assets (BL03.16) searches the customer's assets, or all assets, and adds several at once.
// What the user's role doesn't allow isn't offered: technicians can resolve incidents but not add them.
// Rows are read and written through the Web API, so the list works offline in the mobile app (D26).

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { appNavigation, cleanId, el, plural } from "../../shared/dom";
import { durationText } from "../../shared/lines";
import { assetLine, byAsset, planIncidents, type Asset } from "../../shared/assets";
import { announceIncidents, onIncidentsChanged } from "../../shared/assetdata";
import {
  loadAssets, loadCaseAssets, loadIncidents, loadParent, loadPrimary, loadTypes, newCaseAsset, newIncident, withAsset, withType,
  type CaseAsset, type Incident, type IncidentType, type Kind, type Parent,
} from "./data";
import { Picker } from "./picker";
import { button, icon, problem, toggle, typeSelect } from "./ui";

const TABLES: Record<Kind, { table: string; parent: string; title: string; one: string; many: string; empty: string; unsaved: string }> = {
  caseAssets: { table: "ofs_caseasset", parent: "ofs_case", title: "Assets", one: "asset", many: "assets", empty: "No assets on this case.", unsaved: "Save the case first." },
  incidents: { table: "ofs_workorderincident", parent: "ofs_workorder", title: "Incidents", one: "incident", many: "incidents", empty: "No incidents on this work order.", unsaved: "Save the work order first." },
};
const CREATE = 1, WRITE = 3, DELETE = 4;

export class AssetList implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  private kind: Kind = "caseAssets";
  private parentId = "";
  private parent: Parent | null = null;
  private types: IncidentType[] = [];
  private assets = new Map<string, Asset>();
  private caseAssets: CaseAsset[] = [];
  private incidents: Incident[] = [];
  private rights = { create: false, write: false, remove: false, createAsset: false };
  private loaded = false;
  private message = "";
  private token = 0;
  private timer: number | undefined;
  private picker: Picker | null = null;
  private menu: HTMLElement | null = null;
  private stopListening: () => void = () => undefined;
  private readonly closeMenu = (): void => { this.menu?.remove(); this.menu = null; };

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.kind = context.parameters.kind.raw === "incidents" ? "incidents" : "caseAssets";
    this.root = el("div", "ofs-al");
    container.appendChild(this.root);
    this.findParent();
    document.addEventListener("click", this.closeMenu);
    // Resolved can also be marked under Tasks, Products and Services on the same form (D55).
    if (this.kind === "incidents") this.stopListening = onIncidentsChanged(this, () => this.parentId, () => this.schedule());
    void this.reload();
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    // The form was saved for the first time, or the subgrid was refreshed, for example after a save.
    const had = this.parentId;
    this.findParent();
    if (this.parentId !== had || (this.loaded && context.updatedProperties.includes("items"))) this.schedule();
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    window.clearTimeout(this.timer);
    this.token++;
    this.stopListening();
    document.removeEventListener("click", this.closeMenu);
    this.closeMenu();
    this.picker?.dispose();
  }

  // ---- Reading ----

  private get spec() { return TABLES[this.kind]; }
  private get api() { return this.context.webAPI; }
  private get readOnly(): boolean { return this.context.mode.isControlDisabled || !this.parent || this.parent.closed; }

  private findParent(): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const info = (this.context.mode as any).contextInfo;
    this.parentId = info?.entityTypeName === this.spec.parent ? cleanId(info.entityId) : "";
  }

  private schedule(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      // Someone is typing in the list: their text is saved when they leave the field, so read again after that.
      if (this.root.contains(document.activeElement) && document.activeElement instanceof HTMLTextAreaElement) this.schedule();
      else void this.reload();
    }, 300);
  }

  /** Whether the user's role lets them do something at all; the server has the last word. */
  private may(table: string, right: number): boolean {
    try { return this.context.utils.hasEntityPrivilege(table, right as never, 0 as never); } catch { return false; }
  }

  private async readRights(): Promise<void> {
    // The rights are known once the table's definition is loaded.
    await Promise.all([this.spec.table, "ofs_customerasset"].map((t) => this.context.utils.getEntityMetadata(t).catch(() => undefined)));
    this.rights = {
      create: this.may(this.spec.table, CREATE), write: this.may(this.spec.table, WRITE), remove: this.may(this.spec.table, DELETE),
      createAsset: this.may("ofs_customerasset", CREATE),
    };
  }

  private async reload(): Promise<void> {
    const token = ++this.token;
    if (!this.parentId) { this.parent = null; this.loaded = true; this.render(); return; }
    try {
      const id = this.parentId;
      const [parent, rows, types] = await Promise.all([
        loadParent(this.api, this.kind, id), this.kind === "caseAssets" ? loadCaseAssets(this.api, id) : loadIncidents(this.api, id),
        this.types.length ? this.types : loadTypes(this.api).catch(() => [] as IncidentType[]), this.loaded ? undefined : this.readRights(),
      ]);
      const assets = await loadAssets(this.api, rows.map((r) => r.assetId));
      if (token !== this.token) return;
      this.parent = parent;
      this.types = types;
      this.assets = assets;
      if (this.kind === "caseAssets") this.caseAssets = rows as CaseAsset[]; else this.incidents = rows as Incident[];
      this.message = "";
    } catch (e) {
      if (token !== this.token) return;
      this.message = problem(`Couldn't load the ${this.spec.many}.`, e);
    }
    this.loaded = true;
    this.render();
  }

  // ---- Drawing ----

  private render(): void {
    this.closeMenu();
    const count = this.kind === "caseAssets" ? this.caseAssets.length : this.incidents.length;
    const head = el("div", "ofs-al-head"), titles = el("div", "ofs-al-titles"), actions = el("div", "ofs-al-actions");
    titles.append(el("div", "ofs-al-title", this.spec.title));
    if (this.parent && count) titles.append(el("div", "ofs-al-count", this.countText()));
    if (!this.readOnly && this.rights.create) {
      if (this.kind === "incidents") actions.append(button("ofs-al-btn", "New incident", () => void this.newIncident()));
      actions.append(button("ofs-al-btn ofs-al-primary", "Add assets", () => void this.openPicker(), { icon: "plus" }));
    }
    head.append(titles, actions);
    const alert = el("div", `ofs-al-alert${this.message ? " ofs-al-on" : ""}`, this.message);
    alert.setAttribute("role", "alert");
    const list = el("div", "ofs-al-list");
    if (!this.loaded) list.append(el("div", "ofs-al-empty", "Loading…"));
    else if (!this.parentId) list.append(el("div", "ofs-al-empty", this.spec.unsaved));
    else if (this.parent && !count) list.append(el("div", "ofs-al-empty", this.spec.empty));
    else if (this.parent) list.append(...(this.kind === "caseAssets" ? this.caseAssets.map((r) => this.caseRow(r)) : this.incidentGroups()));
    this.root.replaceChildren(head, alert, list);
  }

  private countText(): string {
    if (this.kind === "caseAssets") return String(this.caseAssets.length);
    return `${this.incidents.filter((i) => i.resolved).length} of ${plural(this.incidents.length, "incident", "incidents")} resolved`;
  }

  private showError(words: string): void {
    const alert = this.root.querySelector<HTMLElement>(".ofs-al-alert");
    if (!alert) return;
    alert.textContent = words;
    alert.classList.add("ofs-al-on");
  }

  /** The asset's name, which opens the asset, and what tells it from the others. */
  private assetHead(id: string): HTMLElement {
    const a = this.assets.get(id), box = el("div", "ofs-al-asset"), words = el("div", "ofs-al-asset-text");
    const name = a?.name || "Unknown asset";
    words.append(button("ofs-al-name ofs-al-namebtn", name, () => void this.openRecord("ofs_customerasset", id), { label: `Open the asset ${name}` }));
    // Whose asset it is matters only when it isn't this customer's.
    const line = a ? assetLine(a, a.accountId !== this.parent?.accountId) : "";
    if (line) words.append(el("div", "ofs-al-meta", line));
    box.append(icon("asset", "ofs-al-icon ofs-al-asset-icon"), words);
    return box;
  }

  private caseRow(r: CaseAsset): HTMLElement {
    const card = el("div", "ofs-al-card"), top = el("div", "ofs-al-row"), fields = el("div", "ofs-al-fields");
    const name = this.assets.get(r.assetId)?.name || "the asset", off = this.readOnly || !this.rights.write;
    top.append(this.assetHead(r.assetId));
    if (!this.readOnly && this.rights.remove) top.append(button("ofs-al-iconbtn", "", () => void this.remove(r), { icon: "close", label: `Take ${name} off the case` }));

    const status = el("div", "ofs-al-status");
    const type = typeSelect(this.types, r.typeId, r.typeName, this.parent!.typeId ? `Case's type (${this.parent!.typeName})` : "None", `Incident type of ${name}`);
    type.disabled = off;
    type.addEventListener("change", () => void (async () => {
      const before = r.typeId;
      if (await this.save(r.id, withType(type.value), name)) { r.typeId = type.value; r.typeName = type.selectedOptions[0]?.text ?? ""; } else type.value = before;
      this.drawStatus(status, r);
    })());
    const typeField = el("label", "ofs-al-field");
    typeField.append(el("span", "ofs-al-caption", "Incident type"), type);

    const note = el("textarea", "ofs-al-input ofs-al-memo");
    note.rows = 1;
    note.maxLength = 2000;
    note.value = r.description;
    note.disabled = off;
    note.setAttribute("aria-label", `What is wrong with ${name}`);
    const grow = () => { note.style.height = "auto"; if (note.scrollHeight) note.style.height = `${note.scrollHeight + 2}px`; };
    note.addEventListener("input", grow);
    window.requestAnimationFrame(grow);
    note.addEventListener("blur", () => void (async () => {
      const words = note.value.trim();
      if (words !== r.description && await this.save(r.id, { ofs_description: words || null }, name)) r.description = words;
    })());
    const noteField = el("label", "ofs-al-field ofs-al-grow");
    noteField.append(el("span", "ofs-al-caption", "Description"), note);
    fields.append(typeField, noteField);

    const foot = el("div", "ofs-al-foot-row");
    const add = toggle("Add to work order", r.add, `Add ${name} to the next work order`, (on) => void (async () => {
      if (await this.save(r.id, { ofs_addtoworkorder: on }, name)) r.add = on; else add.input.checked = r.add;
      this.drawStatus(status, r);
    })());
    add.input.disabled = off;
    this.drawStatus(status, r);
    foot.append(add.root, status);
    card.append(top, fields, foot);
    return card;
  }

  private drawStatus(status: HTMLElement, r: CaseAsset): void {
    status.replaceChildren();
    if (r.workOrderId) {
      status.append(button("ofs-al-link", r.workOrderName || "Work order", () => void this.openRecord("ofs_workorder", r.workOrderId)), el("span", `ofs-al-chip${r.resolved ? " ofs-al-chip-ok" : ""}`, r.resolved ? "Resolved" : "Not resolved"));
    } else if (r.add) {
      // BL22.6 leaves a row out when neither it nor the case has an incident type.
      status.append(el("span", "ofs-al-meta", r.typeId || this.parent?.typeId ? "Not on a work order yet" : "Needs an incident type to go on a work order"));
    }
  }

  private incidentGroups(): HTMLElement[] {
    const groups = byAsset(this.incidents);
    return groups.map((g) => {
      const card = el("div", "ofs-al-card");
      if (g.assetId) card.append(this.assetHead(g.assetId));
      else if (groups.length > 1) card.append(el("div", "ofs-al-none", "No asset"));
      for (const i of g.rows) card.append(this.incidentRow(i));
      return card;
    });
  }

  private incidentRow(i: Incident): HTMLElement {
    const row = el("div", `ofs-al-incident${i.resolved ? " ofs-al-done" : ""}`), words = el("div", "ofs-al-incident-text"), top = el("div", "ofs-al-name-row");
    const name = i.typeName || i.name || "Incident";
    top.append(el("span", "ofs-al-name", name));
    if (i.primary) top.append(el("span", "ofs-al-chip", "Primary"));
    words.append(top);
    const meta = [i.name && i.name !== name ? i.name : "", durationText(i.minutes), i.location].filter(Boolean).join(" · ");
    if (meta) words.append(el("div", "ofs-al-meta", meta));
    if (i.description) words.append(el("div", "ofs-al-meta ofs-al-clip", i.description));
    const actions = el("div", "ofs-al-incident-actions");
    const done = toggle("Resolved", i.resolved, `${name} is resolved`, (on) => void (async () => {
      if (await this.save(i.id, { ofs_incidentresolved: on }, name)) { i.resolved = on; announceIncidents(this.parentId, this); } else done.input.checked = i.resolved;
      row.classList.toggle("ofs-al-done", i.resolved);
      const count = this.root.querySelector(".ofs-al-count");
      if (count) count.textContent = this.countText();
    })());
    done.input.disabled = this.readOnly || !this.rights.write;
    actions.append(done.root, button("ofs-al-btn ofs-al-small", "Open", () => void this.openRecord(this.spec.table, i.id), { label: `Open the incident ${name}` }));
    const choices: [string, () => void][] = [];
    if (!this.readOnly && this.rights.write && !i.primary) choices.push(["Make primary", () => void this.makePrimary(i, name)]);
    if (!this.readOnly && this.rights.remove) choices.push(["Delete", () => void this.remove(i)]);
    if (choices.length) {
      const more = button("ofs-al-iconbtn", "", () => this.openMenu(more, choices), { icon: "more", label: `More for ${name}` });
      more.setAttribute("aria-haspopup", "menu");
      actions.append(more);
    }
    row.append(words, actions);
    return row;
  }

  private openMenu(anchor: HTMLElement, choices: [string, () => void][]): void {
    const again = this.menu?.parentElement === anchor.parentElement;
    this.closeMenu();
    if (again) return;
    const menu = el("div", "ofs-al-menu");
    menu.setAttribute("role", "menu");
    for (const [words, run] of choices) {
      const b = button("ofs-al-menuitem", words, () => { this.closeMenu(); run(); });
      b.setAttribute("role", "menuitem");
      menu.append(b);
    }
    menu.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); this.closeMenu(); anchor.focus(); } });
    anchor.parentElement!.append(menu);
    // The form cuts off what sticks out below the list, so the last rows' menus open upwards.
    if (menu.getBoundingClientRect().bottom > this.root.getBoundingClientRect().bottom) menu.classList.add("ofs-al-up");
    this.menu = menu;
    (menu.firstElementChild as HTMLElement).focus();
  }

  // ---- Changing ----

  private async save(id: string, values: ComponentFramework.WebApi.Entity, name: string): Promise<boolean> {
    try {
      await this.api.updateRecord(this.spec.table, id, values);
      this.root.querySelector(".ofs-al-alert")?.classList.remove("ofs-al-on");
      return true;
    } catch (e) {
      this.showError(problem(`Couldn't save ${name}.`, e));
      return false;
    }
  }

  private async makePrimary(i: Incident, name: string): Promise<void> {
    if (await this.save(i.id, { ofs_isprimary: true }, name)) await this.changed(); // BL03.3, BL03.4
  }

  private async remove(r: CaseAsset | Incident): Promise<void> {
    const onCase = this.kind === "caseAssets", asset = this.assets.get(r.assetId)?.name ?? "";
    const name = onCase ? asset || "this asset" : (r.typeName || "this incident") + (asset ? ` for ${asset}` : "");
    const ok = await this.context.navigation.openConfirmDialog(onCase
      ? { title: "Take off the case", text: `Take ${name} off this case? Its description here is deleted. The asset itself stays.`, confirmButtonLabel: "Take off" }
      : { title: "Delete incident", text: `Delete ${name}? Its products, services and tasks stay on the work order.`, confirmButtonLabel: "Delete" }); // BL03.9
    if (!ok.confirmed) return;
    try {
      await this.api.deleteRecord(this.spec.table, r.id);
    } catch (e) {
      this.showError(problem(`Couldn't ${onCase ? "take" : "delete"} ${name}${onCase ? " off the case" : ""}.`, e));
      return;
    }
    await this.changed();
  }

  /** Reads the list again, and on a work order the form too: the server keeps its Primary Incident fields in step. */
  private async changed(): Promise<void> {
    await this.reload();
    if (this.kind === "incidents") { announceIncidents(this.parentId, this, true); await this.refreshForm(); }
  }

  private async refreshForm(): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = (window as any).Xrm?.Page?.data;
      // Only this record's own form, and never over changes the user hasn't saved yet.
      if (data?.entity?.getEntityName?.() !== this.spec.parent || cleanId(data.entity.getId()) !== this.parentId || data.entity.getIsDirty()) return;
      await data.refresh(false);
    } catch { /* the form shows it the next time it opens */ }
  }

  /** A record in its own form, as a dialog over this one, so the user comes back to where they were. */
  private async openRecord(table: string, id: string): Promise<void> {
    await this.dialog({ entityName: table, entityId: id });
    if (table === this.spec.table) await this.changed(); else await this.reload();
  }

  private async dialog(page: { entityName: string; entityId?: string; data?: Record<string, string> }): Promise<string> {
    const nav = appNavigation();
    try {
      if (nav?.navigateTo) {
        const r = await nav.navigateTo({ pageType: "entityrecord", ...page }, { target: 2, position: 1, width: { value: 92, unit: "%" }, height: { value: 92, unit: "%" } }) as { savedEntityReference?: { id: string }[] } | undefined;
        return cleanId(r?.savedEntityReference?.[0]?.id);
      }
      const r = await this.context.navigation.openForm({ entityName: page.entityName, entityId: page.entityId }, page.data);
      return cleanId(r?.savedEntityReference?.[0]?.id);
    } catch { return ""; /* closed */ }
  }

  /** An incident without an asset, or with everything filled in at once: the same quick form as before. */
  private async newIncident(): Promise<void> {
    try {
      await this.context.navigation.openForm({ entityName: this.spec.table, useQuickCreateForm: true, createFromEntity: { entityType: this.spec.parent, id: this.parentId } as ComponentFramework.LookupValue });
    } catch { /* closed */ }
    await this.changed();
  }

  private async createAsset(): Promise<Asset | null> {
    const p = this.parent!;
    const id = await this.dialog({ entityName: "ofs_customerasset", ...(p.accountId ? { data: { ofs_account: p.accountId, ofs_accountname: p.accountName, ofs_accounttype: "account" } } : {}) });
    return id ? (await loadAssets(this.api, [id])).get(id) ?? null : null;
  }

  private async openPicker(): Promise<void> {
    if (this.picker) return;
    let primary = null;
    try {
      // As they are now: someone else may have changed the customer or the incidents.
      this.parent = await loadParent(this.api, this.kind, this.parentId);
      if (this.kind === "incidents") primary = await loadPrimary(this.api, this.parentId);
    } catch (e) { this.showError(problem("Couldn't open the list of assets.", e)); return; }
    if (this.picker) return;
    const rows: { assetId: string }[] = this.kind === "caseAssets" ? this.caseAssets : this.incidents;
    this.picker = new Picker({
      api: this.api, kind: this.kind, parent: this.parent, types: this.types, primary, present: new Set(rows.map((r) => r.assetId).filter(Boolean)),
      createAsset: this.rights.createAsset ? () => this.createAsset() : null,
      add: (assets, typeId, description, progress) => this.addAssets(assets, typeId, description, progress),
      onClosed: () => { this.picker = null; },
    });
  }

  /** One at a time: the first incident can become the primary one, and each adds to the work order's duration. */
  private async addAssets(assets: Asset[], typeId: string, description: string, progress: (done: number) => void): Promise<{ failed: Asset[]; reason: string }> {
    const parent = this.parent!, failed: Asset[] = [];
    let reason = "", done = 0;
    const attempt = async (asset: Asset, work: () => Promise<unknown>) => {
      progress(done++);
      try { await work(); } catch (e) { failed.push(asset); reason = problem("", e); }
    };
    if (this.kind === "caseAssets") {
      for (const a of assets) await attempt(a, () => this.api.createRecord(this.spec.table, newCaseAsset(parent, a, typeId, description)));
    } else {
      const primary = await loadPrimary(this.api, parent.id).catch(() => null);
      const plan = planIncidents(assets, typeId, primary);
      if (plan.onPrimary && primary) await attempt(plan.onPrimary, () => this.api.updateRecord(this.spec.table, primary.id, withAsset(plan.onPrimary!)));
      for (const a of plan.create) await attempt(a, () => this.api.createRecord(this.spec.table, newIncident(parent, a, typeId)));
    }
    await this.changed();
    return { failed, reason };
  }
}
