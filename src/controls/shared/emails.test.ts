// Tests for the email helpers of the Emails tab and the Case Inbox (D53, BL22.17, BL22.18). Run with the other shared tests:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerBody, answerSubject, initials, isOpen, names, newestBy, quoteStart, recipients, snippet, statusText, textOf, type Email, type Party, type PartyRole } from "./emails.ts";

const party = (role: PartyRole, id: string, table = "contact", address = `${id}@example.com`): Party => ({ role, table, id, name: id, address });
const email = (more: Partial<Email> = {}): Email => ({
  id: "e1", subject: "Pump leaks", incoming: true, status: 4, when: "2026-12-28T10:00:00Z", modified: "2026-12-28T10:00:00Z",
  parties: [party(1, "lars"), party(2, "support", "queue"), party(2, "mette"), party(3, "boss"), party(3, "me", "systemuser")], files: [], ...more,
});
const own = (html: string) => { const at = quoteStart(html); return at < 0 ? null : textOf(html.slice(0, at)); };

test("the older messages are found in the emails of the common mail programs", () => {
  assert.equal(own(`<div dir="auto">Something to add</div><div><br><div class="gmail_quote gmail_quote_container"><div class="gmail_attr">On Mon, 28 Dec 2026 at 13.17, Support &lt;<a href="mailto:x">x</a>&gt; wrote:<br></div><blockquote>Dear customer</blockquote></div></div>`), "Something to add");
  assert.equal(own(`<div style="direction:ltr">Thanks<br/><div id="newsignature"></div><div dir="ltr" id="replyfwdmessage"><font>------------------- Original Message -------------------<br><b>From:</b> A</font></div></div>`), "Thanks");
  assert.equal(own(`<p>Hi</p><div id="m_-76replyfwdmessage"><p>Old</p></div>`), "Hi");
  assert.equal(own(`<div>Yes please</div><div id="appendonsend"></div><hr><div id="divRplyFwdMsg"><b>Fra:</b> Service</div>`), "Yes please");
  assert.equal(own(`<div><p class=MsoNormal>OK</p><div style='x'><div style="border:none;border-top:solid #E1E1E1 1.0pt;padding:3.0pt 0cm 0cm 0cm"><p><b>From:</b> S</p></div></div></div>`), "OK");
  assert.equal(own(`Fine by me<br><br>-----Oprindelig meddelelse-----<br>Fra: Service`), "Fine by me");
  assert.equal(own(`<p>Super</p><p>Den man. 28. dec. 2026 kl. 13.17 skrev Support Team &lt;<a href="mailto:x">x@y.dk</a>&gt;:</p>`), null);
  assert.equal(own(`<p>Super</p><p>Den man. 28. dec. 2026 kl. 13.17 Support Team &lt;x@y.dk&gt; skrev:</p><p>Hej</p>`), "Super");
});

test("an email that is only a forwarded one, or has nothing older, is shown whole", () => {
  assert.equal(quoteStart(`<div><br></div><div class="gmail_quote">Forwarded</div>`), -1);
  assert.equal(quoteStart(`<p>The pump leaks. On Monday I wrote to you: no answer.</p>`), -1);
  assert.equal(quoteStart(""), -1);
  assert.ok(quoteStart(`<img src="cid:1"><div class="gmail_quote">Old</div>`) > 0);
});

test("the first line is plain text without styles, tags and older messages", () => {
  assert.equal(textOf(`<style>p{color:red}</style><p>K&aelig;re&nbsp;Lars,</p><p>5 &lt; 6 &#8364; <b>b</b>old</p>`), "Kære Lars, 5 < 6 € bold");
  assert.equal(snippet(`<p>${"word ".repeat(60)}</p>`, 20), "word word word word…");
  assert.equal(snippet(`<div>New</div><blockquote type="cite">Old</blockquote>`), "New");
  assert.equal(snippet(`<br><br><div id="replyfwdmessage">----- Original Message -----<br>Old</div>`, 160, true), "");
});

test("a subject gets RE: or FW: once", () => {
  assert.equal(answerSubject("Pump leaks", "reply"), "RE: Pump leaks");
  assert.equal(answerSubject("Re: SV: Pump leaks", "replyAll"), "RE: Pump leaks");
  assert.equal(answerSubject("RE: Pump leaks", "forward"), "FW: Pump leaks");
});

test("a reply goes to the sender, a reply to all to the others too, without the one who answers", () => {
  const to = (e: Email, kind: "reply" | "replyAll" | "forward") => recipients(e, kind, "me").map((p) => `${p.role}:${p.id || p.address}`);
  assert.deepEqual(to(email(), "reply"), ["2:lars"]);
  assert.deepEqual(to(email(), "replyAll"), ["2:lars", "2:support", "2:mette", "3:boss"]);
  assert.deepEqual(to(email(), "forward"), []);
  // Our own email: to the people it was sent to.
  const sent = email({ incoming: false, status: 3, parties: [party(1, "support", "queue"), party(2, "lars"), party(3, "boss")] });
  assert.deepEqual(to(sent, "reply"), ["2:lars"]);
  assert.deepEqual(to(sent, "replyAll"), ["2:lars", "3:boss"]);
  // An address Dataverse doesn't know, twice in different case.
  const unknown = email({ parties: [party(1, "", "", "New@Example.com"), party(2, "support", "queue"), party(3, "", "", "new@example.com")] });
  assert.deepEqual(to(unknown, "replyAll"), ["2:New@Example.com", "2:support"]);
});

test("an answer quotes the email it answers, with its text made safe", () => {
  const body = answerBody(email({ subject: "<b>5 & 6</b>" }), "<p>Hello</p>", "28-12-2026 14:18");
  assert.match(body, /<b>From:<\/b> lars &lt;lars@example.com&gt;<br><b>Received:<\/b> 28-12-2026 14:18<br>/);
  assert.match(body, /<b>Subject:<\/b> &lt;b&gt;5 &amp; 6&lt;\/b&gt;<br><\/font><br><p>Hello<\/p>/);
  assert.equal(quoteStart(`<p>Thanks</p>${body}`) > 0, true);
  assert.equal(textOf(body.slice(0, body.indexOf("------"))), "");
});

test("status, names and initials", () => {
  assert.equal(statusText(email()), "");
  assert.equal(statusText(email({ incoming: false, status: 1 })), "Draft");
  assert.equal(statusText(email({ incoming: false, status: 8 })), "Not sent");
  assert.equal(statusText(email({ incoming: false, status: 3 })), "");
  assert.equal(isOpen(email({ incoming: false, status: 1 })), true);
  assert.equal(isOpen(email()), false);
  assert.equal(names(email(), 2), "support; mette");
  assert.equal(initials("Lars Dahl"), "LD");
  assert.equal(initials("Field Office (Aarhus)"), "FO");
  assert.equal(initials("anna.berg@example.com"), "AB");
  assert.equal(initials("øvrig"), "Ø");
  assert.equal(initials(""), "");
});

test("the newest email of each case", () => {
  const rows = [{ c: "a", when: "2026-12-01" }, { c: "b", when: "2026-12-05" }, { c: "a", when: "2026-12-03" }, { c: "a", when: "2026-12-02" }];
  assert.deepEqual([...newestBy(rows, (r) => r.c)].map(([k, r]) => `${k} ${r.when}`), ["a 2026-12-03", "b 2026-12-05"]);
});
