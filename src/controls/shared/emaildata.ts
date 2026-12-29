// Reads the emails of cases through the Web API, with the user's own rights (D53, BL22.17, BL22.18).

import { shownInText, type StoredFile } from "./attachments";
import { FORMATTED, LOGICAL_NAME, cleanId, text, type Entity, type Host } from "./dom";
import { partyName, senderOf, type Email, type Party, type PartyRole } from "./emails";

export interface EmailFile extends StoredFile { contentId: string }
export interface CaseEmail extends Email { caseId: string; files: EmailFile[] }

/** As many ids as fit in one query. */
const IDS = 50;
/** Texts are read in small groups: they can be long. */
const TEXTS = 10;

const chunks = <T>(all: T[], size: number): T[][] => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));
const values = (ids: string[]) => ids.map((id) => `<value>${id}</value>`).join("");

export class EmailData {
  private readonly texts = new Map<string, Promise<string>>();

  public constructor(private readonly host: () => Host) {}

  /** The emails of these cases, the newest first, without their people, files and texts. */
  public async ofCases(caseIds: string[]): Promise<CaseEmail[]> {
    const rows = await this.fetchAll(caseIds, (ids) => `<fetch><entity name="email"><attribute name="activityid" /><attribute name="subject" /><attribute name="directioncode" /><attribute name="statuscode" /><attribute name="createdon" /><attribute name="senton" /><attribute name="modifiedon" /><attribute name="regardingobjectid" />` +
      `<filter><condition attribute="regardingobjectid" operator="in">${values(ids)}</condition></filter><order attribute="createdon" descending="true" /></entity></fetch>`, "email");
    return rows.map((r) => {
      const incoming = r.directioncode === false;
      return {
        id: cleanId(r.activityid), subject: text(r, "subject"), incoming, status: Number(r.statuscode), modified: text(r, "modifiedon"),
        when: (incoming ? "" : text(r, "senton")) || text(r, "createdon"), caseId: cleanId(r._regardingobjectid_value), parties: [], files: [],
      };
    }).sort((a, b) => b.when.localeCompare(a.when));
  }

  /** Adds who is on the emails and their files. */
  public async complete(emails: CaseEmail[]): Promise<void> {
    const byId = new Map(emails.map((e) => [e.id, e]));
    const ids = [...byId.keys()];
    const [parties, files] = await Promise.all([
      this.fetchAll(ids, (some) => `<fetch><entity name="activityparty"><attribute name="activityid" /><attribute name="partyid" /><attribute name="addressused" /><attribute name="participationtypemask" />` +
        `<filter><condition attribute="activityid" operator="in">${values(some)}</condition><condition attribute="participationtypemask" operator="in"><value>1</value><value>2</value><value>3</value><value>4</value></condition></filter></entity></fetch>`, "activityparty"),
      this.fetchAll(ids, (some) => `<fetch><entity name="activitymimeattachment"><attribute name="activitymimeattachmentid" /><attribute name="filename" /><attribute name="filesize" /><attribute name="mimetype" /><attribute name="attachmentcontentid" /><attribute name="attachmentid" /><attribute name="objectid" />` +
        `<filter><condition attribute="objectid" operator="in">${values(some)}</condition></filter></entity></fetch>`, "activitymimeattachment"),
    ]);
    for (const e of emails) { e.parties = []; e.files = []; }
    for (const p of parties) {
      const party: Party = { role: Number(p.participationtypemask) as PartyRole, table: text(p, `_partyid_value${LOGICAL_NAME}`), id: cleanId(p._partyid_value), name: text(p, `_partyid_value${FORMATTED}`), address: text(p, "addressused") };
      byId.get(cleanId(p._activityid_value))?.parties.push(party);
    }
    for (const f of files) {
      const email = byId.get(cleanId(f._objectid_value));
      email?.files.push({
        id: cleanId(f.activitymimeattachmentid), table: "activitymimeattachment", name: text(f, "filename") || "(no name)", mime: text(f, "mimetype"), size: Number(f.filesize ?? 0),
        fileId: cleanId(f._attachmentid_value), contentId: text(f, "attachmentcontentid"), when: email.when, from: partyName(senderOf(email)),
        source: { table: "email", id: email.id, title: email.subject || "(no subject)" }, inText: false,
      });
    }
  }

  /** An email's HTML, kept until the email changes. Also marks its files that the text shows, such as a signature logo. */
  public textOf(email: CaseEmail): Promise<string> {
    return this.read(email, async () => text(await this.host().webAPI.retrieveRecord("email", email.id, "?$select=description"), "description"));
  }

  /** Reads the texts of many emails, a few at a time, and says so after each group. */
  public async readTexts(emails: CaseEmail[], done: () => boolean): Promise<void> {
    for (const group of chunks(emails.filter((e) => !this.texts.has(this.key(e))), TEXTS)) {
      const rows = this.host().webAPI.retrieveMultipleRecords("email", `?$select=description&$filter=${group.map((e) => `activityid eq ${e.id}`).join(" or ")}`)
        .then((r) => new Map(r.entities.map((x) => [cleanId(x.activityid), text(x, "description")])));
      await Promise.all(group.map((e) => this.read(e, async () => (await rows).get(e.id) ?? "")));
      if (!done()) return;
    }
  }

  private key(email: CaseEmail): string { return `${email.id}|${email.modified}`; }

  private read(email: CaseEmail, get: () => Promise<string>): Promise<string> {
    const key = this.key(email);
    let html = this.texts.get(key);
    if (!html) {
      html = get();
      this.texts.set(key, html);
      html.catch(() => this.texts.delete(key));
    }
    return html.then((h) => {
      for (const f of email.files) f.inText = shownInText(h, f.contentId, f.id);
      return h;
    });
  }

  private async fetchAll(ids: string[], xml: (ids: string[]) => string, table: string): Promise<Entity[]> {
    const parts = await Promise.all(chunks(ids, IDS).map((some) => this.host().webAPI.retrieveMultipleRecords(table, `?fetchXml=${encodeURIComponent(xml(some))}`)));
    return parts.flatMap((p) => p.entities);
  }
}
