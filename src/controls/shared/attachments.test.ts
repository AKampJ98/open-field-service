// Tests for the Attachment Viewer's helpers (D53, BL22.16). Run with the other shared tests:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { bytesOf, eachCopy, groupCopies, kindOf, previewType, shownInText, sizeText, toCompare, type StoredFile } from "./attachments.ts";

const file = (id: string, size: number, day: number, more: Partial<StoredFile> = {}): StoredFile => ({
  id, table: "activitymimeattachment", name: `${id}.png`, mime: "image/png", size, fileId: `f-${id}`, when: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`,
  from: "Anna", source: { table: "email", id: `e-${id}`, title: "Subject" }, inText: false, ...more,
});
const ids = (groups: { copies: StoredFile[] }[]) => groups.map((g) => g.copies.map((c) => c.id).join("+"));

test("the kind of a file comes from its name, then its type", () => {
  assert.equal(kindOf("photo.JPEG", "application/octet-stream"), "image");
  assert.equal(kindOf("scan", "image/tiff"), "image");
  assert.equal(kindOf("invoice.pdf", ""), "pdf");
  assert.equal(kindOf("Report v1.2.docx", "x"), "word");
  assert.equal(kindOf("setup.exe", "application/octet-stream"), "other");
  assert.equal(kindOf("", ""), "other");
});

test("a file is previewed by its kind, never as the type its sender wrote", () => {
  assert.equal(previewType("invoice.pdf", "text/html"), "application/pdf");
  assert.equal(previewType("photo.png", "text/html"), "image/png");
  assert.equal(previewType("page.html", "text/html"), null);
  assert.equal(previewType("notes.txt", "text/html"), "text/plain");
  assert.equal(previewType("letter.docx", ""), null);
});

test("sizes read in bytes, KB and MB", () => {
  assert.equal(sizeText(900), "900 bytes");
  assert.equal(sizeText(1500), "1 KB");
  assert.equal(sizeText(2810644), "2.7 MB");
  assert.equal(sizeText(NaN), "");
});

test("a picture in the text is found by its content id or by the attachment's id", () => {
  assert.equal(shownInText(`<img src="cid:ii_1a2b">`, "ii_1a2b", "x1"), true);
  assert.equal(shownInText(`<img src="cid:II_1A2B">`, "<ii_1a2b>", "x1"), true);
  assert.equal(shownInText(`<img data-attachment-id="89E7">`, "", "89e7"), true);
  assert.equal(shownInText("<p>See the attached file</p>", "f_99", "x1"), false);
  assert.equal(shownInText("", "f_99", "x1"), false);
});

test("BL22.16 the same content is one file, whatever its name; other content of the same size is another", () => {
  const files = [file("a", 100, 1), file("b", 100, 3, { name: "image001.png" }), file("c", 100, 2), file("d", 50, 4)];
  assert.deepEqual(ids(groupCopies(files, new Map([["a", "h1"], ["b", "h1"], ["c", "h2"]]))), ["d", "c", "a+b"]);
});

test("BL22.16 before the files are read, the same size counts as the same; an unreadable file goes by size and name", () => {
  const files = [file("a", 100, 1), file("b", 100, 3), file("c", 50, 2)];
  assert.deepEqual(ids(groupCopies(files, new Map())), ["c", "a+b"]);
  const large = [file("a", 100, 1, { name: "film.mov" }), file("b", 100, 2, { name: "Film.mov" }), file("c", 100, 3, { name: "other.mov" })];
  assert.deepEqual(ids(groupCopies(large, new Map([["a", null], ["b", null], ["c", null]]))), ["c", "a+b"]);
});

test("BL22.16 a picture that is also attached as a file counts as a file", () => {
  const files = [file("a", 100, 1, { inText: true }), file("b", 100, 2), file("c", 50, 3, { inText: true })];
  assert.deepEqual(groupCopies(files, new Map([["a", "h"], ["b", "h"]])).map((g) => g.inText), [true, false]);
});

test("BL22.16 only files of the same size are read to compare them, and not when they are stored as one", () => {
  const files = [file("a", 100, 1), file("b", 100, 2), file("c", 50, 3), file("d", 70, 4, { fileId: "same" }), file("e", 70, 5, { fileId: "same" })];
  assert.deepEqual(toCompare(files).map((f) => f.id), ["a", "b"]);
});

test("every copy on its own, the newest first", () => {
  assert.deepEqual(ids(eachCopy([file("a", 100, 1), file("b", 100, 3), file("c", 100, 2)])), ["b", "c", "a"]);
});

test("base64 to bytes", () => {
  assert.deepEqual([...bytesOf("AAEC/w==")], [0, 1, 2, 255]);
});
