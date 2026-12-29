// Open Field Service · the case's Emails tab (D53, BL22.17): its emails as a mailbox shows them, instead of the timeline.
// The list is on the left, the newest first, and the chosen email on the right (shared/emailview.ts), with its files
// and Reply, Reply All and Forward. New Email starts one to the case's contact. Emails open and are sent in the standard
// email editor. It reads and writes with the user's own rights.

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { button, cleanId, el, icon, listDate, messageOf, plural, text, FORMATTED } from "../../shared/dom";
import { isOpen, partyName, senderOf, snippet, statusText } from "../../shared/emails";
import { EmailData, type CaseEmail } from "../../shared/emaildata";
import { EmailView, hasFiles, mayWrite, openEditor, paperclip } from "../../shared/emailview";
import { FilePreview, FileStore } from "../../shared/filepreview";

/** Coming back to the tab reads the list again after this long, so a new email shows. */
const STALE_MS = 15000;
/** Narrower than this, the list and the email take turns. */
const NARROW = 680;

export class CaseEmails implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  private count!: HTMLElement;
  private newEmail!: HTMLButtonElement;
  private list!: HTMLElement;
  private readonly store = new FileStore(() => this.context);
  private readonly preview = new FilePreview(this.store, () => this.context);
  private readonly data = new EmailData(() => this.context);
  private readonly view = new EmailView({ host: () => this.context, data: this.data, store: this.store, preview: this.preview, changed: () => void this.load() });
  private readonly items = new Map<string, { button: HTMLButtonElement; first: HTMLElement }>();
  private caseId = "";
  private emails: CaseEmail[] = [];
  private chosen = "";
  private loads = 0; // a slow answer to an older load is dropped
  private loadedAt = 0;
  private destroyed = false;
  private shown: IntersectionObserver | null = null;
  private size: ResizeObserver | null = null;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.root = el("div", "ofs-em ofs-ce");
    container.appendChild(this.root);

    const bar = el("div", "ofs-ce-bar");
    this.count = el("div", "ofs-ce-count");
    this.count.setAttribute("role", "status");
    bar.appendChild(this.count);
    this.newEmail = button("ofs-em-button", "Write an email from this case", "add", () => void this.write(), "New Email");
    this.newEmail.hidden = !mayWrite(context);
    bar.appendChild(this.newEmail);
    bar.appendChild(button("ofs-em-button ofs-em-quiet", "Refresh", "refresh", () => void this.load()));
    this.root.appendChild(bar);

    const split = el("div", "ofs-em-split");
    this.list = el("div", "ofs-em-list");
    this.list.addEventListener("keydown", (e) => this.arrows(e));
    split.appendChild(this.list);
    const pane = el("div", "ofs-em-pane");
    pane.appendChild(button("ofs-em-button ofs-em-back", "Back to the emails", "previous", () => this.back(), "Emails"));
    pane.appendChild(this.view.root);
    split.appendChild(pane);
    this.root.appendChild(split);

    this.size = new ResizeObserver(() => this.root.classList.toggle("ofs-em-narrow", this.root.clientWidth > 0 && this.root.clientWidth < NARROW));
    this.size.observe(this.root);
    this.shown = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && this.loadedAt && Date.now() - this.loadedAt > STALE_MS) void this.load();
    });
    this.shown.observe(this.root);
    this.updateView(context);
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    const id = cleanId((context.mode as unknown as { contextInfo?: { entityId?: string } }).contextInfo?.entityId);
    if (id === this.caseId && (this.loadedAt || id)) return;
    this.caseId = id;
    this.chosen = "";
    this.emails = [];
    void this.load();
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    this.destroyed = true;
    this.loads++;
    this.preview.close(false);
    this.view.destroy();
    this.store.clear();
    this.size?.disconnect();
    this.shown?.disconnect();
  }

  // ---------- Reading ----------

  private async load(): Promise<void> {
    const load = ++this.loads;
    if (!this.caseId) { this.say("Save the case first. Its emails show here."); return; }
    if (!this.emails.length) this.say("Loading emails…");
    try {
      const emails = await this.data.ofCases([this.caseId]);
      await this.data.complete(emails);
      if (load !== this.loads) return;
      this.loadedAt = Date.now();
      const same = emails.length > 0 && stamp(emails) === stamp(this.emails);
      // Nothing new: everything stays as it is, so it doesn't flicker when the user comes back to the tab.
      if (same) return;
      const before = this.emails.find((e) => e.id === this.chosen);
      this.emails = emails;
      this.draw();
      const now = emails.find((e) => e.id === this.chosen);
      if (now && before && stamp([now]) === stamp([before])) this.mark();
      else this.choose(now ?? emails[0] ?? null, false);
      await this.data.readTexts(emails, () => { if (load === this.loads && !this.destroyed) this.firstLines(); return load === this.loads && !this.destroyed; });
    } catch (error) {
      if (load !== this.loads) return;
      this.emails = [];
      this.say(`The emails could not be read. ${messageOf(error)}`.trim(), true);
    }
  }

  // ---------- Drawing ----------

  private say(message: string, problem = false): void {
    this.count.textContent = "";
    this.list.textContent = "";
    this.items.clear();
    const note = el("div", `ofs-em-listnote${problem ? " ofs-em-problem" : ""}`, message);
    if (problem) note.setAttribute("role", "alert");
    this.list.appendChild(note);
    this.view.show(null);
    this.root.classList.remove("ofs-em-reading");
  }

  private draw(): void {
    if (!this.emails.length) { this.say("No emails yet."); return; }
    this.count.textContent = plural(this.emails.length, "email", "emails");
    const top = this.list.scrollTop;
    this.list.textContent = "";
    this.items.clear();
    for (const email of this.emails) this.list.appendChild(this.item(email));
    this.list.scrollTop = top;
    this.firstLines();
  }

  private item(email: CaseEmail): HTMLElement {
    const b = el("button", "ofs-em-item");
    b.type = "button";
    const row = el("div", "ofs-em-row");
    const way = icon(email.incoming ? "incoming" : "outgoing");
    way.removeAttribute("aria-hidden");
    way.setAttribute("role", "img");
    way.setAttribute("aria-label", email.incoming ? "Received" : "Sent");
    row.appendChild(way);
    row.appendChild(el("span", "ofs-em-name", partyName(senderOf(email)) || "(unknown sender)"));
    if (hasFiles(email)) row.appendChild(paperclip());
    row.appendChild(el("span", "ofs-em-time", listDate(this.context, email.when)));
    b.appendChild(row);
    const first = el("div", "ofs-em-first");
    b.appendChild(first);
    b.addEventListener("click", () => this.choose(email, true));
    this.items.set(email.id, { button: b, first });
    return b;
  }

  /** The first words of each email, as its text is read. */
  private firstLines(): void {
    for (const email of this.emails) {
      const first = this.items.get(email.id)?.first;
      if (!first || first.dataset.done) continue;
      void this.data.textOf(email).then((html) => {
        first.dataset.done = "1";
        first.textContent = "";
        const status = statusText(email);
        if (status) first.appendChild(el("span", "ofs-em-draft", `${status}  `));
        first.appendChild(document.createTextNode(snippet(html, 160, isOpen(email)) || (email.files.some((f) => f.inText) ? "Picture" : "(no text)")));
        return undefined;
      }).catch(() => undefined);
    }
  }

  private choose(email: CaseEmail | null, byUser: boolean): void {
    this.chosen = email?.id ?? "";
    this.mark();
    this.view.show(email, "No emails yet.");
    if (byUser) this.root.classList.add("ofs-em-reading");
  }

  private mark(): void {
    for (const [id, item] of this.items) item.button.setAttribute("aria-current", String(id === this.chosen));
  }

  private back(): void {
    this.root.classList.remove("ofs-em-reading");
    this.items.get(this.chosen)?.button.focus();
  }

  private arrows(e: KeyboardEvent): void {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const all = [...this.items.values()].map((i) => i.button);
    const next = all[all.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1)];
    if (next) { e.preventDefault(); next.focus(); }
  }

  // ---------- Writing ----------

  /** A new email on the case, from its queue (as the server sends it, BL22.12) to its contact, or its account without one. */
  private async write(): Promise<void> {
    this.newEmail.disabled = true;
    try {
      const row = await this.context.webAPI.retrieveRecord("ofs_case", this.caseId, "?$select=ofs_title,_ofs_contact_value,_ofs_account_value,_ofs_queue_value");
      const party = (column: string, table: string) => {
        const id = text(row, `_${column}_value`);
        return id ? [{ id, name: text(row, `_${column}_value${FORMATTED}`), entityType: table }] : null;
      };
      const from = party("ofs_queue", "queue"), to = party("ofs_contact", "contact") ?? party("ofs_account", "account");
      await openEditor(this.context, { createFromEntity: { entityType: "ofs_case", id: this.caseId, name: text(row, "ofs_title") }, data: { ...(from ? { from } : {}), ...(to ? { to } : {}) } });
    } catch (error) {
      if (messageOf(error)) await this.context.navigation.openAlertDialog({ text: `The email could not be made. ${messageOf(error)}` });
    } finally {
      this.newEmail.disabled = false;
    }
    await this.load();
  }
}

/** What must change for the list to be drawn again. */
const stamp = (emails: CaseEmail[]) => emails.map((e) => `${e.id}|${e.modified}|${e.files.length}`).join();
