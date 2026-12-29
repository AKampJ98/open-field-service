// Attachments of a record: files on its emails and other activities, and on its notes (D53, BL22.16).
// Dataverse stores every copy of a file as a file of its own: each reply in a thread brings the pictures and signature
// logos again under a new id. So copies are found by content: files of the same size are compared by a hash of their bytes.

export interface StoredFile {
  id: string;
  /** Where the bytes are: an attachment of an activity, or a note. */
  table: "activitymimeattachment" | "annotation";
  name: string;
  mime: string;
  size: number;
  /** The stored file behind an activity attachment; rows with the same one are the same file. */
  fileId: string;
  /** When its email was sent or its note written, as ISO text. */
  when: string;
  /** Who sent the email or wrote the note. */
  from: string;
  /** The email, other activity or note it is on. */
  source: { table: string; id: string; title: string };
  /** A picture shown in the text of the email, such as a signature logo or a pasted photo. */
  inText: boolean;
}

/** One file with all its copies, the first one first. */
export interface FileGroup { copies: StoredFile[]; inText: boolean }

export type FileKind = "image" | "pdf" | "word" | "excel" | "powerpoint" | "text" | "mail" | "archive" | "media" | "other";

const EXTENSIONS: Record<string, FileKind> = {
  jpg: "image", jpeg: "image", jfif: "image", png: "image", gif: "image", webp: "image", bmp: "image", svg: "image", heic: "image", heif: "image", tif: "image", tiff: "image", avif: "image",
  pdf: "pdf", doc: "word", docx: "word", docm: "word", rtf: "word", odt: "word", xls: "excel", xlsx: "excel", xlsm: "excel", ods: "excel", csv: "text",
  ppt: "powerpoint", pptx: "powerpoint", odp: "powerpoint", txt: "text", log: "text", eml: "mail", msg: "mail",
  zip: "archive", "7z": "archive", rar: "archive", gz: "archive", tar: "archive", mp4: "media", mov: "media", avi: "media", mp3: "media", wav: "media", m4a: "media", webm: "media",
};

export const extensionOf = (name: string): string => /\.([A-Za-z0-9]{1,8})$/.exec(name.trim())?.[1].toLowerCase() ?? "";

/** What kind of file it is, from its name first: mail programs often send "application/octet-stream". */
export function kindOf(name: string, mime: string): FileKind {
  const byName = EXTENSIONS[extensionOf(name)];
  if (byName) return byName;
  const m = mime.toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m === "application/pdf") return "pdf";
  if (m === "text/plain" || m === "text/csv") return "text";
  if (m.startsWith("audio/") || m.startsWith("video/")) return "media";
  if (m === "message/rfc822") return "mail";
  return "other";
}

const SAFE_IMAGE: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", jfif: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml", heic: "image/heic", heif: "image/heif", tif: "image/tiff", tiff: "image/tiff", avif: "image/avif" };

/**
 * The type a file is opened with in the viewer. Only from its kind, never as the sender wrote it, so a web page sent as
 * "invoice.pdf" can't run here. Null: no preview, only a download.
 */
export function previewType(name: string, mime: string): string | null {
  const kind = kindOf(name, mime);
  if (kind === "image") return SAFE_IMAGE[extensionOf(name)] ?? (/^image\/[a-z0-9.+-]+$/i.test(mime) ? mime.toLowerCase() : "image/png");
  if (kind === "pdf") return "application/pdf";
  if (kind === "text") return "text/plain";
  return null;
}

/** "2.7 MB", "340 KB", "900 bytes". */
export function sizeText(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Whether the email's text shows this attachment: by its content id (cid:…) or, once Dataverse has read the email, by the attachment's own id. */
export function shownInText(html: string, contentId: string, attachmentId: string): boolean {
  if (!html) return false;
  const text = html.toLowerCase();
  const cid = contentId.replace(/^<|>$/g, "").trim().toLowerCase();
  if (cid && (text.includes(`cid:${cid}`) || text.includes(`cid:${encodeURIComponent(cid).toLowerCase()}`))) return true;
  return !!attachmentId && text.includes(attachmentId.toLowerCase());
}

const oldestFirst = (a: StoredFile, b: StoredFile) => a.when.localeCompare(b.when) || a.id.localeCompare(b.id);

/**
 * Groups the copies of each file, the newest file first. `hashOf` gives the hashes known so far. Two files of the same size
 * count as the same until their hashes say otherwise, so the list can be drawn before every file has been read; a file
 * whose hash can't be had (null) is compared by size and name.
 */
export function groupCopies(files: StoredFile[], hashOf: ReadonlyMap<string, string | null>): FileGroup[] {
  const groups = new Map<string, StoredFile[]>();
  for (const f of files) {
    const hash = hashOf.get(f.id);
    const key = hash ? `#${hash}` : hash === null ? `${f.size}|${f.name.toLowerCase()}` : `${f.size}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  // A picture that is also attached as a file somewhere is a file.
  return [...groups.values()].map((copies) => ({ copies: copies.sort(oldestFirst), inText: copies.every((c) => c.inText) })).sort((a, b) => oldestFirst(b.copies[0], a.copies[0]));
}

/** Every copy on its own, the newest first. */
export const eachCopy = (files: StoredFile[]): FileGroup[] => [...files].sort((a, b) => oldestFirst(b, a)).map((f) => ({ copies: [f], inText: f.inText }));

/** The files whose bytes must be compared: those that share their size with a file stored under another id. */
export function toCompare(files: StoredFile[]): StoredFile[] {
  const bySize = new Map<number, StoredFile[]>();
  for (const f of files) bySize.set(f.size, [...(bySize.get(f.size) ?? []), f]);
  return [...bySize.values()].filter((same) => new Set(same.map((f) => f.fileId || f.id)).size > 1).flat();
}

/** The bytes of a base64 column. */
export function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}
