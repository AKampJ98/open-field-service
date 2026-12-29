// Emails of a case as a mailbox shows them (D53, BL22.17, BL22.18): who wrote, the first line, the older text a reply
// carries along, and the start of an answer. Pure functions, used by the Emails tab and the Case Inbox.

import type { StoredFile } from "./attachments";

/** 1 sender, 2 To, 3 Cc, 4 Bcc. */
export type PartyRole = 1 | 2 | 3 | 4;
/** Someone on an email: a contact, account, queue or user, or only an address Dataverse doesn't know (no id). */
export interface Party { role: PartyRole; table: string; id: string; name: string; address: string }

export interface Email {
  id: string;
  subject: string;
  /** Received, not written here. */
  incoming: boolean;
  /** Dataverse's email status reason. */
  status: number;
  /** When it came in or was sent, as ISO text; for a draft, when it was made. */
  when: string;
  modified: string;
  parties: Party[];
  files: StoredFile[];
}

export const STATUS = { draft: 1, completed: 2, sent: 3, received: 4, canceled: 5, pending: 6, sending: 7, failed: 8 };

/** What to say about an email that isn't simply sent or received; empty for the others. */
export function statusText(email: Email): string {
  if (email.incoming) return "";
  switch (email.status) {
    case STATUS.draft: return "Draft";
    case STATUS.failed: return "Not sent";
    case STATUS.pending: case STATUS.sending: return "Sending";
    case STATUS.canceled: return "Canceled";
    default: return "";
  }
}
/** A draft, or an email that couldn't be sent: it opens in the editor rather than being read. */
export const isOpen = (email: Email): boolean => !email.incoming && (email.status === STATUS.draft || email.status === STATUS.failed);

export const partyName = (p: Party | undefined): string => p?.name || p?.address || "";
export const names = (email: Email, role: PartyRole): string => email.parties.filter((p) => p.role === role).map(partyName).filter(Boolean).join("; ");
export const senderOf = (email: Email): Party | undefined => email.parties.find((p) => p.role === 1);

/** Up to two letters for a person without a picture: "Lars Dahl" gives LD, "anna@example.com" gives A. */
export function initials(name: string): string {
  const words = name.replace(/@.*$/, "").replace(/\([^)]*\)/g, " ").split(/[\s._-]+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters.map((w) => [...w][0].toUpperCase()).join("");
}

// ---------- The older messages an email carries along ----------

/** How the common mail programs start the text of the email they answer. The first one found wins. */
const QUOTES: RegExp[] = [
  /<div[^>]*\sid="?[\w-]*replyfwdmessage\b/i, // Dynamics 365
  /<div[^>]*\sclass="?[^">]*\b(gmail_quote|yahoo_quoted|protonmail_quote|zmail_extra)\b/i,
  /<div[^>]*\sclass="?moz-cite-prefix\b/i, // Thunderbird
  /<(div|span)[^>]*\sid="?(x_)*(appendonsend|divRplyFwdMsg|mail-editor-reference-message-container|ms-outlook-mobile-reference-message)\b/i, // Outlook on the web and phones
  /<div[^>]*\sstyle="[^"]*border-top:\s*solid\s*#(E1E1E1|B5C4DF)/i, // Outlook on Windows
  /<blockquote\b/i, // Apple Mail and others
  /-{3,}\s*(Original Message|Original meddelelse|Oprindelig meddelelse|Ursprüngliche Nachricht|Message d'origine|Mensaje original|Oorspronkelijk bericht)\s*-{3,}/i,
  /\b(On|Den|Am|Le|El|Op)\b[^<>]{6,120}(<[^>]+>[^<>]{0,80}){0,4}\b(wrote|skrev|schrieb|a écrit|escribió|schreef)\s*:/i, // plain text
];

/**
 * Where the older messages start in an email's HTML, or -1 when it has none or is nothing else, such as a forwarded email
 * without a word of its own.
 */
export function quoteStart(html: string): number {
  const at = firstQuote(html);
  return at >= 0 && (textOf(html.slice(0, at)) || /<img\b/i.test(html.slice(0, at))) ? at : -1;
}

function firstQuote(html: string): number {
  const starts = QUOTES.map((q) => html.search(q)).filter((i) => i >= 0);
  return starts.length ? Math.min(...starts) : -1;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", aring: "å", oslash: "ø", aelig: "æ", Aring: "Å", Oslash: "Ø", AElig: "Æ", ouml: "ö", auml: "ä", uuml: "ü", hellip: "…", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", euro: "€" };

/** An email's HTML as one line of plain text. */
export function textOf(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ").replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*(>|$)/g, (tag) => (/^<\/?(b|i|u|a|span|font|strong|em)\b/i.test(tag) ? "" : " "))
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, e: string) => {
      const code = e[0] === "#" ? (/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : NaN;
      if (!Number.isNaN(code)) return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
      return ENTITIES[e] ?? whole;
    })
    .replace(/[\s\u00a0\u200b-\u200d\ufeff]+/g, " ").trim();
}

/** The first words of what the sender wrote, without the older messages. For a draft, only what is written so far. */
export function snippet(html: string, length = 160, draft = false): string {
  const at = draft ? firstQuote(html) : quoteStart(html);
  const words = textOf(at < 0 ? html : html.slice(0, at));
  return words.length > length ? `${words.slice(0, length - 1).trimEnd()}…` : words;
}

// ---------- Answers ----------

export type AnswerKind = "reply" | "replyAll" | "forward";

/** "RE: " or "FW: " once, whatever the subject had before. */
export function answerSubject(subject: string, kind: AnswerKind): string {
  const clean = subject.trim().replace(/^((re|sv|vs|aw|antw|fw|fwd|vb|wg|tr)\s*:\s*)+/i, "");
  return `${kind === "forward" ? "FW" : "RE"}: ${clean}`;
}

const same = (a: Party, b: Party) => (a.id || b.id ? a.id === b.id : a.address.toLowerCase() === b.address.toLowerCase());

/**
 * Who gets the answer. A reply goes to the sender, a reply to our own email to the people it was sent to, as in Outlook.
 * "Reply All" adds the others, except the one who answers; the case's queue leaves itself out on the server (BL22.12).
 */
export function recipients(email: Email, kind: AnswerKind, me: string): Party[] {
  if (kind === "forward") return [];
  const of = (role: PartyRole) => email.parties.filter((p) => p.role === role && (p.id || p.address));
  const to: Party[] = email.incoming ? of(1) : of(2);
  const others = kind === "replyAll" && email.incoming ? of(2) : [];
  const cc = kind === "replyAll" ? of(3) : [];
  const out: Party[] = [];
  for (const [role, list] of [[2, to], [2, others], [3, cc]] as [PartyRole, Party[]][]) {
    for (const p of list) if (!out.some((o) => same(o, p)) && (list === to || p.id !== me)) out.push({ ...p, role });
  }
  return out;
}

export const escapeHtml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The text an answer starts with: room to write, then the email it answers, set up as Dynamics 365's own Reply does. */
export function answerBody(email: Email, html: string, date: string): string {
  const address = (p: Party) => `${escapeHtml(partyName(p))}${p.address && p.address !== partyName(p) ? ` &lt;${escapeHtml(p.address)}&gt;` : ""}`;
  const list = (role: PartyRole) => email.parties.filter((p) => p.role === role).map(address).join("; ");
  const line = (label: string, value: string) => (value ? `<b>${label}:</b> ${value}<br>` : "");
  return `<div style="direction:ltr"><br><br><br><div id="newsignature" style="display:none;"></div><div dir="ltr" id="replyfwdmessage">` +
    `<font face="Tahoma, Verdana, Arial" size="2">------------------- Original Message -------------------<br>` +
    line("From", list(1)) + line(email.incoming ? "Received" : "Sent", escapeHtml(date)) + line("To", list(2)) + line("Cc", list(3)) + line("Subject", escapeHtml(email.subject)) +
    `</font><br>${html}</div></div>`;
}

/** The newest email of each record that "of" names, by the date it came in or was sent. */
export function newestBy<T extends { when: string }>(emails: T[], of: (e: T) => string): Map<string, T> {
  const newest = new Map<string, T>();
  for (const e of emails) {
    const key = of(e), now = newest.get(key);
    if (!now || e.when > now.when) newest.set(key, e);
  }
  return newest;
}
