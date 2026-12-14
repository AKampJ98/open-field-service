// Stable ids for the elements of a form: tabs, sections, cells, controls, the header, script
// libraries and event handlers.
//
// A company's change to one of our managed forms is stored against these ids, such as "a row added
// to section X". If a release gives section X another id, the upgrade drops the company's change
// (found in the upgrade test of 10 December 2026). So an element keeps its id from release to
// release: ui/deploy-forms.mjs reuses the id the element has on the form already, by a key that
// doesn't depend on the id, and an element that is new gets an id computed from its key, never a
// random one. tests/form-ids.mjs checks before a release that no id changed.

import { createHash } from "node:crypto";

const attr = (attrs, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];

/** An id made from text: the same text always gives the same id, written as Dataverse writes ids. */
export function stableId(text) {
  const h = createHash("sha1").update(text).digest("hex");
  // Shaped like a version 5 UUID (name-based, SHA-1).
  return `{${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}}`;
}

/**
 * The ids in FormXml, by key:
 *   tab:<name>, section:<name> (section:<name>#2 for a second one of that name),
 *   cell:<control id> and control:<control id> for the control's uniqueid, with header: in front
 *   for the header's cells, header, library:<name>, handler:<event>:<column>:<library>:<function>.
 */
export function formIds(xml) {
  const ids = new Map();
  const put = (key, id) => { if (id && !ids.has(key)) ids.set(key, id); };
  const header = /<header\b[\s\S]*?<\/header>/.exec(xml)?.[0] ?? "";
  const body = header ? xml.replace(header, "") : xml;
  for (const m of xml.matchAll(/<tab\b([^>]*)>/g)) put(`tab:${attr(m[1], "name")}`, attr(m[1], "id"));
  const seen = new Map();
  for (const m of xml.matchAll(/<section\b([^>]*)>/g)) {
    const name = attr(m[1], "name");
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    put(`section:${name}${n > 1 ? `#${n}` : ""}`, attr(m[1], "id"));
  }
  for (const [part, prefix] of [[body, ""], [header, "header:"]]) {
    // A cell and the first control inside it, never reaching into the next cell.
    for (const m of part.matchAll(/<cell\b([^>]*)>(?:(?!<cell\b|<\/cell>)[\s\S])*?<control\b([^>]*)>/g)) {
      const control = attr(m[2], "id");
      if (!control) continue;
      put(`${prefix}cell:${control}`, attr(m[1], "id"));
      put(`${prefix}control:${control}`, attr(m[2], "uniqueid"));
    }
  }
  if (header) put("header", attr(/<header\b([^>]*)>/.exec(header)[1], "id"));
  for (const m of xml.matchAll(/<Library\b([^>]*?)\/?>/g)) put(`library:${attr(m[1], "name")}`, attr(m[1], "libraryUniqueId"));
  for (const e of xml.matchAll(/<event\b([^>]*)>([\s\S]*?)<\/event>/g)) {
    const event = `${attr(e[1], "name")}:${attr(e[1], "attribute") ?? ""}`;
    for (const h of e[2].matchAll(/<Handler\b([^>]*?)\/?>/g)) put(`handler:${event}:${attr(h[1], "libraryName")}:${attr(h[1], "functionName")}`, attr(h[1], "handlerUniqueId"));
  }
  return ids;
}

/**
 * A function giving the id for a key: the one on the form as it is (`currentXml`), or else one made
 * from `seed` and the key, so a new element gets the same id however often the script runs.
 */
export function idKeeper(currentXml, seed) {
  const current = formIds(currentXml ?? "");
  return (key) => current.get(key) ?? stableId(`${seed}|${key}`);
}

/** Keys found in both forms whose ids differ: what an upgrade would lose a company's changes on. */
export function changedIds(beforeXml, afterXml) {
  const before = formIds(beforeXml);
  const after = formIds(afterXml);
  return [...before].filter(([key, id]) => after.has(key) && after.get(key).toLowerCase() !== id.toLowerCase()).map(([key, id]) => ({ key, before: id, after: after.get(key) }));
}
