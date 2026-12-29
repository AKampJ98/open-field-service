// Reading, previewing and downloading the files of emails and notes (D53, BL22.16, BL22.17). Used by the Attachment
// Viewer, the case's Emails tab and the Case Inbox. Reads with the user's own rights and changes nothing.

import { bytesOf, extensionOf, kindOf, previewType, sizeText, type FileGroup, type StoredFile } from "./attachments";
import { button, el, icon, keepFocus, messageOf, text, type Host } from "./dom";

/** Files kept in memory, so opening one again doesn't download it again. */
const CACHE_LIMIT = 80 * 1024 * 1024;
const DOWNLOADS_AT_ONCE = 3;
const TEXT_LIMIT = 200000;

/** The colour and the short text of a file without a picture. */
const LABELS: Record<string, [string, string]> = {
  pdf: ["PDF", "#b10e1c"], word: ["DOC", "#185abd"], excel: ["XLS", "#107c41"], powerpoint: ["PPT", "#c43e1c"], text: ["TXT", "#616161"],
  mail: ["MAIL", "#0f6cbd"], archive: ["ZIP", "#835b00"], media: ["MEDIA", "#5c2e91"], image: ["IMG", "#0b6a6a"], other: ["FILE", "#616161"],
};

/** The file's extension on the colour of its kind. */
export function fileBadge(file: StoredFile): HTMLElement {
  const [short, colour] = LABELS[kindOf(file.name, file.mime)];
  const b = el("span", "ofs-fp-badge", extensionOf(file.name).toUpperCase() || short);
  b.style.background = colour;
  return b;
}

/** The bytes of files, a few at a time, kept for the next time they are needed. */
export class FileStore {
  private readonly blobs = new Map<string, { blob: Promise<Blob>; size: number }>();
  private waiting: (() => void)[] = [];
  private running = 0;

  public constructor(private readonly host: () => Host) {}

  public read(file: StoredFile): Promise<Blob> {
    const known = this.blobs.get(file.id);
    if (known) return known.blob;
    const blob = this.turn(async () => {
      const column = file.table === "annotation" ? "documentbody" : "body";
      const row = await this.host().webAPI.retrieveRecord(file.table, file.id, `?$select=${column}`);
      return new Blob([bytesOf(text(row, column))], { type: previewType(file.name, file.mime) ?? "application/octet-stream" });
    });
    this.blobs.set(file.id, { blob, size: file.size });
    blob.catch(() => this.blobs.delete(file.id));
    let total = 0;
    for (const b of this.blobs.values()) total += b.size;
    for (const [id, b] of this.blobs) {
      if (total <= CACHE_LIMIT || id === file.id) break;
      this.blobs.delete(id);
      total -= b.size;
    }
    return blob;
  }

  public async download(file: StoredFile): Promise<void> {
    try {
      const url = URL.createObjectURL(await this.read(file));
      const link = el("a");
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      await this.host().navigation.openAlertDialog({ text: `The file could not be downloaded. ${messageOf(error)}`.trim() });
    }
  }

  public clear(): void {
    this.waiting = [];
    this.blobs.clear();
  }

  private async turn<T>(work: () => Promise<T>): Promise<T> {
    if (this.running >= DOWNLOADS_AT_ONCE) await new Promise<void>((resolve) => this.waiting.push(resolve));
    this.running++;
    try { return await work(); } finally { this.running--; this.waiting.shift()?.(); }
  }
}

/** One file at a time over the whole app: pictures, PDF and text, with where the file is and a download. */
export class FilePreview {
  private groups: FileGroup[] = [];
  private viewer: { el: HTMLElement; url: string | null; onKey: (e: KeyboardEvent) => void; back: HTMLElement | null } | null = null;

  public constructor(private readonly store: FileStore, private readonly host: () => Host) {}

  public open(groups: FileGroup[], index: number, from: HTMLElement | null): void {
    this.groups = groups;
    this.show(index, from);
  }

  public close(restore = true): void {
    const v = this.viewer;
    if (!v) return;
    this.viewer = null;
    document.removeEventListener("keydown", v.onKey, true);
    v.el.remove();
    if (v.url) URL.revokeObjectURL(v.url);
    if (restore && v.back?.isConnected) v.back.focus();
  }

  private show(index: number, from: HTMLElement | null): void {
    const back = this.viewer?.back ?? from;
    this.close(false);
    const group = this.groups[index];
    if (!group) return;
    const file = group.copies[0];
    const overlay = el("div", "ofs-fp-overlay");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", file.name);

    const top = el("div", "ofs-fp-top");
    top.appendChild(el("div", "ofs-fp-title", file.name));
    if (this.groups.length > 1) {
      top.appendChild(el("div", "ofs-fp-count", `${index + 1} of ${this.groups.length}`));
      top.appendChild(button("ofs-fp-tool", "Previous file", "previous", () => this.step(index, -1)));
      top.appendChild(button("ofs-fp-tool", "Next file", "next", () => this.step(index, 1)));
    }
    top.appendChild(button("ofs-fp-tool ofs-fp-main", "Download", "download", () => void this.store.download(file), "Download"));
    const close = button("ofs-fp-tool", "Close", "close", () => this.close());
    top.appendChild(close);
    overlay.appendChild(top);

    const middle = el("div", "ofs-fp-middle");
    const stage = el("div", "ofs-fp-stage");
    middle.appendChild(stage);
    middle.appendChild(this.details(group));
    overlay.appendChild(middle);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.close(); }
      else if (e.key === "ArrowLeft" && this.groups.length > 1) { e.preventDefault(); this.step(index, -1); }
      else if (e.key === "ArrowRight" && this.groups.length > 1) { e.preventDefault(); this.step(index, 1); }
      else if (e.key === "Tab") keepFocus(e, overlay);
    };
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(overlay);
    this.viewer = { el: overlay, url: null, onKey, back };
    close.focus();
    void this.fill(stage, file, overlay);
  }

  private step(index: number, by: number): void {
    this.show((index + by + this.groups.length) % this.groups.length, null);
  }

  /** The picture, PDF or text itself; other files say that they can only be downloaded. */
  private async fill(stage: HTMLElement, file: StoredFile, overlay: HTMLElement): Promise<void> {
    const current = () => this.viewer?.el === overlay;
    const type = previewType(file.name, file.mime);
    const note = (message: string) => { stage.textContent = ""; stage.appendChild(el("div", "ofs-fp-note", message)); };
    if (!type) { note("No preview for this kind of file. Download it to open it."); return; }
    note("Loading…");
    try {
      const blob = await this.store.read(file);
      if (!current()) return;
      if (type === "text/plain") {
        const words = await blob.text();
        if (!current()) return;
        stage.textContent = "";
        stage.appendChild(el("pre", "ofs-fp-text", words.length > TEXT_LIMIT ? `${words.slice(0, TEXT_LIMIT)}\n…` : words));
        return;
      }
      if (type === "application/pdf" && !(await blob.slice(0, 1024).text()).includes("%PDF")) { if (current()) note("This file is not a readable PDF."); return; }
      if (!current()) return;
      const url = URL.createObjectURL(blob);
      if (this.viewer) this.viewer.url = url;
      if (type === "application/pdf") {
        const frame = el("iframe", "ofs-fp-frame");
        frame.title = file.name;
        frame.src = url;
        stage.textContent = "";
        stage.appendChild(frame);
        return;
      }
      const img = el("img", "ofs-fp-full");
      img.alt = file.name;
      img.addEventListener("error", () => { if (current()) note("This browser can't show this picture. Download it to open it."); });
      img.src = url;
      stage.textContent = "";
      stage.appendChild(img);
    } catch (error) {
      if (current()) note(`The file could not be read. ${messageOf(error)}`.trim());
    }
  }

  private details(group: FileGroup): HTMLElement {
    const side = el("div", "ofs-fp-side");
    const file = group.copies[0];
    side.appendChild(el("div", "ofs-fp-sidemeta", sizeText(file.size)));
    side.appendChild(el("div", "ofs-fp-sidehead", group.copies.length > 1 ? `In ${group.copies.length} places, the first one first` : "In"));
    for (const copy of group.copies) {
      const note = copy.table === "annotation";
      const row = el(note ? "div" : "button", "ofs-fp-where");
      if (row instanceof HTMLButtonElement) {
        row.type = "button";
        row.title = "Open";
        row.addEventListener("click", () => void this.openSource(copy));
      }
      row.appendChild(icon(note ? "note" : "mail"));
      const words = el("div", "ofs-fp-wheretext");
      words.appendChild(el("div", "ofs-fp-wheretitle", copy.source.title));
      words.appendChild(el("div", "ofs-fp-meta", [copy.from, this.date(copy.when)].filter(Boolean).join(" · ")));
      if (copy.name !== file.name) words.appendChild(el("div", "ofs-fp-meta", `as ${copy.name}`));
      row.appendChild(words);
      side.appendChild(row);
    }
    return side;
  }

  private date(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : this.host().formatting.formatDateShort(d, true);
  }

  private async openSource(copy: StoredFile): Promise<void> {
    this.close();
    await this.host().navigation.openForm({ entityName: copy.source.table, entityId: copy.source.id });
  }
}
