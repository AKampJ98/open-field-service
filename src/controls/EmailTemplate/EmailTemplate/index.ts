// Open Field Service · email template picker (D53, BL22.11).
// A queue's automatic reply to email that becomes a case uses an email template, but Dataverse allows
// no lookup column to email templates (the template table can't be on the "one" side of a relationship).
// So the template's id is kept in a text column, and this control shows that column as a lookup does:
// the template's name as a link, a cross that clears it, and, when it is empty, a search box with a
// list of the organization's email templates. Only the kinds the automatic reply can fill in are
// listed: Contact, Account and User templates.

import { IInputs, IOutputs } from "./generated/ManifestTypes";

const KINDS: Record<string, string> = { contact: "Contact", account: "Account", systemuser: "User" };
const MAX_RESULTS = 50;
const SEARCH_DELAY_MS = 250;

interface Template { id: string; title: string; kind: string }

export class EmailTemplate implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private notify!: () => void;
  private root!: HTMLDivElement;
  private input: HTMLInputElement | null = null;
  private list: HTMLDivElement | null = null;
  private value: string | null = null;
  private drawn: { value: string | null; disabled: boolean } | null = null;
  private results: Template[] = [];
  private active = -1;
  private searches = 0; // a slow answer to an older search is dropped
  private timer: number | undefined;
  private readonly onOutside = (e: Event) => {
    const target = e.target as Node;
    if (this.list && !this.root.contains(target) && !this.list.contains(target)) this.closeList();
  };
  private readonly onMove = (e: Event) => { if (!this.list?.contains(e.target as Node)) this.closeList(); };

  public init(context: ComponentFramework.Context<IInputs>, notifyOutputChanged: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.notify = notifyOutputChanged;
    this.root = document.createElement("div");
    this.root.className = "ofs-et";
    container.appendChild(this.root);
    document.addEventListener("mousedown", this.onOutside, true);
    window.addEventListener("scroll", this.onMove, true);
    window.addEventListener("resize", this.onMove);
    this.updateView(context);
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const raw = context.parameters.value.raw;
    this.value = raw && raw.trim() ? raw.trim() : null;
    const disabled = context.mode.isControlDisabled;
    if (this.drawn && this.drawn.value === this.value && this.drawn.disabled === disabled) return;
    this.drawn = { value: this.value, disabled };
    this.draw();
  }

  public getOutputs(): IOutputs {
    return { value: this.value ?? undefined };
  }

  public destroy(): void {
    this.closeList();
    document.removeEventListener("mousedown", this.onOutside, true);
    window.removeEventListener("scroll", this.onMove, true);
    window.removeEventListener("resize", this.onMove);
  }

  // ---------- Drawing ----------

  private draw(known?: Template): void {
    this.closeList();
    this.root.textContent = "";
    this.input = null;
    const disabled = this.drawn?.disabled ?? false;
    if (this.value) this.drawTag(this.value, disabled, known);
    else this.drawSearch(disabled);
  }

  /** The chosen template: its name, which opens it, and a cross that clears the field. */
  private drawTag(id: string, disabled: boolean, known?: Template): void {
    const tag = document.createElement("div");
    tag.className = "ofs-et-tag";
    const link = document.createElement("a");
    link.className = "ofs-et-link";
    link.href = "#";
    link.textContent = known?.title ?? "…";
    if (known) link.title = `${known.title} (${KINDS[known.kind] ?? known.kind} template)`;
    link.addEventListener("click", (e) => {
      e.preventDefault();
      void this.context.navigation.openForm({ entityName: "template", entityId: id });
    });
    tag.appendChild(link);
    if (!disabled) {
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "ofs-et-clear";
      clear.textContent = "×";
      clear.title = "Remove";
      clear.setAttribute("aria-label", "Remove the email template");
      clear.addEventListener("click", () => {
        this.value = null;
        this.drawn = { value: null, disabled };
        this.notify();
        this.draw();
        this.input?.focus();
      });
      tag.appendChild(clear);
    }
    this.root.appendChild(tag);
    if (known) return;
    void this.loadTitle(id, link);
  }

  private async loadTitle(id: string, link: HTMLAnchorElement): Promise<void> {
    try {
      const row = await this.context.webAPI.retrieveRecord("template", id, "?$select=title,templatetypecode");
      if (this.value !== id) return;
      const title = String(row.title ?? "");
      const kind = String(row.templatetypecode ?? "");
      link.textContent = title;
      link.title = `${title} (${KINDS[kind] ?? kind} template)`;
    } catch {
      if (this.value !== id) return;
      link.textContent = "Email template not found";
      link.classList.add("ofs-et-missing");
      link.title = "The template this queue used no longer exists. Remove it and pick another.";
    }
  }

  /** No template yet: a search box like a lookup's. */
  private drawSearch(disabled: boolean): void {
    const box = document.createElement("div");
    box.className = "ofs-et-box";
    const input = document.createElement("input");
    input.type = "text";
    input.className = "ofs-et-input";
    input.placeholder = disabled ? "---" : "Look for Email Template";
    input.disabled = disabled;
    input.autocomplete = "off";
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-label", this.context.parameters.value.attributes?.DisplayName ?? "Email template");
    input.addEventListener("focus", () => this.search(input.value));
    input.addEventListener("click", () => { if (!this.list) this.search(input.value); });
    input.addEventListener("input", () => {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.search(input.value), SEARCH_DELAY_MS);
    });
    input.addEventListener("keydown", (e) => this.onKey(e));
    box.appendChild(input);
    const icon = document.createElement("button");
    icon.type = "button";
    icon.className = "ofs-et-icon";
    icon.disabled = disabled;
    icon.title = "Search";
    icon.setAttribute("aria-label", "Search email templates");
    icon.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M6.5 1a5.5 5.5 0 0 1 4.38 8.82l3.65 3.65a.75.75 0 0 1-1.06 1.06l-3.65-3.65A5.5 5.5 0 1 1 6.5 1Zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/></svg>';
    icon.addEventListener("click", () => { input.focus(); this.search(input.value); });
    box.appendChild(icon);
    this.root.appendChild(box);
    this.input = input;
  }

  // ---------- Searching ----------

  private search(text: string): void {
    void this.runSearch(text);
  }

  private async runSearch(text: string): Promise<void> {
    if (!this.input || this.input.disabled) return;
    const run = ++this.searches;
    const words = text.trim().replace(/'/g, "''");
    const kinds = Object.keys(KINDS).map((k) => `templatetypecode eq '${k}'`).join(" or ");
    let filter = `ispersonal eq false and (${kinds})`;
    if (words) filter += ` and contains(title,'${encodeURIComponent(words)}')`;
    try {
      const answer = await this.context.webAPI.retrieveMultipleRecords("template", `?$select=title,templatetypecode&$filter=${filter}&$orderby=title&$top=${MAX_RESULTS}`);
      if (run !== this.searches) return;
      this.results = answer.entities.map((r) => ({ id: String(r.templateid), title: String(r.title ?? ""), kind: String(r.templatetypecode ?? "") }));
      this.openList(null);
    } catch (error) {
      if (run !== this.searches) return;
      this.results = [];
      this.openList((error as { message?: string })?.message ?? "The email templates could not be read.");
    }
  }

  private openList(problem: string | null): void {
    const input = this.input;
    if (!input) return;
    if (!this.list) {
      this.list = document.createElement("div");
      this.list.className = "ofs-et-list";
      this.list.id = `ofs-et-list-${Math.random().toString(36).slice(2)}`;
      this.list.setAttribute("role", "listbox");
      document.body.appendChild(this.list);
      input.setAttribute("aria-controls", this.list.id);
      input.setAttribute("aria-expanded", "true");
    }
    this.list.textContent = "";
    this.active = this.results.length ? 0 : -1;
    if (problem || !this.results.length) {
      const empty = document.createElement("div");
      empty.className = "ofs-et-empty";
      empty.textContent = problem ?? "No email templates found. Make one under Settings › Templates › Email Templates, for Contact, Account or User.";
      this.list.appendChild(empty);
      this.place(input, this.list);
      return;
    }
    this.results.forEach((t, i) => {
      const item = document.createElement("div");
      item.className = "ofs-et-item";
      item.setAttribute("role", "option");
      item.id = `${this.list?.id}-${i}`;
      const name = document.createElement("div");
      name.className = "ofs-et-name";
      name.textContent = t.title;
      const kind = document.createElement("div");
      kind.className = "ofs-et-kind";
      kind.textContent = KINDS[t.kind] ?? t.kind;
      item.appendChild(name);
      item.appendChild(kind);
      // mousedown, not click: the input keeps its focus, and the list isn't closed first.
      item.addEventListener("mousedown", (e) => { e.preventDefault(); this.choose(t); });
      item.addEventListener("mouseenter", () => this.highlight(i));
      this.list?.appendChild(item);
    });
    this.place(input, this.list);
    this.highlight(this.active);
  }

  /** Below the field, as a lookup's list; above it when there is more room there, so it never runs off the screen. */
  private place(input: HTMLElement, list: HTMLElement): void {
    const rect = input.getBoundingClientRect();
    const width = Math.max(Math.round(rect.width), 280);
    list.style.width = `${width}px`;
    list.style.left = `${Math.round(Math.max(4, Math.min(rect.left, window.innerWidth - width - 4)))}px`;
    const below = window.innerHeight - rect.bottom - 8;
    const above = rect.top - 8;
    const up = list.scrollHeight > below && above > below;
    list.style.maxHeight = `${Math.round(Math.min(320, up ? above : below))}px`;
    list.style.top = up ? "auto" : `${Math.round(rect.bottom + 2)}px`;
    list.style.bottom = up ? `${Math.round(window.innerHeight - rect.top + 2)}px` : "auto";
  }

  private highlight(index: number): void {
    if (!this.list) return;
    this.active = index;
    Array.from(this.list.querySelectorAll(".ofs-et-item")).forEach((el, i) => {
      el.classList.toggle("ofs-et-active", i === index);
      el.setAttribute("aria-selected", i === index ? "true" : "false");
      if (i === index) el.scrollIntoView({ block: "nearest" });
    });
    if (index >= 0 && this.list) this.input?.setAttribute("aria-activedescendant", `${this.list.id}-${index}`);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!this.list) { this.search(this.input?.value ?? ""); return; }
      if (!this.results.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      this.highlight((this.active + step + this.results.length) % this.results.length);
    } else if (e.key === "Enter") {
      if (this.list && this.active >= 0 && this.results[this.active]) { e.preventDefault(); this.choose(this.results[this.active]); }
    } else if (e.key === "Escape") {
      if (this.list) { e.preventDefault(); this.closeList(); }
    }
  }

  private choose(t: Template): void {
    this.value = t.id;
    this.drawn = { value: t.id, disabled: false };
    this.notify();
    this.draw(t);
  }

  private closeList(): void {
    window.clearTimeout(this.timer);
    this.searches++;
    if (this.list) { this.list.remove(); this.list = null; }
    this.input?.setAttribute("aria-expanded", "false");
    this.input?.removeAttribute("aria-activedescendant");
  }
}
