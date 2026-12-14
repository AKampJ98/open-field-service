// Open Field Service · the inspection PDF (BL17.9).
// Lays out an inspection's answers on A4 pages with pdf-lib: a header with the work order's
// details, then each page's questions and answers, table rows as numbered blocks, photos, and a
// footer with page numbers. Made on the device, so it works offline. The standard font Helvetica
// covers Western European languages; characters it lacks are shown as "?".

import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

export interface PdfImage { name: string; bytes: Uint8Array; type: "jpg" | "png" }

export interface PdfItem {
  /** The question, or a table row's label. */
  title: string;
  /** The answer as text; null shows "Not answered". */
  answer: string | null;
  /** 1 for a table row's cells. */
  indent?: number;
  /** A table row's own heading line, without an answer. */
  isRowHeading?: boolean;
  images?: PdfImage[];
}

export interface PdfSection { title: string; items: PdfItem[] }

export interface PdfDocumentInfo {
  title: string;
  subtitle?: string;
  /** Label and value pairs in the header block. */
  fields: [string, string][];
  /** The footer's left text, such as the work order number and template. */
  footer: string;
  notAnswered: string;
  pageOf: (page: number, pages: number) => string;
}

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 50;
const TOP = 56;
const BOTTOM = 60;
const WIDTH = A4[0] - 2 * MARGIN;
const INK = rgb(0.14, 0.14, 0.14);
const MUTED = rgb(0.38, 0.38, 0.38);
const LINE = rgb(0.82, 0.82, 0.82);
const IMAGE_MAX_HEIGHT = 300;

export async function makePdf(info: PdfDocumentInfo, sections: PdfSection[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(info.title);
  doc.setCreator("Open Field Service");
  doc.setProducer("Open Field Service (pdf-lib)");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const known = new Set(regular.getCharacterSet());

  /** Text the font can draw: unsupported characters become "?", tabs spaces. */
  const clean = (s: string) => Array.from(s.replace(/\t/g, "    ").replace(/\r\n?/g, "\n"))
    .map((ch) => (ch === "\n" || known.has(ch.codePointAt(0) ?? 0) ? ch : "?")).join("");

  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - TOP;
  const newPage = () => { page = doc.addPage(A4); y = A4[1] - TOP; };
  const ensure = (h: number) => { if (y - h < BOTTOM) newPage(); };

  /** Lines of at most width, broken at spaces, and inside words that are too long. */
  const wrap = (text: string, font: PDFFont, size: number, width: number): string[] => {
    const out: string[] = [];
    for (const paragraph of clean(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/ +/)) {
        const tryLine = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(tryLine, size) <= width) { line = tryLine; continue; }
        if (line) out.push(line);
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > width) {
          let n = rest.length;
          while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
          out.push(rest.slice(0, n));
          rest = rest.slice(n);
        }
        line = rest;
      }
      out.push(line);
    }
    return out;
  };

  const text = (s: string, font: PDFFont, size: number, x: number, width: number, color = INK, gap = 2) => {
    const lineHeight = size * 1.25;
    for (const l of wrap(s, font, size, width)) {
      ensure(lineHeight);
      page.drawText(l, { x, y: y - size, size, font, color });
      y -= lineHeight;
    }
    y -= gap;
  };

  // Header
  text(info.title, bold, 17, MARGIN, WIDTH, INK, 2);
  if (info.subtitle) text(info.subtitle, regular, 11, MARGIN, WIDTH, MUTED, 8);
  const labelWidth = 120;
  for (const [label, value] of info.fields) {
    if (!value) continue;
    const startY = y;
    text(label, regular, 9, MARGIN, labelWidth - 8, MUTED, 0);
    const afterLabel = y;
    y = startY;
    text(value, regular, 10, MARGIN + labelWidth, WIDTH - labelWidth, INK, 0);
    y = Math.min(y, afterLabel) - 3;
  }
  y -= 6;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + WIDTH, y }, thickness: 0.8, color: LINE });
  y -= 14;

  for (const section of sections) {
    // A page's heading stays with at least its first question.
    ensure(90);
    text(section.title, bold, 13, MARGIN, WIDTH, INK, 6);
    for (const item of section.items) {
      const x = MARGIN + (item.indent ?? 0) * 14;
      const w = WIDTH - (x - MARGIN);
      ensure(28);
      if (item.isRowHeading) { text(item.title, bold, 10, x, w, INK, 3); continue; }
      text(item.title, bold, 9.5, x, w, MUTED, 1);
      if (item.answer === null) text(info.notAnswered, italic, 10, x, w, MUTED, 6);
      else text(item.answer, regular, 10, x, w, INK, 6);
      for (const image of item.images ?? []) {
        try {
          const embedded = image.type === "png" ? await doc.embedPng(image.bytes) : await doc.embedJpg(image.bytes);
          const scale = Math.min(1, w / embedded.width, IMAGE_MAX_HEIGHT / embedded.height);
          const iw = embedded.width * scale, ih = embedded.height * scale;
          ensure(ih + 8);
          page.drawImage(embedded, { x, y: y - ih, width: iw, height: ih });
          y -= ih + 8;
        } catch {
          text(image.name, italic, 9, x, w, MUTED, 4);
        }
      }
    }
    y -= 6;
  }

  // Footers
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const footer = clean(info.footer);
    const right = clean(info.pageOf(i + 1, pages.length));
    p.drawText(footer.length > 110 ? footer.slice(0, 109) + "…" : footer, { x: MARGIN, y: 30, size: 8, font: regular, color: MUTED });
    p.drawText(right, { x: A4[0] - MARGIN - regular.widthOfTextAtSize(right, 8), y: 30, size: 8, font: regular, color: MUTED });
  });
  return doc.save();
}
