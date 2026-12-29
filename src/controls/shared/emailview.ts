// One email as a mailbox shows it, and the answers to it (D53, BL22.17). Used by the case's Emails tab and the Case Inbox.
// - The text shows in a frame where nothing in it can run. Older messages it carries along are folded away.
// - Files below it open in the shared preview.
// - Reply, Reply All and Forward write a draft on the case, as Dynamics 365's own buttons do, and open it in the standard
//   email editor, so templates, signatures and Send are Dataverse's own. A draft nobody touched is removed again.

import { sizeText } from "./attachments";
import { appNavigation, button, el, icon, messageOf, text, type Host } from "./dom";
import { answerBody, answerSubject, initials, isOpen, names, partyName, quoteStart, recipients, senderOf, statusText, type AnswerKind, type Party } from "./emails";
import { type CaseEmail, type EmailData } from "./emaildata";
import { fileBadge, type FilePreview, type FileStore } from "./filepreview";

/** After the editor closes, this long until the page and the focus show whether the draft moved to a window of its own. */
const SETTLE_MS = 1500;
/** What the frame may load: pictures and styles, no scripts, frames or connections. */
const POLICY = "default-src 'none'; img-src data: blob: https: http:; style-src 'unsafe-inline' https:; font-src data: https:";
const FRAME_STYLE = `html{overflow-x:auto;overflow-y:hidden;height:auto!important}body{display:flow-root;margin:0!important;padding:0;height:auto!important;font-family:"Segoe UI",system-ui,sans-serif;font-size:14px;line-height:1.45;color:#242424;background:#fff;overflow-wrap:anywhere}` +
  `img{max-width:100%!important;height:auto}html:not(.ofs-all) .ofs-older{display:none!important}`;
const UNSAFE = "script,iframe,frame,frameset,object,embed,applet,base,meta,link,template,noscript";

/** The email's HTML as a document for the frame, and whether it has older messages folded away. */
function framed(html: string, files: CaseEmail["files"]): { page: string; older: boolean } {
  const at = quoteStart(html);
  const doc = new DOMParser().parseFromString(at < 0 ? html : `${html.slice(0, at)}<a id="ofs-older"></a>${html.slice(at)}`, "text/html");
  doc.querySelectorAll(UNSAFE).forEach((e) => e.remove());
  doc.querySelectorAll("*").forEach((e) => {
    for (const a of Array.from(e.attributes)) if (/^on/i.test(a.name) || (/^(href|src|action|xlink:href)$/i.test(a.name) && /^\s*(javascript|vbscript):/i.test(a.value))) e.removeAttribute(a.name);
  });
  doc.querySelectorAll("a[href]").forEach((a) => { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); });
  doc.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") ?? "", file = fileOf(img, files);
    if (file) { img.removeAttribute("src"); img.setAttribute("data-ofs-file", file.id); }
    else if (!/^(https?:\/\/|data:image\/)/i.test(src) || src.toLowerCase().startsWith(window.location.origin.toLowerCase())) img.remove();
  });
  const mark = doc.getElementById("ofs-older");
  if (mark) foldFrom(mark, doc);
  const head = `<meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="referrer" content="no-referrer"><style>${FRAME_STYLE}</style>`;
  const styles = Array.from(doc.querySelectorAll("head style")).map((s) => s.outerHTML).join("");
  return { page: `<!DOCTYPE html><html><head>${styles}${head}</head>${doc.body.outerHTML}</html>`, older: !!mark };
}

/** The attached picture that an image in the text shows: by its content id, or by the attachment id Dataverse adds. */
function fileOf(img: Element, files: CaseEmail["files"]): CaseEmail["files"][number] | undefined {
  const src = img.getAttribute("src") ?? "", stored = img.getAttribute("data-attachment-id")?.toLowerCase();
  const cid = /^cid:/i.test(src) ? decode(src.slice(4)).toLowerCase() : "";
  return files.find((f) => (cid && f.contentId.replace(/^<|>$/g, "").toLowerCase() === cid) || f.id === stored);
}

function decode(s: string): string { try { return decodeURIComponent(s); } catch { return s; } }

/** Marks everything after the mark, and the empty lines right before it. */
function foldFrom(mark: HTMLElement, doc: Document): void {
  const fold = (n: Node): Node => {
    if (n.nodeType === Node.ELEMENT_NODE) (n as Element).classList.add("ofs-older");
    else if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
      const span = doc.createElement("span");
      span.className = "ofs-older";
      n.parentNode?.replaceChild(span, n);
      span.appendChild(n);
      return span;
    }
    return n;
  };
  for (let n: Node | null = mark; n && n !== doc.body; n = n.parentNode) {
    for (let s: Node | null = n.nextSibling; s; s = s.nextSibling) s = fold(s);
  }
  const blank = (n: Node) => !n.textContent?.trim() && !(n.nodeType === Node.ELEMENT_NODE && ((n as Element).matches("img") || (n as Element).querySelector("img")));
  for (let s: Node | null = mark.previousSibling; s && blank(s); s = s.previousSibling) s = fold(s);
}

export interface EmailViewParts {
  host: () => Host;
  data: EmailData;
  store: FileStore;
  preview: FilePreview;
  /** Something was written, sent or thrown away: the list should be read again. */
  changed: () => void;
}

export class EmailView {
  public readonly root = el("div", "ofs-em-view");
  private current: CaseEmail | null = null;
  private urls: string[] = [];
  private watch: ResizeObserver | null = null;
  private busy = false;

  public constructor(private readonly parts: EmailViewParts) {}

  /** The email shown, or a line in its place. */
  public show(email: CaseEmail | null, instead = ""): void {
    this.clear();
    this.current = email;
    this.root.textContent = "";
    this.root.scrollTop = 0;
    this.root.parentElement?.scrollTo(0, 0); // on a phone the whole pane scrolls
    if (!email) { this.root.appendChild(el("div", "ofs-em-empty", instead)); return; }
    this.root.appendChild(this.head(email));
    const body = el("div", "ofs-em-body");
    this.root.appendChild(body);
    void this.fill(email, body);
  }

  public destroy(): void { this.clear(); this.current = null; }

  private clear(): void {
    this.watch?.disconnect();
    this.watch = null;
    this.urls.forEach((u) => URL.revokeObjectURL(u));
    this.urls = [];
  }

  // ---------- Showing ----------

  private head(email: CaseEmail): HTMLElement {
    const head = el("div", "ofs-em-head");
    const title = el("div", "ofs-em-subject", email.subject || "(no subject)");
    title.setAttribute("role", "heading");
    title.setAttribute("aria-level", "3");
    const status = statusText(email);
    if (status) title.appendChild(el("span", `ofs-em-status${status === "Not sent" ? " ofs-em-problem" : ""}`, status));
    head.appendChild(title);

    const sender = partyName(senderOf(email)) || "(unknown sender)";
    const who = el("div", "ofs-em-who");
    const face = el("span", `ofs-em-face${email.incoming ? "" : " ofs-em-ours"}`, initials(sender));
    face.setAttribute("aria-hidden", "true");
    who.appendChild(face);
    const lines = el("div", "ofs-em-lines");
    const from = el("div", "ofs-em-from", sender);
    const address = senderOf(email)?.address ?? "";
    if (address && address !== sender) from.appendChild(el("span", "ofs-em-address", address));
    lines.appendChild(from);
    for (const [label, role] of [["To", 2], ["Cc", 3], ["Bcc", 4]] as [string, 2 | 3 | 4][]) {
      const list = names(email, role);
      if (list) lines.appendChild(el("div", "ofs-em-people", `${label}: ${list}`));
    }
    who.appendChild(lines);
    who.appendChild(el("div", "ofs-em-date", this.date(email.when)));
    head.appendChild(who);
    head.appendChild(this.actions(email));
    return head;
  }

  private actions(email: CaseEmail): HTMLElement {
    const bar = el("div", "ofs-em-actions");
    if (isOpen(email)) bar.appendChild(button("ofs-em-button ofs-em-main", "Open this draft in the email editor", "open", () => void this.edit(email), "Edit"));
    else if (mayWrite(this.parts.host())) {
      bar.appendChild(button("ofs-em-button ofs-em-main", "Reply", "reply", () => void this.answer(email, "reply"), "Reply"));
      bar.appendChild(button("ofs-em-button", "Reply to everyone on the email", "replyAll", () => void this.answer(email, "replyAll"), "Reply All"));
      bar.appendChild(button("ofs-em-button", "Forward, with its files", "forward", () => void this.answer(email, "forward"), "Forward"));
    }
    if (!isOpen(email)) bar.appendChild(button("ofs-em-button ofs-em-quiet", "Open the email record", "open", () => void this.parts.host().navigation.openForm({ entityName: "email", entityId: email.id })));
    return bar;
  }

  private async fill(email: CaseEmail, body: HTMLElement): Promise<void> {
    body.appendChild(el("div", "ofs-em-empty", "Loading…"));
    try {
      const html = await this.parts.data.textOf(email);
      if (this.current !== email) return;
      body.textContent = "";
      const { page, older } = framed(html, email.files);
      const frame = el("iframe", "ofs-em-frame");
      frame.title = `Text of the email from ${partyName(senderOf(email))}`;
      // No "allow-scripts": nothing in the email runs. "allow-same-origin" only lets this control read the text's height.
      frame.setAttribute("sandbox", "allow-same-origin allow-popups allow-popups-to-escape-sandbox");
      frame.addEventListener("load", () => { if (this.current === email) this.dress(frame, email); });
      frame.srcdoc = page;
      body.appendChild(frame);
      if (older) {
        const more = button("ofs-em-more", "Show earlier messages", "more", () => {
          const all = frame.contentDocument?.documentElement.classList.toggle("ofs-all") ?? false;
          const words = all ? "Hide earlier messages" : "Show earlier messages";
          more.title = words;
          more.setAttribute("aria-label", words);
          more.setAttribute("aria-expanded", String(all));
          const label = more.querySelector("span");
          if (label) label.textContent = words;
        }, "Show earlier messages");
        more.setAttribute("aria-expanded", "false");
        body.appendChild(more);
      }
      this.files(email, body);
    } catch (error) {
      if (this.current !== email) return;
      body.textContent = "";
      const problem = el("div", "ofs-em-empty ofs-em-problem", `The email could not be read. ${messageOf(error)}`.trim());
      problem.setAttribute("role", "alert");
      body.appendChild(problem);
    }
  }

  /** The frame is as high as its text, and its pictures come from the email's attachments. */
  private dress(frame: HTMLIFrameElement, email: CaseEmail): void {
    const doc = frame.contentDocument;
    if (!doc?.body) return;
    const fit = () => {
      const wide = doc.documentElement.scrollWidth > doc.documentElement.clientWidth + 1;
      frame.style.height = `${Math.ceil(doc.documentElement.getBoundingClientRect().height) + (wide ? 18 : 2)}px`;
    };
    this.watch = new ResizeObserver(fit);
    this.watch.observe(doc.body);
    fit();
    doc.querySelectorAll<HTMLImageElement>("img[data-ofs-file]").forEach((img) => {
      const file = email.files.find((f) => f.id === img.dataset.ofsFile);
      if (!file) return;
      void this.parts.store.read(file).then((blob) => {
        if (this.current !== email) return undefined;
        const url = URL.createObjectURL(blob);
        this.urls.push(url);
        img.src = url;
        return undefined;
      }).catch(() => img.remove());
    });
  }

  /** The files, without the pictures the text already shows. */
  private files(email: CaseEmail, body: HTMLElement): void {
    const files = email.files.filter((f) => !f.inText);
    if (!files.length) return;
    const box = el("div", "ofs-em-files");
    const groups = files.map((f) => ({ copies: [f], inText: false }));
    files.forEach((f, i) => {
      const b = el("button", "ofs-em-file");
      b.type = "button";
      b.title = f.name;
      b.appendChild(fileBadge(f));
      const words = el("span", "ofs-em-filewords");
      words.appendChild(el("span", "ofs-em-filename", f.name));
      words.appendChild(el("span", "ofs-em-filesize", sizeText(f.size)));
      b.appendChild(words);
      b.addEventListener("click", () => this.parts.preview.open(groups, i, b));
      box.appendChild(b);
    });
    body.appendChild(box);
  }

  private date(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : this.parts.host().formatting.formatDateShort(d, true);
  }

  // ---------- Writing ----------

  private async answer(email: CaseEmail, kind: AnswerKind): Promise<void> {
    await this.once(async () => {
      const web = this.parts.host().webAPI;
      const html = await this.parts.data.textOf(email);
      const doc = new DOMParser().parseFromString(html, "text/html");
      doc.querySelectorAll(UNSAFE).forEach((e) => e.remove());
      const styles = Array.from(doc.querySelectorAll("head style")).map((s) => s.outerHTML).join("");
      const written = () => answerBody(email, styles + doc.body.innerHTML, this.date(email.when));
      const me = this.me();
      const draft = await web.createRecord("email", {
        subject: answerSubject(email.subject, kind),
        description: written(),
        directioncode: true,
        "regardingobjectid_ofs_case@odata.bind": `/ofs_cases(${email.caseId})`,
        "parentactivityid@odata.bind": `/emails(${email.id})`,
        // The case's queue takes the sender's place on the server (BL22.12).
        email_activity_parties: [{ role: 1 as const, table: "systemuser", id: me, name: "", address: "" }, ...recipients(email, kind, me)].map(partyRow),
      });
      const id = String(draft.id);
      // The same stored files, not new copies: a forward takes them all, a reply the pictures its text shows.
      const files = email.files.filter((f) => kind === "forward" || f.inText);
      const added = await Promise.allSettled(files.map((f) => web.createRecord("activitymimeattachment", {
        filename: f.name, mimetype: f.mime, objecttypecode: "email", ...(f.contentId ? { attachmentcontentid: f.contentId } : {}),
        "objectid_activitypointer@odata.bind": `/activitypointers(${id})`, "attachmentid@odata.bind": `/attachments(${f.fileId})`,
      })));
      const missing = files.filter((_, i) => added[i].status === "rejected").map((f) => f.name);
      if (missing.length) await this.parts.host().navigation.openAlertDialog({ text: `Not added to the email: ${missing.join(", ")}. Add them in the email editor.` });
      // The pictures in the text must name the draft's own attachments, or the editor leaves them out.
      let pictures = 0;
      doc.querySelectorAll("img").forEach((img) => {
        const copy = added[files.findIndex((f) => f === fileOf(img, email.files))];
        if (copy?.status === "fulfilled") { img.setAttribute("data-attachment-id", String(copy.value.id)); pictures++; }
      });
      if (pictures) await web.updateRecord("email", id, { description: written() });
      const before = await this.stateOf(id);
      await openEditor(this.parts.host(), { entityId: id });
      await this.dropUntouched(id, before);
    });
  }

  private async edit(email: CaseEmail): Promise<void> {
    await this.once(() => openEditor(this.parts.host(), { entityId: email.id }));
  }

  /** What changes when someone works on a draft: when it was saved last, whether it was sent, and its files. */
  private async stateOf(id: string): Promise<string> {
    const web = this.parts.host().webAPI;
    const [email, files] = await Promise.all([web.retrieveRecord("email", id, "?$select=modifiedon,statecode"),
      web.retrieveMultipleRecords("activitymimeattachment", `?$select=activitymimeattachmentid&$filter=_objectid_value eq ${id}`)]);
    return `${String(email.statecode)}|${text(email, "modifiedon")}|${files.entities.length}`;
  }

  /**
   * Closed without writing, saving or sending anything: the draft goes, so the case doesn't fill with empty answers.
   * Never when the draft may still be open: the editor's Open in New Window also closes the dialog, but it leaves this
   * page and gives the new window the focus.
   */
  private async dropUntouched(id: string, before: string): Promise<void> {
    await new Promise((done) => window.setTimeout(done, SETTLE_MS));
    if (!this.root.isConnected || !document.hasFocus()) return;
    try {
      if (before.startsWith("0|") && await this.stateOf(id) === before) await this.parts.host().webAPI.deleteRecord("email", id);
    } catch { /* The user deleted it in the editor, or may not delete emails: it stays as a draft. */ }
  }

  private me(): string { return this.parts.host().userSettings.userId.replace(/[{}]/g, "").toLowerCase(); }

  /** One answer at a time: a second click while the first draft is made does nothing. */
  private async once(work: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.root.classList.add("ofs-em-busy");
    try {
      await work();
      this.parts.changed();
    } catch (error) {
      await this.parts.host().navigation.openAlertDialog({ text: `The email could not be made. ${messageOf(error)}`.trim() });
    } finally {
      this.busy = false;
      this.root.classList.remove("ofs-em-busy");
    }
  }
}

const SETS: Record<string, string> = { systemuser: "systemusers", queue: "queues", contact: "contacts", account: "accounts", lead: "leads", team: "teams" };

function partyRow(p: Party): object {
  const set = p.id ? SETS[p.table] : undefined;
  return { participationtypemask: p.role, ...(set ? { [`partyid_${p.table}@odata.bind`]: `/${set}(${p.id})` } : { addressused: p.address || p.name }) };
}

/** Whether the user may write emails at all; technicians may not. */
export const mayWrite = (host: Host): boolean => host.utils.hasEntityPrivilege("email", 1 /* Create */, 0 /* Basic */);

/** The standard email editor over the app, for an email there is ("entityId") or a new one. Resolves when it closes. */
export async function openEditor(host: Host, page: object): Promise<void> {
  const nav = appNavigation();
  if (nav?.navigateTo) await nav.navigateTo({ pageType: "entityrecord", entityName: "email", ...page }, { target: 2, position: 1, width: { value: 80, unit: "%" }, height: { value: 90, unit: "%" } });
  else await host.navigation.openForm({ entityName: "email", ...(page as { entityId?: string }) });
}

/** A paperclip in a list: a file of the email that isn't a picture in its text. */
export const hasFiles = (email: CaseEmail): boolean => email.files.some((f) => !f.inText && !(f.contentId && /^image\//i.test(f.mime)));
export const paperclip = (): SVGSVGElement => icon("attachment");
