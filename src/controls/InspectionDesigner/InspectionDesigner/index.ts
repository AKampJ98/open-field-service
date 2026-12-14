// Open Field Service · the inspection template designer (D42, BL17.1–BL17.3, BL17.11).
// On the inspection template form, bound to Survey Definition and Status. Pages and questions are
// added, edited, moved, copied and deleted; Preview shows the checklist as technicians see it
// (SurveyJS Form Library); JSON shows and takes the raw template; Import and Export read and
// write .json files; Publish checks the template and sets Status to Published, and Revise sets it
// back to Draft. The template is written to the form as it is edited, so the form's Save and its
// unsaved-changes warning work as usual. The format and its checks are in shared/inspection.ts.

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { Model, ConditionsParser, type SurveyModel } from "survey-core";
import DefaultLightPanelless from "survey-core/themes/default-light-panelless";
import { renderSurvey, unmountComponentAtNode } from "survey-js-ui";
import {
  KINDS, OPERATORS, allNames, applyKind, buildCondition, checkTemplate, isChoiceKind, kindLabel, kindOf, parseCondition, readTemplate, textOf, uniqueName,
  type Choice, type Condition, type Kind, type Operator, type Page, type Question, type Template,
} from "../../shared/inspection";

const P = 583120000;
const DRAFT = P, PUBLISHED = P + 1;
const RULES = ["visibleIf", "enableIf", "requiredIf"] as const;
const NAME_OK = /^[A-Za-z0-9_-]+$/;

const THEME = {
  ...DefaultLightPanelless,
  cssVariables: {
    ...DefaultLightPanelless.cssVariables,
    "--sjs2-color-project-brand-600": "#0f6cbd",
    "--sjs2-typography-font-family-text": "'Segoe UI', 'Segoe UI Web (West European)', -apple-system, BlinkMacSystemFont, Roboto, 'Helvetica Neue', sans-serif",
    "--sjs2-color-utility-surface-survey": "transparent",
  },
};

type Tab = "questions" | "preview" | "json";
interface Candidate { name: string; label: string; choices: { value: string; text: string }[] }
type Child = Node | string | null | undefined | false;
interface Props { class?: string; text?: string; title?: string; type?: string; value?: string; placeholder?: string; disabled?: boolean; checked?: boolean; rows?: number; for?: string; id?: string;
  on?: Partial<Record<"click" | "input" | "change" | "blur" | "keydown", (e: Event) => void>>; aria?: string }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.class) e.className = props.class;
  if (props.text !== undefined) e.textContent = props.text;
  if (props.title) e.title = props.title;
  if (props.aria) e.setAttribute("aria-label", props.aria);
  if (props.id) e.id = props.id;
  if (props.for) e.setAttribute("for", props.for);
  const anyEl = e as unknown as Record<string, unknown>;
  if (props.type !== undefined) anyEl.type = props.type;
  if (props.value !== undefined) anyEl.value = props.value;
  if (props.placeholder !== undefined) anyEl.placeholder = props.placeholder;
  if (props.disabled !== undefined) anyEl.disabled = props.disabled;
  if (props.checked !== undefined) anyEl.checked = props.checked;
  if (props.rows !== undefined) anyEl.rows = props.rows;
  for (const [ev, fn] of Object.entries(props.on ?? {})) if (fn) e.addEventListener(ev, fn);
  for (const c of children) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}

/** replaceChildren that skips empty children. */
function fill(host: Element, ...children: Child[]): void {
  host.replaceChildren(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
}

let uid = 0;
const nextId = () => `ofs-idsg-${++uid}`;

export class InspectionDesigner implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private notify!: () => void;
  private root!: HTMLDivElement;
  private toolbar!: HTMLDivElement;
  private msg!: HTMLDivElement;
  private body!: HTMLDivElement;
  private pagesPane: HTMLDivElement | null = null;
  private questionsPane: HTMLDivElement | null = null;
  private propsPane: HTMLDivElement | null = null;
  private fileInput!: HTMLInputElement;

  private t: Template = { pages: [] };
  /** The designer's JSON: loaded from the form, or last given back to it. */
  private json: string | null = null;
  /** The form's last values, so a change made elsewhere (a reload, Discard) can be told from one still on its way back. */
  private formJson: string | null = null;
  /**
   * The JSON given back to the form and not yet seen again in updateView, oldest first. When someone
   * types fast, the form hands back earlier versions while newer ones are on their way: those are
   * echoes of our own edits, not changes made elsewhere, and must not reload the designer.
   */
  private sent: string[] = [];
  private formState: number | null = null;
  private formVersion: string | null = null;
  private state = DRAFT;
  private tab: Tab = "questions";
  private page = 0;
  private question: number | null = null;
  private column: number | null = null;
  private showTemplate = false;
  private autoNamed = new WeakSet<object>();
  private textRules = new WeakSet<object>();
  private preview: SurveyModel | null = null;
  private readOnly = false;

  public init(context: ComponentFramework.Context<IInputs>, notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.notify = notify;
    this.root = el("div", { class: "ofs-idsg" });
    this.toolbar = el("div", { class: "ofs-idsg-toolbar" });
    this.msg = el("div", { class: "ofs-idsg-msg" });
    this.msg.hidden = true;
    this.body = el("div", { class: "ofs-idsg-body" });
    this.fileInput = el("input", { type: "file", class: "ofs-idsg-file", on: { change: () => void this.importFile() } });
    this.fileInput.accept = ".json,application/json";
    this.root.append(this.toolbar, this.msg, this.body, this.fileInput);
    container.appendChild(this.root);
    this.updateView(context);
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const raw = context.parameters.definition.raw ?? "";
    const state = context.parameters.state.raw ?? DRAFT;
    let redraw = false;
    if (raw !== this.formJson) {
      this.formJson = raw;
      const echo = this.sent.indexOf(raw);
      if (echo >= 0) this.sent.splice(0, echo + 1);
      else if (raw !== this.json) {
        this.sent = [];
        // Loaded, saved elsewhere or discarded: take the form's JSON.
        this.json = raw;
        const parsed = readTemplate(raw);
        this.t = parsed && Array.isArray(parsed.pages) ? parsed : { title: context.parameters.name.raw ?? "", pages: [{ name: "page1", title: "Page 1", elements: [] }] };
        if (raw.trim() && !parsed) this.message("The Survey Definition isn't valid JSON, so the designer starts empty. Open the JSON tab to see and fix it.", "error");
        this.page = 0; this.question = null; this.column = null;
        redraw = true;
      }
    }
    const version = context.parameters.version.raw ?? "";
    if (version !== this.formVersion) {
      // Saved and published: the "save to publish" hint is done.
      if (this.formVersion !== null) this.message(null);
      this.formVersion = version;
      redraw = true;
    }
    if (state !== this.formState) {
      this.formState = state;
      if (state !== this.state) { this.state = state; redraw = true; }
    }
    const readOnly = this.state === PUBLISHED || context.mode.isControlDisabled;
    if (readOnly !== this.readOnly) { this.readOnly = readOnly; redraw = true; }
    if (redraw || !this.toolbar.firstChild) this.render();
  }

  public getOutputs(): IOutputs {
    return { definition: this.json ?? undefined, state: this.state };
  }

  public destroy(): void { this.unmountPreview(); }

  // ---------- Changes ----------

  /** The template changed: give it back to the form. `redraw` redraws the lists, not the properties being typed in. */
  private commit(redraw: "none" | "lists" | "all" = "lists"): void {
    if (this.readOnly) return;
    this.json = JSON.stringify(this.t, null, 2);
    this.sent.push(this.json);
    if (this.sent.length > 200) this.sent.shift();
    this.notify();
    if (redraw === "all") this.renderBody();
    else if (redraw === "lists") { this.renderPages(); this.renderQuestions(); }
  }

  private get pages(): Page[] { return this.t.pages; }
  private get currentPage(): Page | null { return this.pages[this.page] ?? null; }
  private elements(p: Page | null): Question[] { if (!p) return []; if (!Array.isArray(p.elements)) p.elements = []; return p.elements; }
  private get currentQuestion(): Question | null { return this.question === null ? null : this.elements(this.currentPage)[this.question] ?? null; }

  // ---------- Toolbar and messages ----------

  private render(): void {
    this.renderToolbar();
    this.renderBody();
  }

  private renderToolbar(): void {
    const tab = (id: Tab, label: string) => el("button", { type: "button", class: `ofs-idsg-tab${this.tab === id ? " is-on" : ""}`, text: label,
      on: { click: () => { this.tab = id; this.render(); } } });
    const version = this.context.parameters.version.raw;
    const status = this.state === PUBLISHED ? `Published${version ? ` · version ${version}` : ""}`
      : `Draft${version ? ` · version ${version} is published` : " · not published yet"}`;
    const right: Child[] = [el("span", { class: "ofs-idsg-status", text: status })];
    const disabled = this.context.mode.isControlDisabled;
    right.push(el("button", { type: "button", class: "ofs-idsg-btn", text: "Import", disabled: this.readOnly, title: "Read a .json file into this draft", on: { click: () => this.fileInput.click() } }));
    right.push(el("button", { type: "button", class: "ofs-idsg-btn", text: "Export", title: "Download the template as a .json file", on: { click: () => this.exportFile() } }));
    if (this.state === PUBLISHED) right.push(el("button", { type: "button", class: "ofs-idsg-btn", text: "Revise", disabled, title: "Set the template back to Draft so it can change", on: { click: () => this.setState(DRAFT) } }));
    else right.push(el("button", { type: "button", class: "ofs-idsg-btn ofs-idsg-primary", text: "Publish", disabled, title: "Check the template and publish it as a new version", on: { click: () => this.publish() } }));
    this.toolbar.replaceChildren(
      el("div", { class: "ofs-idsg-tabs" }, tab("questions", "Questions"), tab("preview", "Preview"), tab("json", "JSON")),
      el("div", { class: "ofs-idsg-right" }, ...right));
  }

  private message(text: string | null, kind: "info" | "error" | "success" = "info", list: string[] = []): void {
    this.msg.hidden = !text;
    this.msg.className = `ofs-idsg-msg ofs-idsg-${kind}`;
    this.msg.replaceChildren();
    if (!text) return;
    this.msg.append(el("span", { text }));
    if (list.length) this.msg.append(el("ul", {}, ...list.map((l) => el("li", { text: l }))));
    this.msg.append(el("button", { type: "button", class: "ofs-idsg-x", text: "×", aria: "Close the message", on: { click: () => this.message(null) } }));
  }

  // ---------- Publish, Revise (BL17.2–BL17.3) ----------

  private problems(): string[] {
    return [...checkTemplate(this.t), ...ruleProblems(this.t)];
  }

  private publish(): void {
    const problems = this.problems();
    if (problems.length) { this.message("The template can't be published yet:", "error", problems.slice(0, 12)); return; }
    this.setState(PUBLISHED);
    this.message("Ready to publish. Save the template to publish it as a new version; work orders that already have it keep their version.", "success");
  }

  private setState(state: number): void {
    this.state = state;
    this.readOnly = state === PUBLISHED || this.context.mode.isControlDisabled;
    this.notify();
    if (state === DRAFT) this.message("Save the template to revise it. It can change again, and the next publish makes a new version.", "info");
    this.render();
  }

  // ---------- Import, export, JSON (BL17.11) ----------

  private async importFile(): Promise<void> {
    const file = this.fileInput.files?.[0];
    this.fileInput.value = "";
    if (!file) return;
    try { await this.replaceWith(await file.text(), `the file ${file.name}`); }
    catch (e) { this.message(`The file couldn't be read: ${(e as Error).message}`, "error"); }
  }

  private async replaceWith(text: string, source: string): Promise<boolean> {
    if (this.readOnly) return false;
    const problems = [...checkTemplate(text)];
    const parsed = readTemplate(text);
    if (parsed) problems.push(...ruleProblems(parsed));
    if (problems.length || !parsed) { this.message(`Nothing was imported: ${source} has problems.`, "error", problems.slice(0, 12)); return false; }
    const hasQuestions = this.pages.some((p) => this.elements(p).length > 0);
    if (hasQuestions) {
      const answer = await this.context.navigation.openConfirmDialog({ title: "Replace the template?", text: `The pages and questions are replaced by ${source}. Nothing is saved until you save the form.`, confirmButtonLabel: "Replace", cancelButtonLabel: "Cancel" });
      if (!answer.confirmed) return false;
    }
    this.t = parsed;
    this.page = 0; this.question = null; this.column = null;
    this.commit("none");
    this.render();
    this.message(`Imported ${source}: ${this.pages.length} ${this.pages.length === 1 ? "page" : "pages"}. Check it in Preview, then save.`, "success");
    return true;
  }

  private exportFile(): void {
    const text = JSON.stringify(this.t, null, 2);
    const name = (this.context.parameters.name.raw || textOf(this.t.title) || "inspection").replace(/[\\/:*?"<>|]+/g, "-");
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = el("a");
    a.href = url;
    a.download = `${name}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ---------- Body ----------

  private renderBody(): void {
    this.unmountPreview();
    this.body.replaceChildren();
    this.pagesPane = this.questionsPane = this.propsPane = null;
    if (this.tab === "preview") return this.renderPreview();
    if (this.tab === "json") return this.renderJson();
    if (this.readOnly && this.state === PUBLISHED) this.body.append(el("p", { class: "ofs-idsg-note", text: "Published templates are read-only. Revise it to make changes; Preview and Export still work." }));
    this.pagesPane = el("div", { class: "ofs-idsg-pane ofs-idsg-pages" });
    this.questionsPane = el("div", { class: "ofs-idsg-pane ofs-idsg-questions" });
    this.propsPane = el("div", { class: "ofs-idsg-pane ofs-idsg-props" });
    this.body.append(el("div", { class: "ofs-idsg-grid" }, this.pagesPane, this.questionsPane, this.propsPane));
    this.renderPages();
    this.renderQuestions();
    this.renderProps();
  }

  private renderPages(): void {
    const pane = this.pagesPane;
    if (!pane) return;
    const items = this.pages.map((p, i) => {
      const selected = i === this.page && !this.showTemplate;
      const row = el("div", { class: `ofs-idsg-item${selected ? " is-on" : ""}` },
        el("button", { type: "button", class: "ofs-idsg-pick", on: { click: () => { this.page = i; this.question = null; this.column = null; this.showTemplate = false; this.renderBody(); } } },
          el("span", { class: "ofs-idsg-num", text: `${i + 1}.` }), el("span", { text: textOf(p.title) ?? p.name ?? `Page ${i + 1}` }), p.visibleIf ? el("span", { class: "ofs-idsg-flag", text: "⚑", title: `Shown when ${p.visibleIf}` }) : null));
      if (selected && !this.readOnly) row.append(this.rowActions(this.pages, i, (n) => { this.page = n; }, "page", () => this.copyPage(i)));
      return row;
    });
    fill(pane, 
      el("div", { class: "ofs-idsg-head", text: "Pages" }),
      el("button", { type: "button", class: `ofs-idsg-item ofs-idsg-pick ofs-idsg-template${this.showTemplate ? " is-on" : ""}`, text: "Template title and description",
        on: { click: () => { this.showTemplate = true; this.question = null; this.column = null; this.renderBody(); } } }),
      ...items,
      this.readOnly ? null : el("button", { type: "button", class: "ofs-idsg-add", text: "+ Page", on: { click: () => this.addPage() } }));
  }

  private renderQuestions(): void {
    const pane = this.questionsPane;
    if (!pane) return;
    const page = this.currentPage;
    const list = this.elements(page);
    const rows = list.map((q, i) => {
      const selected = i === this.question && !this.showTemplate;
      const kind = q && typeof q === "object" ? kindOf(q) : "text";
      const supported = q && KINDS.some((k) => k.kind === kind);
      const row = el("div", { class: `ofs-idsg-item${selected ? " is-on" : ""}` },
        el("button", { type: "button", class: "ofs-idsg-pick", on: { click: () => { this.question = i; this.column = null; this.showTemplate = false; this.renderBody(); } } },
          el("span", { class: "ofs-idsg-num", text: `${i + 1}` }),
          el("span", { class: "ofs-idsg-qtitle", text: textOf(q?.title) ?? q?.name ?? "" }),
          q?.isRequired ? el("span", { class: "ofs-idsg-req", text: "*", title: "Required" }) : null,
          RULES.some((r) => q?.[r]) ? el("span", { class: "ofs-idsg-flag", text: "⚑", title: RULES.filter((r) => q?.[r]).map((r) => `${r}: ${q[r]}`).join("\n") }) : null,
          el("span", { class: "ofs-idsg-kind", text: supported ? kindLabel(kind) : `${q?.type} (not supported)` })));
      if (selected && !this.readOnly) row.append(this.rowActions(list, i, (n) => { this.question = n; }, "question", () => this.copyQuestion(i), true));
      return row;
    });
    const add = this.readOnly || !page ? null : this.kindPicker("+ Question", KINDS, (k) => this.addQuestion(k));
    fill(pane, 
      el("div", { class: "ofs-idsg-head", text: page ? `${this.page + 1}. ${textOf(page.title) ?? page.name ?? "Page"}` : "No pages" }),
      ...(rows.length ? rows : [el("p", { class: "ofs-idsg-note", text: page ? "No questions on this page yet." : "Add a page first." })]),
      add);
  }

  private kindPicker(label: string, kinds: typeof KINDS, pick: (k: Kind) => void): HTMLSelectElement {
    const s = el("select", { class: "ofs-idsg-add", aria: label, on: { change: () => { const v = s.value as Kind; s.value = ""; if (v) pick(v); } } },
      el("option", { value: "", text: label }), ...kinds.map((k) => el("option", { value: k.kind, text: k.label })));
    return s;
  }

  /** Up, down, copy and delete for the selected row of a list. Questions move across pages at the ends. */
  private rowActions<T>(list: T[], i: number, set: (n: number) => void, what: string, copy: () => void, acrossPages = false): HTMLDivElement {
    const move = (d: number) => {
      const j = i + d;
      if (j >= 0 && j < list.length) { [list[i], list[j]] = [list[j], list[i]]; set(j); this.commit("all"); return; }
      if (!acrossPages) return;
      const target = this.page + d;
      if (target < 0 || target >= this.pages.length) return;
      const [q] = list.splice(i, 1);
      const dest = this.elements(this.pages[target]);
      if (d < 0) dest.push(q as unknown as Question); else dest.unshift(q as unknown as Question);
      this.page = target;
      this.question = d < 0 ? dest.length - 1 : 0;
      this.commit("all");
    };
    return el("div", { class: "ofs-idsg-actions" },
      el("button", { type: "button", class: "ofs-idsg-icon", text: "↑", title: `Move the ${what} up`, aria: `Move the ${what} up`, on: { click: () => move(-1) } }),
      el("button", { type: "button", class: "ofs-idsg-icon", text: "↓", title: `Move the ${what} down`, aria: `Move the ${what} down`, on: { click: () => move(1) } }),
      el("button", { type: "button", class: "ofs-idsg-icon", text: "⧉", title: `Copy the ${what}`, aria: `Copy the ${what}`, on: { click: copy } }),
      el("button", { type: "button", class: "ofs-idsg-icon ofs-idsg-danger", text: "🗑", title: `Delete the ${what}`, aria: `Delete the ${what}`, on: { click: () => void this.remove(what) } }));
  }

  // ---------- Adding, copying, deleting ----------

  private addPage(): void {
    const n = this.pages.length + 1;
    const names = new Set(this.pages.map((p) => p.name ?? ""));
    this.pages.push({ name: uniqueName(`page${n}`, names, "page"), title: `Page ${n}`, elements: [] });
    this.page = this.pages.length - 1;
    this.question = null; this.column = null; this.showTemplate = false;
    this.commit("all");
  }

  private copyPage(i: number): void {
    const copy = JSON.parse(JSON.stringify(this.pages[i])) as Page;
    const taken = allNames(this.t);
    copy.name = uniqueName(`${copy.name ?? "page"}_copy`, new Set(this.pages.map((p) => p.name ?? "")));
    if (copy.title) copy.title = `${textOf(copy.title) ?? ""} (copy)`;
    for (const q of this.elements(copy)) { q.name = uniqueName(q.name, taken); taken.add(q.name); }
    this.pages.splice(i + 1, 0, copy);
    this.page = i + 1; this.question = null;
    this.commit("all");
  }

  private addQuestion(kind: Kind): void {
    const list = this.elements(this.currentPage);
    const q: Question = { type: "text", name: uniqueName("New question", allNames(this.t)), title: "New question" };
    applyKind(q, kind);
    if (kind === "matrixdynamic") q.displayMode = "list";
    this.autoNamed.add(q);
    const at = this.question === null ? list.length : this.question + 1;
    list.splice(at, 0, q);
    this.question = at; this.column = null; this.showTemplate = false;
    this.commit("all");
    const title = this.propsPane?.querySelector<HTMLTextAreaElement>("textarea[data-prop=title]");
    title?.focus(); title?.select();
  }

  private copyQuestion(i: number): void {
    const list = this.elements(this.currentPage);
    const copy = JSON.parse(JSON.stringify(list[i])) as Question;
    copy.name = uniqueName(copy.name, allNames(this.t));
    list.splice(i + 1, 0, copy);
    this.question = i + 1;
    this.commit("all");
  }

  private async remove(what: string): Promise<void> {
    const name = what === "page" ? textOf(this.currentPage?.title) ?? "this page" : textOf(this.currentQuestion?.title) ?? this.currentQuestion?.name ?? "this question";
    const extra = what === "page" && this.elements(this.currentPage).length ? ` and its ${this.elements(this.currentPage).length} questions` : "";
    const answer = await this.context.navigation.openConfirmDialog({ title: `Delete the ${what}?`, text: `Delete "${name}"${extra}? Nothing is saved until you save the form.`, confirmButtonLabel: "Delete", cancelButtonLabel: "Cancel" });
    if (!answer.confirmed) return;
    if (what === "page") { this.pages.splice(this.page, 1); this.page = Math.max(0, this.page - 1); this.question = null; }
    else if (this.question !== null) { this.elements(this.currentPage).splice(this.question, 1); this.question = null; }
    this.column = null;
    this.commit("all");
  }

  // ---------- Properties ----------

  private renderProps(): void {
    const pane = this.propsPane;
    if (!pane) return;
    const ro = this.readOnly;
    if (this.showTemplate) {
      fill(pane, el("div", { class: "ofs-idsg-head", text: "Template" }),
        this.textField("Title", textOf(this.t.title) ?? "", (v) => { setText(this.t, "title", v); this.commit("none"); }, ro),
        this.textField("Description", textOf(this.t.description) ?? "", (v) => { setText(this.t, "description", v); this.commit("none"); }, ro, 3),
        this.checkField("Show question numbers", this.t.showQuestionNumbers !== "off" && this.t.showQuestionNumbers !== false && this.t.myShowQuestionNumbers !== false,
          (v) => { this.t.showQuestionNumbers = v ? "on" : "off"; if (typeof this.t.myShowQuestionNumbers === "boolean") this.t.myShowQuestionNumbers = v; this.commit("none"); }, ro),
        el("p", { class: "ofs-idsg-note", text: "The template's name and description on the form are for the office. Title and description here are part of the checklist." }));
      return;
    }
    const page = this.currentPage;
    const q = this.currentQuestion;
    if (!page) { fill(pane, el("p", { class: "ofs-idsg-note", text: "Add a page to start." })); return; }
    if (!q) {
      fill(pane, el("div", { class: "ofs-idsg-head", text: "Page" }),
        this.textField("Title", textOf(page.title) ?? "", (v) => { setText(page, "title", v); this.commit(); }, ro),
        this.textField("Description", textOf(page.description) ?? "", (v) => { setText(page, "description", v); this.commit("none"); }, ro, 2),
        this.ruleField(page, this.candidates(null), ro));
      return;
    }
    if (q.type === "matrixdynamic" && this.column !== null && Array.isArray(q.columns) && q.columns[this.column]) {
      const col = q.columns[this.column];
      fill(pane, 
        el("button", { type: "button", class: "ofs-idsg-link", text: `← ${textOf(q.title) ?? q.name}`, on: { click: () => { this.column = null; this.renderProps(); } } }),
        el("div", { class: "ofs-idsg-head", text: "Column" }),
        ...this.questionFields(col, ro, q));
      return;
    }
    fill(pane, el("div", { class: "ofs-idsg-head", text: "Question" }), ...this.questionFields(q, ro));
  }

  /** The fields of a question, or of a table's column when `table` is given. */
  private questionFields(q: Question, ro: boolean, table?: Question): Node[] {
    const isColumn = !!table;
    const cellDefault = isColumn ? (table!.cellType ?? "dropdown") : undefined;
    const kind = kindOf(q, cellDefault);
    const kinds = KINDS.filter((k) => !isColumn || k.cell);
    const supported = kinds.some((k) => k.kind === kind);
    const out: Node[] = [];

    const typeSelect = el("select", { disabled: ro, on: { change: () => { applyKind(q, typeSelect.value as Kind, isColumn); if (typeSelect.value === "matrixdynamic") q.displayMode = "list"; this.commit("all"); } } },
      ...(supported ? [] : [el("option", { value: "", text: `${isColumn ? q.cellType : q.type} (not supported)` })]),
      ...kinds.map((k) => el("option", { value: k.kind, text: k.label })));
    typeSelect.value = supported ? kind : "";
    out.push(this.field("Type", typeSelect));

    const taken = () => { const s = allNames(this.t); if (isColumn) { s.clear(); for (const c of table!.columns ?? []) if (c !== q) s.add(c.name); } else s.delete(q.name); return s; };
    const nameInput = el("input", { type: "text", value: q.name ?? "", disabled: ro });
    const nameError = el("div", { class: "ofs-idsg-error" });
    const applyName = (name: string, fromTitle = false) => {
      if (!name || name === q.name) { nameError.textContent = ""; return; }
      if (!NAME_OK.test(name)) { nameError.textContent = "Use letters, digits, - and _ only."; return; }
      if (taken().has(name)) { nameError.textContent = "Another question has this name."; return; }
      nameError.textContent = "";
      const old = q.name;
      q.name = name;
      if (old) renameInRules(this.t, isColumn ? `row.${old}` : old, isColumn ? `row.${name}` : name);
      if (fromTitle) nameInput.value = name; else this.autoNamed.delete(q);
      this.commit();
    };
    nameInput.addEventListener("change", () => applyName(nameInput.value.trim()));

    out.push(this.textField(isColumn ? "Column" : "Question", textOf(q.title) ?? "", (v) => {
      setText(q, "title", v);
      if (this.autoNamed.has(q) && v.trim()) applyName(uniqueName(v, taken()), true);
      else this.commit();
    }, ro, 2, "title"));
    out.push(this.field("Name", nameInput, "The answer's key in the JSON and in reports. Rules refer to it."), nameError);
    out.push(this.textField("Help text", textOf(q.description) ?? "", (v) => { setText(q, "description", v); this.commit("none"); }, ro, 2));
    out.push(this.checkField("Required", !!q.isRequired, (v) => { if (v) q.isRequired = true; else delete q.isRequired; this.commit(); }, ro));

    if (kind === "text") out.push(this.textField("Placeholder", String(q.placeholder ?? ""), (v) => { setOrDelete(q, "placeholder", v); this.commit("none"); }, ro));
    if (kind === "number") {
      out.push(el("div", { class: "ofs-idsg-two" },
        this.numberField("Minimum", q.min, (v) => { setOrDelete(q, "min", v); this.commit("none"); }, ro),
        this.numberField("Maximum", q.max, (v) => { setOrDelete(q, "max", v); this.commit("none"); }, ro)));
    }
    if (kind === "comment") out.push(this.numberField("Rows", q.rows, (v) => { setOrDelete(q, "rows", v); this.commit("none"); }, ro));
    if (isChoiceKind(kind)) out.push(this.choicesField(q, ro));
    if (kind === "file") {
      out.push(this.checkField("Several files", !!q.allowMultiple, (v) => { setOrDelete(q, "allowMultiple", v || undefined); this.commit("none"); }, ro));
      out.push(this.checkField("Photos only", q.acceptedTypes === "image/*", (v) => { setOrDelete(q, "acceptedTypes", v ? "image/*" : undefined); this.commit("none"); }, ro));
    }
    if (kind === "matrixdynamic" && !isColumn) out.push(...this.tableFields(q, ro));
    out.push(this.ruleField(q, this.candidates(q, table), ro));
    const others = (["enableIf", "requiredIf"] as const).filter((r) => q[r]);
    if (others.length) out.push(el("p", { class: "ofs-idsg-note", text: `Also has ${others.map((r) => `${r} "${q[r]}"`).join(" and ")}, kept from the JSON. Edit them on the JSON tab.` }));
    return out;
  }

  private tableFields(q: Question, ro: boolean): Node[] {
    const cols = Array.isArray(q.columns) ? q.columns : (q.columns = []);
    const layout = el("select", { disabled: ro, on: { change: () => { setOrDelete(q, "displayMode", layout.value || undefined); this.commit("none"); } } },
      el("option", { value: "list", text: "A block of fields per row (best on phones)" }), el("option", { value: "table", text: "A table" }), el("option", { value: "", text: "Automatic" }));
    layout.value = typeof q.displayMode === "string" ? q.displayMode : "";
    const colRows = cols.map((c, i) => el("div", { class: "ofs-idsg-item" },
      el("button", { type: "button", class: "ofs-idsg-pick", on: { click: () => { this.column = i; this.renderProps(); } } },
        el("span", { class: "ofs-idsg-qtitle", text: textOf(c.title) ?? c.name }), c.isRequired ? el("span", { class: "ofs-idsg-req", text: "*" }) : null,
        el("span", { class: "ofs-idsg-kind", text: kindLabel(kindOf(c, q.cellType ?? "dropdown")) })),
      ro ? null : el("div", { class: "ofs-idsg-actions" },
        el("button", { type: "button", class: "ofs-idsg-icon", text: "↑", aria: "Move the column up", on: { click: () => { if (i > 0) { [cols[i - 1], cols[i]] = [cols[i], cols[i - 1]]; this.commit("all"); } } } }),
        el("button", { type: "button", class: "ofs-idsg-icon", text: "↓", aria: "Move the column down", on: { click: () => { if (i < cols.length - 1) { [cols[i + 1], cols[i]] = [cols[i], cols[i + 1]]; this.commit("all"); } } } }),
        el("button", { type: "button", class: "ofs-idsg-icon ofs-idsg-danger", text: "🗑", aria: "Delete the column", on: { click: () => { cols.splice(i, 1); this.commit("all"); } } }))));
    const addColumn = ro ? null : this.kindPicker("+ Column", KINDS.filter((k) => k.cell), (k) => {
      const c: Question = { type: "", name: uniqueName("New column", new Set(cols.map((x) => x.name))), title: "New column" };
      applyKind(c, k, true);
      delete (c as Record<string, unknown>).type;
      this.autoNamed.add(c);
      cols.push(c);
      this.column = cols.length - 1;
      this.commit("all");
    });
    return [
      this.field("Layout", layout),
      el("div", { class: "ofs-idsg-two" },
        this.numberField("Rows to start with", q.rowCount, (v) => { setOrDelete(q, "rowCount", v); this.commit("none"); }, ro),
        this.numberField("Maximum rows", q.maxRowCount, (v) => { setOrDelete(q, "maxRowCount", v); this.commit("none"); }, ro)),
      el("div", { class: "ofs-idsg-two" },
        this.textField("Add row text", textOf(q.addRowText) ?? "", (v) => { setText(q, "addRowText", v); this.commit("none"); }, ro),
        this.textField("Remove row text", textOf(q.removeRowText) ?? "", (v) => { setText(q, "removeRowText", v); this.commit("none"); }, ro)),
      el("div", { class: "ofs-idsg-label", text: "Columns" }), ...colRows, addColumn ?? el("span"),
    ];
  }

  private choicesField(q: Question, ro: boolean): Node {
    const list = Array.isArray(q.choices) ? q.choices : (q.choices = []);
    const box = el("div", { class: "ofs-idsg-choices" });
    const draw = () => {
      fill(box, el("div", { class: "ofs-idsg-choice ofs-idsg-choice-head" }, el("span", { text: "Text" }), el("span", { text: "Value (empty: the text)" })),
        ...list.map((c, i) => {
          const text = typeof c === "object" && c ? textOf(c.text) ?? String(c.value ?? "") : String(c);
          const value = typeof c === "object" && c ? String(c.value ?? "") : "";
          const custom = value !== "" && value !== text ? value : "";
          const update = () => {
            const t = tIn.value, v = vIn.value.trim();
            const extra = typeof c === "object" && c ? Object.fromEntries(Object.entries(c).filter(([k]) => k !== "value" && k !== "text")) : {};
            list[i] = (!v || v === t) && Object.keys(extra).length === 0 ? t : { ...extra, value: v || t, text: t } as Choice;
            this.commit("none");
          };
          const tIn = el("input", { type: "text", value: text, disabled: ro, aria: `Choice ${i + 1}`, on: { input: update } });
          const vIn = el("input", { type: "text", value: custom, disabled: ro, placeholder: text, aria: `Value of choice ${i + 1}`, on: { input: update } });
          return el("div", { class: "ofs-idsg-choice" }, tIn, vIn, ro ? null : el("button", { type: "button", class: "ofs-idsg-icon ofs-idsg-danger", text: "×", aria: `Remove choice ${i + 1}`,
            on: { click: () => { list.splice(i, 1); this.commit("none"); draw(); } } }));
        }),
        ro ? null : el("button", { type: "button", class: "ofs-idsg-link", text: "+ Choice", on: { click: () => { list.push(`Choice ${list.length + 1}`); this.commit("none"); draw(); (box.querySelectorAll("input")[list.length * 2 - 2] as HTMLInputElement | undefined)?.select(); } } }));
    };
    draw();
    return this.field("Choices", box);
  }

  /** The questions a rule can test: other questions, and for a column the same row's other columns. */
  private candidates(self: Question | null, table?: Question): Candidate[] {
    const out: Candidate[] = [];
    const choicesOf = (q: Question, def?: Choice[]) => (Array.isArray(q.choices) ? q.choices : def ?? []).map((c) => typeof c === "object" && c ? { value: String(c.value), text: textOf(c.text) ?? String(c.value) } : { value: String(c), text: String(c) });
    if (table) for (const c of table.columns ?? []) if (c !== self && c.name) out.push({ name: `row.${c.name}`, label: `This row: ${textOf(c.title) ?? c.name}`, choices: choicesOf(c, table.choices as Choice[] | undefined) });
    for (const p of this.pages) for (const q of this.elements(p)) if (q !== self && q !== table && q?.name && q.type !== "matrixdynamic") out.push({ name: q.name, label: textOf(q.title) ?? q.name, choices: choicesOf(q) });
    return out;
  }

  /** Shown when: one condition built from lists, or any SurveyJS expression as text. */
  private ruleField(owner: Question | Page, candidates: Candidate[], ro: boolean): Node {
    const box = el("div", { class: "ofs-idsg-rule" });
    const draw = () => {
      const expr = typeof owner.visibleIf === "string" ? owner.visibleIf : "";
      const cond = parseCondition(expr);
      const asText = this.textRules.has(owner) || (expr.trim() !== "" && !cond);
      fill(box, );
      if (asText) {
        const area = el("textarea", { rows: 2, value: expr, disabled: ro, placeholder: "{question} = 'value'", on: { input: () => { setOrDelete(owner, "visibleIf", area.value.trim() || undefined); this.commit(); } } });
        box.append(area, ro ? el("span") : el("button", { type: "button", class: "ofs-idsg-link", text: "Use the lists instead", on: { click: () => { this.textRules.delete(owner); if (!parseCondition(String(owner.visibleIf ?? ""))) delete owner.visibleIf; this.commit(); draw(); } } }));
        return;
      }
      const qSel = el("select", { disabled: ro, aria: "Question the rule tests" }, el("option", { value: "", text: "Always" }), ...candidates.map((c) => el("option", { value: c.name, text: c.label })));
      qSel.value = cond?.question ?? "";
      const opSel = el("select", { disabled: ro, aria: "Comparison" }, ...OPERATORS.map((o) => el("option", { value: o.op, text: o.label })));
      opSel.value = cond?.op ?? "is";
      const target = candidates.find((c) => c.name === qSel.value);
      let valueInput: HTMLInputElement | HTMLSelectElement;
      if (target && target.choices.length) {
        // A value that isn't one of the choices (written by hand) stays selectable, so nothing changes by itself.
        const known = target.choices.some((c) => c.value === cond?.value);
        valueInput = el("select", { disabled: ro, aria: "Value" },
          ...(cond?.value && !known ? [el("option", { value: cond.value, text: cond.value })] : []),
          ...target.choices.map((c) => el("option", { value: c.value, text: c.text })));
        valueInput.value = cond?.value || target.choices[0].value;
      } else valueInput = el("input", { type: "text", value: cond?.value ?? "", disabled: ro, aria: "Value" });
      const needsValue = OPERATORS.find((o) => o.op === opSel.value)?.needsValue ?? true;
      const write = () => {
        if (!qSel.value) delete owner.visibleIf;
        else owner.visibleIf = buildCondition({ question: qSel.value, op: opSel.value as Operator, value: valueInput.value } as Condition);
        this.commit();
      };
      qSel.addEventListener("change", () => {
        // Another question: start from its first choice.
        const next = candidates.find((c) => c.name === qSel.value);
        if (!qSel.value) delete owner.visibleIf;
        else owner.visibleIf = buildCondition({ question: qSel.value, op: opSel.value as Operator, value: next?.choices[0]?.value ?? "" });
        this.commit();
        draw();
      });
      opSel.addEventListener("change", () => { write(); draw(); });
      valueInput.addEventListener(valueInput instanceof HTMLSelectElement ? "change" : "input", write);
      box.append(el("div", { class: "ofs-idsg-rule-row" }, qSel, qSel.value ? opSel : null, qSel.value && needsValue ? valueInput : null));
      if (!ro) box.append(el("button", { type: "button", class: "ofs-idsg-link", text: "Write the rule as text", on: { click: () => { this.textRules.add(owner); draw(); } } }));
    };
    draw();
    return this.field("Shown when", box);
  }

  // ---------- Field helpers ----------

  private field(label: string, control: HTMLElement, hint?: string): HTMLDivElement {
    const fid = nextId();
    control.id ||= fid;
    return el("div", { class: "ofs-idsg-field" }, el("label", { for: control.id, text: label }), control, hint ? el("div", { class: "ofs-idsg-hint", text: hint }) : null);
  }

  private textField(label: string, value: string, set: (v: string) => void, ro: boolean, rows = 1, prop?: string): HTMLDivElement {
    const input = rows > 1 ? el("textarea", { rows, value, disabled: ro }) : el("input", { type: "text", value, disabled: ro });
    if (prop) input.dataset.prop = prop;
    input.addEventListener("input", () => set(input.value));
    return this.field(label, input);
  }

  private numberField(label: string, value: unknown, set: (v: number | undefined) => void, ro: boolean): HTMLDivElement {
    const input = el("input", { type: "number", value: typeof value === "number" ? String(value) : "", disabled: ro });
    input.addEventListener("input", () => set(input.value === "" || isNaN(Number(input.value)) ? undefined : Number(input.value)));
    return this.field(label, input);
  }

  private checkField(label: string, value: boolean, set: (v: boolean) => void, ro: boolean): HTMLDivElement {
    const input = el("input", { type: "checkbox", checked: value, disabled: ro, id: nextId() });
    input.addEventListener("change", () => set(input.checked));
    return el("div", { class: "ofs-idsg-field ofs-idsg-check" }, input, el("label", { for: input.id, text: label }));
  }

  // ---------- Preview and JSON ----------

  private renderPreview(): void {
    const problems = checkTemplate(this.t);
    const host = el("div", { class: "ofs-idsg-preview" });
    const bar = el("div", { class: "ofs-idsg-previewbar" },
      el("span", { class: "ofs-idsg-note", text: "This is how technicians see the checklist. Nothing here is saved." }),
      el("button", { type: "button", class: "ofs-idsg-btn", text: "Check answers", on: { click: () => this.preview?.validate(true, true, undefined, true) } }),
      el("button", { type: "button", class: "ofs-idsg-btn", text: "Start again", on: { click: () => this.renderBody() } }));
    this.body.append(problems.length ? el("div", { class: "ofs-idsg-msg ofs-idsg-error" }, el("span", { text: "The template has problems; the preview may be incomplete:" }), el("ul", {}, ...problems.slice(0, 8).map((p) => el("li", { text: p })))) : el("span"), bar, host);
    try {
      const m = new Model(this.t);
      m.applyTheme(THEME);
      m.locale = "";
      m.showCompleteButton = false;
      m.checkErrorsMode = "onComplete";
      m.clearInvisibleValues = "onHidden";
      m.focusFirstQuestionAutomatic = false;
      m.onUploadFiles.add((_s, o) => { const opt = o as unknown as { files: File[]; callback: (d: { file: File; content: string }[]) => void }; opt.callback(opt.files.map((f) => ({ file: f, content: f.name }))); });
      this.preview = m;
      renderSurvey(m, host);
    } catch (e) {
      host.append(el("p", { class: "ofs-idsg-note", text: `The preview couldn't be shown: ${(e as Error).message}` }));
    }
  }

  private async applyJson(text: string): Promise<void> {
    if (await this.replaceWith(text, "the JSON")) { this.tab = "questions"; this.render(); }
  }

  private unmountPreview(): void {
    if (!this.preview) return;
    try { const host = this.body.querySelector(".ofs-idsg-preview"); if (host) unmountComponentAtNode(host); } catch { /* gone */ }
    this.preview.dispose();
    this.preview = null;
  }

  private renderJson(): void {
    const area = el("textarea", { class: "ofs-idsg-json", value: JSON.stringify(this.t, null, 2), disabled: this.readOnly, rows: 24, aria: "The template as JSON" });
    area.spellcheck = false;
    this.body.append(
      el("p", { class: "ofs-idsg-note", text: "The template as SurveyJS JSON, the format Field Service uses. Apply replaces the template after the checks; properties the designer doesn't edit are kept. Unsaved until you save the form." }),
      area,
      this.readOnly ? el("span") : el("div", { class: "ofs-idsg-previewbar" },
        el("button", { type: "button", class: "ofs-idsg-btn ofs-idsg-primary", text: "Apply", on: { click: () => void this.applyJson(area.value) } }),
        el("button", { type: "button", class: "ofs-idsg-btn", text: "Undo my edits", on: { click: () => { area.value = JSON.stringify(this.t, null, 2); } } })));
  }
}

// ---------- Helpers ----------

/** Sets a text property; an empty text removes it. A translated text keeps its other languages. */
function setText(obj: Record<string, unknown>, key: string, value: string): void {
  const current = obj[key];
  if (current && typeof current === "object") {
    const o = current as Record<string, unknown>;
    if (value) o.default = value; else delete o.default;
    if (Object.keys(o).length === 0) delete obj[key];
    return;
  }
  if (value) obj[key] = value; else delete obj[key];
}

function setOrDelete(obj: Record<string, unknown>, key: string, value: unknown): void {
  if (value === undefined || value === null || value === "") delete obj[key]; else obj[key] = value;
}

/** Renames a question in every rule that refers to it. */
function renameInRules(t: Template, from: string, to: string): void {
  const re = new RegExp(`\\{${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\}`, "g");
  const fix = (o: Record<string, unknown>) => { for (const r of RULES) if (typeof o[r] === "string") o[r] = (o[r] as string).replace(re, `{${to}}`); };
  for (const p of t.pages ?? []) {
    fix(p);
    for (const q of p.elements ?? []) { fix(q); for (const c of q.columns ?? []) fix(c); }
  }
}

/** Rules that SurveyJS can't read, or that refer to questions that don't exist (BL17.2). */
function ruleProblems(t: Template): string[] {
  const parser = new ConditionsParser();
  const names = allNames(t);
  const out: string[] = [];
  const check = (owner: string, o: Record<string, unknown>, columns?: Set<string>) => {
    for (const r of RULES) {
      const expr = o[r];
      if (typeof expr !== "string" || !expr.trim()) continue;
      if (!parser.parseExpression(expr)) { out.push(`${owner}: the rule "${expr}" can't be read.`); continue; }
      for (const m of expr.matchAll(/\{([^{}]+)\}/g)) {
        const ref = m[1].trim();
        const known = ref.startsWith("row.") ? !!columns?.has(ref.slice(4)) : names.has(ref.split(/[.[]/)[0]);
        if (!known) out.push(`${owner}: the rule "${expr}" refers to "${ref}", which isn't a question${ref.startsWith("row.") ? " in this table" : ""}.`);
      }
    }
  };
  (t.pages ?? []).forEach((p, i) => {
    check(`Page ${i + 1}`, p);
    for (const q of p.elements ?? []) {
      if (!q) continue;
      check(`Question "${q.name}"`, q);
      const cols = new Set((q.columns ?? []).map((c) => c.name));
      for (const c of q.columns ?? []) check(`Question "${q.name}", column "${c.name}"`, c, cols);
    }
  });
  return out;
}
