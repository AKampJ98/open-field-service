// Open Field Service · the inspection checklist (D42, BL17.6–BL17.9).
// Shown on the work order service task form, bound to Inspection Response. It reads the task, its
// template version's SurveyJS JSON and its answers through the PCF web API (which also works
// offline), shows the questions with the SurveyJS Form Library, saves the answers to the
// Inspection Response as the technician goes, stores photos and files as Inspection Attachments
// with the file as a note, completes the inspection after checking required answers, and makes the
// PDF that is saved on the work order. The task's own columns are written through the web API too,
// so the form doesn't become unsaved.

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { Model, type SurveyModel } from "survey-core";
import "survey-core/i18n/danish";
import "survey-core/i18n/german";
import "survey-core/i18n/swedish";
import "survey-core/i18n/norwegian";
import "survey-core/i18n/finnish";
import "survey-core/i18n/dutch";
import "survey-core/i18n/french";
import "survey-core/i18n/spanish";
import "survey-core/i18n/italian";
import "survey-core/i18n/polish";
import "survey-core/i18n/portuguese";
import DefaultLightPanelless from "survey-core/themes/default-light-panelless";
import { renderSurvey, unmountComponentAtNode } from "survey-js-ui";
import { flatten, readTemplate, answerText, textOf, type FlatQuestion, type Template } from "../../shared/inspection";
import { makePdf, type PdfImage, type PdfItem, type PdfSection } from "./pdf";

type WebApi = ComponentFramework.WebApi;
type Row = Record<string, unknown>;

const P = 583120000;
const STATUS = { InProgress: P, Submitted: P + 1 };
const SAVE_DELAY_MS = 1500;
const MAX_PHOTO_SIDE = 1600;
const FV = "@OData.Community.Display.V1.FormattedValue";

/** Dataverse language (LCID) → SurveyJS locale, for the checklist's own words (BL17.6). */
const LOCALES: Record<number, string> = { 1030: "da", 1031: "de", 1053: "sv", 1044: "no", 2068: "no", 1035: "fi", 1043: "nl", 2067: "nl", 1036: "fr", 3082: "es", 1034: "es", 1040: "it", 1045: "pl", 2070: "pt", 1046: "pt" };

const THEME = {
  ...DefaultLightPanelless,
  cssVariables: {
    ...DefaultLightPanelless.cssVariables,
    "--sjs2-color-project-brand-600": "#0f6cbd",
    "--sjs2-typography-font-family-text": "'Segoe UI', 'Segoe UI Web (West European)', -apple-system, BlinkMacSystemFont, Roboto, 'Helvetica Neue', sans-serif",
    "--sjs2-color-utility-surface-survey": "transparent",
  },
};

interface Task {
  id: string;
  name: string;
  active: boolean;
  templateId: string | null;
  templateName: string;
  versionId: string | null;
  responseId: string | null;
  workOrderId: string | null;
  workOrderName: string;
  assetName: string;
  bookingId: string | null;
  result: string;
}

const id = (v: unknown) => (typeof v === "string" && v ? v.replace(/[{}]/g, "").toLowerCase() : null);
const cut = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max - 1) + "…");
const messageOf = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e));

export class Inspection implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private notify!: () => void;
  /** % Complete to give back to the form once (BL17.7), or null. */
  private percentOut: number | null = null;
  private root!: HTMLDivElement;
  private titleEl!: HTMLDivElement;
  private statusEl!: HTMLDivElement;
  private messageEl!: HTMLDivElement;
  private host!: HTMLDivElement;
  private actions!: HTMLDivElement;

  private loadedFor: string | null = null;
  private task: Task | null = null;
  private template: Template | null = null;
  private questions = new Map<string, FlatQuestion>();
  private versionLabel = "";
  private model: SurveyModel | null = null;
  private responseId: string | null = null;
  private status = STATUS.InProgress;
  private savedJson = "{}";
  private submittedOn: Date | null = null;
  private editing = false;
  private disabled = false;
  private saveTimer: number | undefined;
  private saving: Promise<void> | null = null;
  private saveAgain = false;
  private creating: Promise<string> | null = null;
  private fileCache = new Map<string, { type: string; base64: string; name: string }>();

  public init(context: ComponentFramework.Context<IInputs>, notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.notify = notify;
    this.root = document.createElement("div");
    this.root.className = "ofs-insp";
    this.root.innerHTML = `<div class="ofs-insp-head"><div class="ofs-insp-title"></div><div class="ofs-insp-status"></div></div>
      <div class="ofs-insp-msg" role="status" hidden></div><div class="ofs-insp-survey"></div><div class="ofs-insp-actions"></div>`;
    this.titleEl = this.root.querySelector(".ofs-insp-title") as HTMLDivElement;
    this.statusEl = this.root.querySelector(".ofs-insp-status") as HTMLDivElement;
    this.messageEl = this.root.querySelector(".ofs-insp-msg") as HTMLDivElement;
    this.host = this.root.querySelector(".ofs-insp-survey") as HTMLDivElement;
    this.actions = this.root.querySelector(".ofs-insp-actions") as HTMLDivElement;
    container.appendChild(this.root);
    this.updateView(context);
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const taskId = id((context.mode as unknown as { contextInfo?: { entityId?: string } }).contextInfo?.entityId);
    const bound = id(context.parameters.response.raw?.[0]?.id);
    if (taskId !== this.loadedFor) {
      // First load, or a new task that has just been saved.
      this.loadedFor = taskId;
      void this.load(taskId);
    } else if (bound && bound !== this.responseId && !this.creating && this.model) {
      // The form shows answers that another device started.
      void this.load(taskId);
    }
    const disabled = context.mode.isControlDisabled || (this.task !== null && !this.task.active);
    if (disabled !== this.disabled) { this.disabled = disabled; this.applyMode(); }
  }

  public getOutputs(): IOutputs {
    if (this.percentOut === null) return {};
    const out = { percentComplete: this.percentOut };
    this.percentOut = null;
    return out;
  }

  public destroy(): void {
    if (this.saveTimer !== undefined) { window.clearTimeout(this.saveTimer); void this.save(); }
    try { unmountComponentAtNode(this.host); } catch { /* already gone */ }
  }

  // ---------- Loading ----------

  private get api(): WebApi { return this.context.webAPI; }

  private async load(taskId: string | null): Promise<void> {
    this.unmount();
    this.message(null);
    this.actions.replaceChildren();
    if (!taskId) { this.show("Save the task to start its inspection."); return; }
    this.show("Loading the inspection…");
    try {
      const t = await this.api.retrieveRecord("ofs_workorderservicetask", taskId,
        "?$select=ofs_name,statecode,ofs_inspectiontaskresult,_ofs_inspection_value,_ofs_inspectiondefinitionid_value,_ofs_inspectionresponseid_value,_ofs_workorder_value,_ofs_customerasset_value,_ofs_booking_value");
      this.task = {
        id: taskId, name: String(t.ofs_name ?? ""), active: t.statecode === 0,
        templateId: id(t._ofs_inspection_value), templateName: String(t[`_ofs_inspection_value${FV}`] ?? ""),
        versionId: id(t._ofs_inspectiondefinitionid_value), responseId: id(t._ofs_inspectionresponseid_value),
        workOrderId: id(t._ofs_workorder_value), workOrderName: String(t[`_ofs_workorder_value${FV}`] ?? ""),
        assetName: String(t[`_ofs_customerasset_value${FV}`] ?? ""), bookingId: id(t._ofs_booking_value),
        result: String(t[`ofs_inspectiontaskresult${FV}`] ?? ""),
      };
      this.disabled = this.context.mode.isControlDisabled || !this.task.active;
      if (!this.task.templateId) { this.show("This task has no inspection."); return; }

      // A task created offline gets its version when the phone syncs; until then, the template's default (BL17.5).
      let versionId = this.task.versionId;
      if (!versionId) {
        const r = await this.api.retrieveMultipleRecords("ofs_inspectiondefinition",
          `?$select=ofs_inspectiondefinitionid,ofs_isdefault&$filter=_ofs_parentinspectionid_value eq ${this.task.templateId} and statecode eq 0&$orderby=createdon desc`);
        const chosen = r.entities.find((e) => e.ofs_isdefault === true) ?? r.entities[0];
        versionId = id(chosen?.ofs_inspectiondefinitionid);
        if (!versionId) { this.show(`The inspection template ${this.task.templateName} has no published version yet.`); return; }
      }
      const v = await this.api.retrieveRecord("ofs_inspectiondefinition", versionId, "?$select=ofs_jsoncontent,ofs_version,_ofs_parentinspectionid_value");
      this.template = readTemplate(String(v.ofs_jsoncontent ?? ""));
      if (!this.template) { this.show("The inspection's questions can't be read."); return; }
      this.task.versionId = versionId;
      this.task.templateName = String(v[`_ofs_parentinspectionid_value${FV}`] ?? this.task.templateName);
      this.versionLabel = String(v.ofs_version ?? "");
      this.questions = new Map(flatten(this.template).map((q) => [q.name, q]));

      this.responseId = this.task.responseId;
      this.status = STATUS.InProgress;
      this.savedJson = "{}";
      this.submittedOn = null;
      if (this.responseId) {
        const r = await this.api.retrieveRecord("ofs_inspectionresponse", this.responseId, "?$select=ofs_responsejsoncontent,ofs_status,modifiedon");
        this.savedJson = String(r.ofs_responsejsoncontent ?? "") || "{}";
        this.status = Number(r.ofs_status ?? STATUS.InProgress);
        if (this.status === STATUS.Submitted && r.modifiedon) this.submittedOn = new Date(String(r.modifiedon));
      }
      this.editing = false;
      this.render();
    } catch (e) {
      this.show("The inspection couldn't be loaded.");
      this.message(messageOf(e), "error");
    }
  }

  private render(): void {
    if (!this.template || !this.task) return;
    this.titleEl.textContent = this.versionLabel ? `${this.task.templateName} · version ${this.versionLabel}` : this.task.templateName;
    const model = new Model(this.template);
    model.applyTheme(THEME);
    model.locale = LOCALES[this.context.userSettings.languageId] ?? "";
    model.showTitle = false;
    model.showCompleteButton = false;
    model.focusFirstQuestionAutomatic = false;
    model.checkErrorsMode = "onComplete"; // Next never blocks; Complete checks every page (BL17.7)
    model.clearInvisibleValues = "onHidden"; // answers a rule hides are cleared at once
    model.readOnlyMode = "view";
    const numbers = this.template.myShowQuestionNumbers;
    if (this.template.showQuestionNumbers === undefined && typeof numbers === "boolean") model.showQuestionNumbers = numbers ? "on" : "off";
    for (const q of model.getAllQuestions()) {
      if (q.getType() === "file") { (q as unknown as Row).storeDataAsText = false; (q as unknown as Row).waitForUpload = true; }
    }
    try { model.data = JSON.parse(this.savedJson); } catch { model.data = {}; }

    model.onValueChanged.add(() => {
      // An answer changed: the "missing answers" message is out of date (the questions keep their own marks).
      if (this.messageEl.classList.contains("ofs-insp-error")) this.message(null);
      if (!this.editing && this.status !== STATUS.Submitted) this.scheduleSave();
    });
    model.onUploadFiles.add((_s, options) => { void this.upload(options as unknown as UploadOptions); });
    model.onDownloadFile.add((_s, options) => { void this.download(options as unknown as DownloadOptions); });
    model.onClearFiles.add((_s, options) => { (options as unknown as { callback: (s: string) => void }).callback("success"); });

    this.unmount();
    this.host.replaceChildren();
    this.model = model;
    renderSurvey(model, this.host);
    this.applyMode();
  }

  // ---------- Modes and buttons ----------

  private applyMode(): void {
    const m = this.model;
    if (!m) return;
    const submitted = this.status === STATUS.Submitted;
    m.readOnly = this.disabled || (submitted && !this.editing);
    this.setStatus(this.statusText());
    const buttons: HTMLButtonElement[] = [];
    if (!this.disabled && !submitted) buttons.push(this.button("Complete inspection", () => void this.complete(), true));
    if (!this.disabled && submitted && !this.editing) buttons.push(this.button("Edit answers", () => this.startEditing()));
    if (this.editing) buttons.push(this.button("Save corrections", () => void this.saveCorrections(), true), this.button("Cancel", () => this.cancelEditing()));
    const pdf = this.button("Download PDF", () => void this.downloadPdf());
    pdf.classList.add("ofs-insp-end");
    buttons.push(pdf);
    this.actions.replaceChildren(...buttons);
  }

  private statusText(): string {
    if (this.status === STATUS.Submitted) return this.editing ? "Completed · editing answers" : `Completed${this.submittedOn ? " " + this.submittedOn.toLocaleString() : ""}`;
    if (!this.responseId) return "Not started";
    return "In progress";
  }

  private button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.className = primary ? "ofs-insp-btn ofs-insp-primary" : "ofs-insp-btn";
    b.addEventListener("click", onClick);
    return b;
  }

  private show(text: string): void {
    this.unmount();
    this.model = null;
    this.titleEl.textContent = "Inspection";
    this.setStatus("");
    const p = document.createElement("p");
    p.className = "ofs-insp-empty";
    p.textContent = text;
    this.host.replaceChildren(p);
    this.actions.replaceChildren();
  }

  private setStatus(text: string): void { this.statusEl.textContent = text; }

  private message(text: string | null, kind: "info" | "error" | "success" | "warning" = "info"): void {
    this.messageEl.hidden = !text;
    this.messageEl.className = `ofs-insp-msg ofs-insp-${kind}`;
    this.messageEl.textContent = text ?? "";
  }

  private unmount(): void {
    try { unmountComponentAtNode(this.host); } catch { /* nothing rendered */ }
    this.model?.dispose();
    this.model = null;
  }

  // ---------- Saving (BL17.6) ----------

  private scheduleSave(): void {
    if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer);
    this.setStatus("Saving…");
    this.saveTimer = window.setTimeout(() => { this.saveTimer = undefined; void this.save(); }, SAVE_DELAY_MS);
  }

  private save(): Promise<void> {
    if (this.saving) { this.saveAgain = true; return this.saving; }
    this.saving = (async () => {
      try {
        const m = this.model;
        if (!m) return;
        const json = JSON.stringify(m.data);
        if (!this.responseId) { if (json !== "{}") await this.ensureResponse(json); }
        else if (json !== this.savedJson) await this.api.updateRecord("ofs_inspectionresponse", this.responseId, { ofs_responsejsoncontent: json });
        this.savedJson = json;
        if (this.responseId) this.setStatus(`In progress · saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
      } catch (e) {
        this.setStatus("Not saved");
        this.message(`The answers couldn't be saved: ${messageOf(e)}`, "error");
      } finally {
        this.saving = null;
        if (this.saveAgain) { this.saveAgain = false; await this.save(); }
      }
    })();
    return this.saving;
  }

  /** The task's Inspection Response, created with the first answer and linked to the task. */
  private ensureResponse(json?: string): Promise<string> {
    if (this.responseId) return Promise.resolve(this.responseId);
    if (this.creating) return this.creating;
    const task = this.task!;
    this.creating = (async () => {
      const name = cut([task.workOrderName, task.name].filter(Boolean).join(" · ") || task.templateName, 100);
      const created = await this.api.createRecord("ofs_inspectionresponse", {
        ofs_name: name, ofs_status: STATUS.InProgress, ofs_responsejsoncontent: json ?? JSON.stringify(this.model?.data ?? {}),
        "ofs_inspectiondefinition@odata.bind": `/ofs_inspectiondefinitions(${task.versionId})`,
      });
      const rid = id(created.id)!;
      const link: Row = { "ofs_InspectionResponseId@odata.bind": `/ofs_inspectionresponses(${rid})` };
      if (!task.responseId && task.versionId) link["ofs_inspectiondefinitionid@odata.bind"] = `/ofs_inspectiondefinitions(${task.versionId})`;
      await this.api.updateRecord("ofs_workorderservicetask", task.id, link);
      this.responseId = rid;
      task.responseId = rid;
      return rid;
    })();
    this.creating.finally(() => { this.creating = null; }).catch(() => undefined);
    return this.creating;
  }

  // ---------- Completing and corrections (BL17.7–BL17.8) ----------

  private validate(): boolean {
    const ok = this.model!.validate(true, true, undefined, true);
    if (!ok) this.message("Some answers are missing or not valid. They are marked in the checklist.", "error");
    return ok;
  }

  private async complete(): Promise<void> {
    if (!this.model || !this.validate()) return;
    this.message("Completing…");
    try {
      if (this.saveTimer !== undefined) { window.clearTimeout(this.saveTimer); this.saveTimer = undefined; }
      if (this.saving) await this.saving;
      const json = JSON.stringify(this.model.data);
      const rid = await this.ensureResponse(json);
      await this.api.updateRecord("ofs_inspectionresponse", rid, { ofs_status: STATUS.Submitted, ofs_responsejsoncontent: json });
      this.savedJson = json;
      this.status = STATUS.Submitted;
      this.submittedOn = new Date();
      this.applyMode();
      // BL17.7: the server sets % Complete to 100 too; the form shows it at once, and saves it with the Result.
      if (this.context.parameters.percentComplete?.raw !== 100) { this.percentOut = 100; this.notify(); }
      this.message("Completed, and % Complete is 100. Set the Result on the task and save it.", "success");
      await this.savePdf();
    } catch (e) {
      this.message(`The inspection couldn't be completed: ${messageOf(e)}`, "error");
    }
  }

  private startEditing(): void {
    this.editing = true;
    this.message(null);
    this.applyMode();
  }

  private cancelEditing(): void {
    this.editing = false;
    try { this.model!.data = JSON.parse(this.savedJson); } catch { this.model!.data = {}; }
    this.message(null);
    this.applyMode();
  }

  private async saveCorrections(): Promise<void> {
    if (!this.model || !this.validate()) return;
    try {
      const json = JSON.stringify(this.model.data);
      await this.api.updateRecord("ofs_inspectionresponse", this.responseId!, { ofs_responsejsoncontent: json, ofs_status: STATUS.Submitted });
      this.savedJson = json;
      this.editing = false;
      this.applyMode();
      this.message("Corrections saved.", "success");
      await this.savePdf();
    } catch (e) {
      this.message(`The corrections couldn't be saved: ${messageOf(e)}`, "error");
    }
  }

  // ---------- Files (BL17.6) ----------

  private async upload(options: UploadOptions): Promise<void> {
    try {
      const rid = await this.ensureResponse();
      const out: { file: File; content: string }[] = [];
      for (const original of options.files) {
        const file = await shrinkPhoto(original);
        const base64 = await toBase64(file);
        const attachment = await this.api.createRecord("ofs_inspectionattachment", {
          ofs_name: cut(file.name, 100), ofs_inspectionquestionname: cut(options.question?.name ?? "", 100),
          "ofs_InspectionResponseId@odata.bind": `/ofs_inspectionresponses(${rid})`,
        });
        const aid = id(attachment.id)!;
        await this.api.createRecord("annotation", {
          subject: cut(file.name, 500), filename: file.name, mimetype: file.type || "application/octet-stream", documentbody: base64,
          "objectid_ofs_inspectionattachment@odata.bind": `/ofs_inspectionattachments(${aid})`,
        });
        this.fileCache.set(aid, { type: file.type, base64, name: file.name });
        out.push({ file, content: aid });
      }
      options.callback(out);
    } catch (e) {
      options.callback([], [`The file couldn't be stored: ${messageOf(e)}`]);
    }
  }

  private async download(options: DownloadOptions): Promise<void> {
    try {
      const f = await this.fileOf(String(options.content));
      if (!f) { options.callback("error"); return; }
      options.callback("success", `data:${f.type};base64,${f.base64}`);
    } catch { options.callback("error"); }
  }

  private async fileOf(attachmentId: string): Promise<{ type: string; base64: string; name: string } | null> {
    const key = id(attachmentId);
    if (!key) return null;
    const cached = this.fileCache.get(key);
    if (cached) return cached;
    const r = await this.api.retrieveMultipleRecords("annotation", `?$select=documentbody,mimetype,filename&$filter=_objectid_value eq ${key}`);
    const note = r.entities[0];
    if (!note?.documentbody) return null;
    const f = { type: String(note.mimetype ?? "application/octet-stream"), base64: String(note.documentbody), name: String(note.filename ?? "") };
    this.fileCache.set(key, f);
    return f;
  }

  // ---------- The PDF (BL17.9) ----------

  private async savePdf(): Promise<void> {
    const task = this.task;
    if (!task?.workOrderId) return;
    try {
      const { bytes, fileName } = await this.buildPdf();
      await this.api.createRecord("annotation", {
        subject: cut(`Inspection: ${task.templateName}${task.name && task.name !== task.templateName ? ` (${task.name})` : ""}`, 500),
        notetext: `Inspection ${task.templateName}, version ${this.versionLabel}, completed ${new Date().toLocaleString()}.`,
        filename: fileName, mimetype: "application/pdf", documentbody: await toBase64(new Blob([bytes as BlobPart], { type: "application/pdf" })),
        "objectid_ofs_workorder@odata.bind": `/ofs_workorders(${task.workOrderId})`,
      });
      this.message(this.messageEl.textContent + " The PDF is saved on the work order's timeline.", "success");
    } catch (e) {
      this.message(`The answers are saved, but the PDF couldn't be saved on the work order: ${messageOf(e)}`, "warning");
    }
  }

  private async downloadPdf(): Promise<void> {
    try {
      const { bytes, fileName } = await this.buildPdf();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      this.message(`The PDF couldn't be made: ${messageOf(e)}`, "error");
    }
  }

  private async buildPdf(): Promise<{ bytes: Uint8Array; fileName: string }> {
    const task = this.task!, model = this.model!;
    const data = model.data as Row;
    let account = "", address = "", technician = "", result = task.result;
    if (task.workOrderId) {
      try {
        const wo = await this.api.retrieveRecord("ofs_workorder", task.workOrderId, "?$select=ofs_name,_ofs_serviceaccount_value,ofs_address1,ofs_postalcode,ofs_city,ofs_country");
        account = String(wo[`_ofs_serviceaccount_value${FV}`] ?? "");
        address = [wo.ofs_address1, [wo.ofs_postalcode, wo.ofs_city].filter(Boolean).join(" "), wo.ofs_country].filter(Boolean).join(", ");
        task.workOrderName = String(wo.ofs_name ?? task.workOrderName);
      } catch { /* offline without the work order: leave it out */ }
    }
    try {
      const t = await this.api.retrieveRecord("ofs_workorderservicetask", task.id, "?$select=ofs_inspectiontaskresult");
      result = String(t[`ofs_inspectiontaskresult${FV}`] ?? "");
    } catch { /* keep what was loaded */ }
    if (task.bookingId) {
      try { technician = String((await this.api.retrieveRecord("ofs_bookableresourcebooking", task.bookingId, "?$select=_ofs_resource_value"))[`_ofs_resource_value${FV}`] ?? ""); }
      catch { /* not available */ }
    }
    technician ||= this.context.userSettings.userName;
    const when = this.submittedOn ?? new Date();

    const sections: PdfSection[] = [];
    let pageNo = 0;
    for (const page of model.visiblePages) {
      pageNo++;
      const items: PdfItem[] = [];
      for (const q of page.questions) {
        if (!q.isVisible) continue;
        const title = q.title || q.name;
        if (q.getType() === "matrixdynamic") {
          const rows = Array.isArray(data[q.name]) ? (data[q.name] as Row[]) : [];
          items.push({ title, answer: rows.length ? `${rows.length} ${rows.length === 1 ? "row" : "rows"}` : null });
          rows.forEach((row, r) => {
            items.push({ title: `${title} ${r + 1}`, answer: "", isRowHeading: true, indent: 1 });
            for (const [key, value] of Object.entries(row ?? {})) {
              if (key.endsWith("-Comment")) continue;
              const fq = this.questions.get(`${q.name}.${key}`);
              const text = answerText(fq ?? { kind: "text" }, value, row[`${key}-Comment`]);
              if (text === null) continue;
              items.push({ title: fq ? fq.title.split(" › ").slice(1).join(" › ") || key : key, answer: text, indent: 1 });
            }
          });
          continue;
        }
        const fq = this.questions.get(q.name);
        const value = data[q.name];
        const item: PdfItem = { title, answer: answerText(fq ?? { kind: "text" }, value, data[`${q.name}-Comment`]) };
        if (q.getType() === "file" && Array.isArray(value)) item.images = await this.images(value as Row[]);
        items.push(item);
      }
      sections.push({ title: page.title || `Page ${pageNo}`, items });
    }

    const templateTitle = this.template ? textOf(this.template.title) : undefined;
    const bytes = await makePdf({
      title: task.templateName || templateTitle || "Inspection",
      subtitle: this.versionLabel ? `Version ${this.versionLabel}` : undefined,
      fields: [["Work order", task.workOrderName], ["Customer", account], ["Address", address], ["Customer asset", task.assetName], ["Service task", task.name],
        ["Technician", technician], ["Date", when.toLocaleString()], ["Result", result]],
      footer: [task.workOrderName, task.templateName].filter(Boolean).join(" · "),
      notAnswered: "Not answered",
      pageOf: (n, total) => `Page ${n} of ${total}`,
    }, sections);
    const fileName = `${[task.workOrderName, task.name || task.templateName].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]+/g, "-")}.pdf`;
    return { bytes, fileName };
  }

  /** The photos of a file answer, for the PDF; other files are listed by name only. */
  private async images(files: Row[]): Promise<PdfImage[]> {
    const out: PdfImage[] = [];
    for (const f of files) {
      if (!/^image\/(jpe?g|png)$/i.test(String(f.type ?? ""))) continue;
      const stored = await this.fileOf(String(f.content ?? "")).catch(() => null);
      if (stored && /^image\/(jpe?g|png)$/i.test(stored.type)) out.push({ name: String(f.name ?? ""), bytes: fromBase64(stored.base64), type: /png/i.test(stored.type) ? "png" : "jpg" });
    }
    return out;
  }
}

interface UploadOptions { files: File[]; question?: { name: string }; callback: (data: { file: File; content: string }[], errors?: string[]) => void }
interface DownloadOptions { content: unknown; callback: (status: string, data?: string) => void }

/** A photo larger than 1,600 pixels is scaled down to that, as JPEG, before it is stored (BL17.6). */
async function shrinkPhoto(file: File): Promise<File> {
  if (!/^image\/(jpe?g|png|webp|heic|heif)$/i.test(file.type) || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1024 * 1024 && /jpe?g|png/i.test(file.type)) { bitmap.close(); return file; }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function fromBase64(base64: string): Uint8Array {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
