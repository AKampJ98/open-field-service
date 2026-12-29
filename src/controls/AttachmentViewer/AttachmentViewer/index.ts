// Open Field Service · attachment viewer (D53, BL22.16): every file on a record's emails, other activities and
// notes in one place, used on the case form.
// - Each file once: a thread brings the same pictures and signature logos again with every reply, and Dataverse
//   stores each copy as a file of its own. Copies are found by their content (shared/attachments.ts), so a file with
//   another name counts too. A switch shows every copy.
// - Pictures shown in the text of the emails, such as signature logos and pasted photos, come after the files.
// - Choosing a file opens a preview (pictures, PDF and text) with the emails it is on, and a download.
// It reads through the Web API with the user's own rights and changes nothing.

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { eachCopy, groupCopies, kindOf, shownInText, sizeText, toCompare, type FileGroup, type StoredFile } from "../../shared/attachments";
import { FORMATTED, button, cleanId, el, messageOf, plural, text } from "../../shared/dom";
import { FilePreview, FileStore, fileBadge } from "../../shared/filepreview";

/** Larger files are compared by size and name, not by reading them. */
const COMPARE_LIMIT = 20 * 1024 * 1024;
/** Larger pictures get an icon instead of a thumbnail. */
const THUMB_LIMIT = 15 * 1024 * 1024;
/** Coming back to the tab reads the list again after this long, so a new email's files show. */
const STALE_MS = 15000;

export class AttachmentViewer implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  private summary!: HTMLElement;
  private body!: HTMLElement;
  private once = true;
  private recordId = "";
  private files: StoredFile[] = [];
  private groups: FileGroup[] = [];
  private readonly hashes = new Map<string, string | null>();
  private readonly store = new FileStore(() => this.context);
  private readonly preview = new FilePreview(this.store, () => this.context);
  private readonly thumbs = new Map<string, string>(); // object URLs of thumbnails, by file
  private loads = 0; // a slow answer to an older load is dropped
  private loadedAt = 0;
  private destroyed = false;
  private seen: IntersectionObserver | null = null; // thumbnails are read when they come into view
  private shown: IntersectionObserver | null = null;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.root = el("div", "ofs-av");
    container.appendChild(this.root);

    const bar = el("div", "ofs-av-bar");
    this.summary = el("div", "ofs-av-summary");
    this.summary.setAttribute("role", "status");
    bar.appendChild(this.summary);
    const label = el("label", "ofs-av-once");
    label.title = "A thread often brings the same file again with every reply. Turn this off to see every copy.";
    const box = el("input");
    box.type = "checkbox";
    box.checked = this.once;
    box.addEventListener("change", () => { this.once = box.checked; this.regroup(); });
    label.appendChild(box);
    label.appendChild(el("span", undefined, "Show each file once"));
    bar.appendChild(label);
    bar.appendChild(button("ofs-av-tool", "Refresh", "refresh", () => void this.load()));
    this.root.appendChild(bar);
    this.body = el("div", "ofs-av-body");
    this.root.appendChild(this.body);

    this.seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        this.seen?.unobserve(e.target);
        const id = (e.target as HTMLElement).dataset.file;
        const file = this.files.find((f) => f.id === id);
        if (file) void this.showThumb(file, e.target as HTMLElement);
      }
    }, { rootMargin: "200px" });
    this.shown = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && this.loadedAt && Date.now() - this.loadedAt > STALE_MS) void this.load();
    });
    this.shown.observe(this.root);
    this.updateView(context);
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const id = cleanId((context.mode as unknown as { contextInfo?: { entityId?: string } }).contextInfo?.entityId);
    if (id === this.recordId && (this.loadedAt || id)) return;
    this.recordId = id;
    void this.load();
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    this.destroyed = true;
    this.loads++;
    this.preview.close(false);
    this.seen?.disconnect();
    this.shown?.disconnect();
    this.thumbs.forEach((url) => URL.revokeObjectURL(url));
    this.thumbs.clear();
    this.store.clear();
  }

  // ---------- Reading ----------

  private async load(): Promise<void> {
    const load = ++this.loads;
    if (!this.recordId) { this.say("Save the record first. Files on its emails and notes show here."); return; }
    if (!this.files.length) this.say("Loading attachments…");
    try {
      const [onActivities, onNotes] = await Promise.all([this.activityFiles(), this.noteFiles()]);
      if (load !== this.loads) return;
      this.loadedAt = Date.now();
      const before = this.files.map((f) => f.id).sort().join();
      this.files = [...onActivities, ...onNotes];
      // Nothing new: the list stays as it is, so it doesn't flicker when the user comes back to the tab.
      if (this.files.length && before === this.files.map((f) => f.id).sort().join()) return;
      this.regroup();
      await this.compare(load);
    } catch (error) {
      if (load !== this.loads) return;
      this.files = [];
      this.say(`The attachments could not be read. ${messageOf(error)}`.trim(), true);
    }
  }

  /** Files on emails, appointments and other activities regarding the record. */
  private async activityFiles(): Promise<StoredFile[]> {
    const fetch = `<fetch><entity name="activitymimeattachment"><attribute name="activitymimeattachmentid" /><attribute name="filename" /><attribute name="filesize" /><attribute name="mimetype" /><attribute name="attachmentcontentid" /><attribute name="attachmentid" />` +
      `<link-entity name="activitypointer" from="activityid" to="objectid" alias="a"><attribute name="activityid" /><attribute name="activitytypecode" /><attribute name="subject" /><attribute name="createdon" /><attribute name="createdby" /><filter><condition attribute="regardingobjectid" operator="eq" value="${this.recordId}" /></filter></link-entity>` +
      `<link-entity name="email" from="activityid" to="objectid" link-type="outer" alias="m"><attribute name="senton" /><attribute name="sender" /></link-entity>` +
      // The sender as a record (a contact, a queue, a user), for its name.
      `<link-entity name="activityparty" from="activityid" to="objectid" link-type="outer" alias="p"><attribute name="partyid" /><filter><condition attribute="participationtypemask" operator="eq" value="1" /></filter></link-entity></entity></fetch>`;
    const rows = (await this.context.webAPI.retrieveMultipleRecords("activitymimeattachment", `?fetchXml=${encodeURIComponent(fetch)}`)).entities;
    const texts = await this.emailTexts(rows.filter((r) => text(r, "attachmentcontentid") && kindOf(text(r, "filename"), text(r, "mimetype")) === "image").map((r) => cleanId(r["a.activityid"])));
    return rows.map((r) => {
      const activity = cleanId(r["a.activityid"]);
      const id = cleanId(r.activitymimeattachmentid);
      return {
        id, table: "activitymimeattachment", name: text(r, "filename") || "(no name)", mime: text(r, "mimetype"), size: Number(r.filesize ?? 0),
        fileId: cleanId(r._attachmentid_value), when: text(r, "m.senton") || text(r, "a.createdon"),
        from: text(r, `p.partyid${FORMATTED}`) || text(r, "m.sender") || text(r, `a.createdby${FORMATTED}`),
        source: { table: text(r, "a.activitytypecode") || "email", id: activity, title: text(r, "a.subject") || "(no subject)" },
        inText: shownInText(texts.get(activity) ?? "", text(r, "attachmentcontentid"), id),
      };
    });
  }

  /** The text of the emails with pictures that may be shown in it. */
  private async emailTexts(ids: string[]): Promise<Map<string, string>> {
    const all = [...new Set(ids)];
    const texts = new Map<string, string>();
    for (let i = 0; i < all.length; i += 20) {
      const filter = all.slice(i, i + 20).map((id) => `activityid eq ${id}`).join(" or ");
      const rows = (await this.context.webAPI.retrieveMultipleRecords("email", `?$select=description&$filter=${filter}`)).entities;
      for (const r of rows) texts.set(cleanId(r.activityid), text(r, "description"));
    }
    return texts;
  }

  private async noteFiles(): Promise<StoredFile[]> {
    const rows = (await this.context.webAPI.retrieveMultipleRecords("annotation",
      `?$select=annotationid,filename,filesize,mimetype,subject,createdon,_createdby_value&$filter=_objectid_value eq ${this.recordId} and isdocument eq true`)).entities;
    return rows.map((r) => ({
      id: cleanId(r.annotationid), table: "annotation", name: text(r, "filename") || "(no name)", mime: text(r, "mimetype"), size: Number(r.filesize ?? 0),
      fileId: "", when: text(r, "createdon"), from: text(r, `_createdby_value${FORMATTED}`), source: { table: "annotation", id: cleanId(r.annotationid), title: text(r, "subject") || "Note" }, inText: false,
    }));
  }

  /** Reads the files that share their size with another and draws the list again if some turn out to differ. */
  private async compare(load: number): Promise<void> {
    const open = toCompare(this.files).filter((f) => !this.hashes.has(f.id));
    if (!open.length) return;
    await Promise.all(open.map(async (f) => {
      let hash: string | null = null;
      if (f.size <= COMPARE_LIMIT) {
        try {
          const digest = await crypto.subtle.digest("SHA-256", await (await this.store.read(f)).arrayBuffer());
          hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
        } catch { hash = null; }
      }
      this.hashes.set(f.id, hash);
    }));
    if (load === this.loads && !this.destroyed) this.regroup();
  }

  // ---------- Drawing ----------

  private say(message: string, problem = false): void {
    this.summary.textContent = "";
    this.body.textContent = "";
    const box = el("div", `ofs-av-empty${problem ? " ofs-av-problem" : ""}`, message);
    if (problem) box.setAttribute("role", "alert");
    this.body.appendChild(box);
  }

  private regroup(): void {
    // As they are drawn, files before pictures in the text, so Next in the preview follows the list.
    const next = (this.once ? groupCopies(this.files, this.hashes) : eachCopy(this.files)).sort((a, b) => Number(a.inText) - Number(b.inText));
    const shape = (groups: FileGroup[]) => groups.map((g) => g.copies.map((c) => c.id).join("+")).join("|");
    if (this.files.length && this.body.querySelector(".ofs-av-grid") && shape(next) === shape(this.groups)) return;
    this.groups = next;
    this.draw();
  }

  private draw(): void {
    if (!this.files.length) { this.say("No attachments yet. Files on emails and notes show here."); return; }
    const hidden = this.files.length - this.groups.length;
    this.summary.textContent = plural(this.groups.length, "file", "files") + (hidden ? ` · ${plural(hidden, "copy", "copies")} hidden` : "");
    this.body.textContent = "";
    const files = this.groups.filter((g) => !g.inText);
    const pictures = this.groups.filter((g) => g.inText);
    if (files.length) this.drawGrid(pictures.length ? "Files" : null, files);
    if (pictures.length) this.drawGrid("Pictures in the text of the emails", pictures);
  }

  private drawGrid(title: string | null, groups: FileGroup[]): void {
    if (title) {
      const heading = el("div", "ofs-av-heading", title);
      heading.setAttribute("role", "heading");
      heading.setAttribute("aria-level", "3");
      this.body.appendChild(heading);
    }
    const grid = el("div", "ofs-av-grid");
    for (const g of groups) grid.appendChild(this.card(g));
    this.body.appendChild(grid);
  }

  private card(group: FileGroup): HTMLElement {
    const file = group.copies[0];
    const card = el("button", "ofs-av-card");
    card.type = "button";
    card.title = file.name;
    const thumb = el("div", "ofs-av-thumb");
    thumb.dataset.file = file.id;
    const known = this.thumbs.get(file.id);
    if (known) this.picture(thumb, known);
    else {
      thumb.appendChild(fileBadge(file));
      if (kindOf(file.name, file.mime) === "image" && file.size <= THUMB_LIMIT) this.seen?.observe(thumb);
    }
    if (group.copies.length > 1) {
      const times = el("span", "ofs-av-times", `×${group.copies.length}`);
      times.title = `The same file ${group.copies.length} times`;
      thumb.appendChild(times);
    }
    card.appendChild(thumb);
    card.appendChild(el("div", "ofs-av-name", file.name));
    card.appendChild(el("div", "ofs-av-meta", [sizeText(file.size), file.from].filter(Boolean).join(" · ")));
    card.appendChild(el("div", "ofs-av-meta", this.date(file.when)));
    card.addEventListener("click", () => this.preview.open(this.groups, this.groups.indexOf(group), card));
    return card;
  }

  private picture(thumb: HTMLElement, url: string): void {
    const img = el("img", "ofs-av-img");
    img.alt = "";
    img.src = url;
    thumb.querySelector(".ofs-fp-badge")?.remove();
    thumb.insertBefore(img, thumb.firstChild);
  }

  /** A small copy of the picture, so a case with many photos stays light. */
  private async showThumb(file: StoredFile, thumb: HTMLElement): Promise<void> {
    try {
      let url = this.thumbs.get(file.id);
      if (!url) {
        const blob = await this.store.read(file);
        url = URL.createObjectURL(await this.small(blob));
        if (this.destroyed) { URL.revokeObjectURL(url); return; }
        this.thumbs.set(file.id, url);
      }
      this.picture(thumb, url);
    } catch { /* The type label stays. */ }
  }

  private async small(blob: Blob): Promise<Blob> {
    if (blob.type === "image/svg+xml" || blob.size < 60000) return blob;
    const full = await createImageBitmap(blob);
    const scale = Math.min(1, 400 / Math.max(full.width, full.height));
    const canvas = el("canvas");
    canvas.width = Math.max(1, Math.round(full.width * scale));
    canvas.height = Math.max(1, Math.round(full.height * scale));
    canvas.getContext("2d")?.drawImage(full, 0, 0, canvas.width, canvas.height);
    full.close();
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? blob), blob.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.85));
  }

  private date(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : this.context.formatting.formatDateShort(d, true);
  }
}
