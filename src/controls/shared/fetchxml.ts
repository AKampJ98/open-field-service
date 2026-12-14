// Open Field Service · a small FetchXML reader and writer for the schedule board.
// The board takes its rows from standard views (D37) and adds its own conditions, so it needs to
// read a view's query, drop parts of it and add others. This works on plain objects, so it runs
// the same in the browser and in tests, and never builds XML from strings the user typed without
// escaping them.

export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  /** Text inside the element, such as a <value>. */
  text?: string;
}

const decode = (s: string) => s.replace(/&(lt|gt|quot|apos|amp|#(\d+)|#x([0-9a-f]+));/gi, (_, name: string, dec?: string, hex?: string) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16))
    : ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[name.toLowerCase()]);
export const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Parses FetchXML (or layout XML) into nodes. Comments and the XML declaration are skipped. */
export function parseXml(xml: string): XmlNode {
  const root: XmlNode = { name: "#root", attrs: {}, children: [] };
  const stack: XmlNode[] = [root];
  const tag = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(xml))) {
    const [, closing, name, attrText, selfClosing, text] = m;
    const top = stack[stack.length - 1];
    if (text !== undefined) {
      if (text.trim()) top.text = (top.text ?? "") + decode(text);
      continue;
    }
    if (!name) continue; // comment or declaration
    if (closing) {
      if (top.name !== name) throw new Error(`Unexpected </${name}> in FetchXML`);
      stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of (attrText ?? "").matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decode(a[2] ?? a[3] ?? "");
    const node: XmlNode = { name, attrs, children: [] };
    top.children.push(node);
    if (!selfClosing) stack.push(node);
  }
  if (stack.length !== 1) throw new Error(`Unclosed <${stack[stack.length - 1].name}> in FetchXML`);
  if (root.children.length !== 1) throw new Error("FetchXML must have one root element");
  return root.children[0];
}

export function serializeXml(node: XmlNode): string {
  const attrs = Object.entries(node.attrs).map(([k, v]) => ` ${k}="${escapeXml(v)}"`).join("");
  const inner = node.children.map(serializeXml).join("") + (node.text !== undefined ? escapeXml(node.text) : "");
  return inner ? `<${node.name}${attrs}>${inner}</${node.name}>` : `<${node.name}${attrs} />`;
}

export const el = (name: string, attrs: Record<string, string | number | undefined> = {}, children: XmlNode[] = [], text?: string): XmlNode => ({
  name, attrs: Object.fromEntries(Object.entries(attrs).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])), children, ...(text !== undefined ? { text } : {}),
});

/** The <entity> element of a fetch. */
export function entityOf(fetch: XmlNode): XmlNode {
  const e = fetch.children.find((c) => c.name === "entity");
  if (!e) throw new Error("FetchXML has no <entity>");
  return e;
}

/** A copy without <filter> and <order> elements anywhere (the board card view's filter and sort aren't used, BL15.3). */
export function withoutFiltersAndOrders(node: XmlNode): XmlNode {
  return { ...node, attrs: { ...node.attrs }, children: node.children.filter((c) => c.name !== "filter" && c.name !== "order").map(withoutFiltersAndOrders) };
}

/** A copy without <order> elements anywhere. */
export function withoutOrders(node: XmlNode): XmlNode {
  return { ...node, attrs: { ...node.attrs }, children: node.children.filter((c) => c.name !== "order").map(withoutOrders) };
}

export const condition = (attribute: string, operator: string, value?: string | number | (string | number)[]): XmlNode =>
  Array.isArray(value)
    ? el("condition", { attribute, operator }, value.map((v) => el("value", {}, [], String(v))))
    : el("condition", { attribute, operator, value: value === undefined ? undefined : String(value) });

export const filter = (conditions: XmlNode[], type: "and" | "or" = "and"): XmlNode => el("filter", { type }, conditions);

/** Adds children to the root entity of a fetch (a copy). Several root filters are combined with AND by Dataverse. */
export function addToEntity(fetch: XmlNode, ...nodes: XmlNode[]): XmlNode {
  const copy: XmlNode = { ...fetch, attrs: { ...fetch.attrs }, children: fetch.children.map((c) => c.name === "entity" ? { ...c, children: [...c.children, ...nodes] } : c) };
  return copy;
}

/**
 * Adds conditions to the root entity's filter (a copy), so the query keeps one root filter, as the
 * standard Edit filters panel expects. A root filter of type "or" is kept whole inside a new "and".
 */
export function andIntoRootFilter(fetch: XmlNode, extra: XmlNode[]): XmlNode {
  if (!extra.length) return fetch;
  return { ...fetch, attrs: { ...fetch.attrs }, children: fetch.children.map((c) => {
    if (c.name !== "entity") return c;
    const i = c.children.findIndex((x) => x.name === "filter");
    const children = [...c.children];
    if (i < 0) children.push(el("filter", { type: "and" }, extra));
    else if ((children[i].attrs.type ?? "and") === "and") children[i] = { ...children[i], children: [...children[i].children, ...extra] };
    else children[i] = el("filter", { type: "and" }, [children[i], ...extra]);
    return { ...c, children };
  }) };
}

/** Makes sure the root entity selects these attributes (a copy). */
export function withAttributes(fetch: XmlNode, names: string[]): XmlNode {
  const entity = entityOf(fetch);
  if (entity.children.some((c) => c.name === "all-attributes")) return fetch;
  const have = new Set(entity.children.filter((c) => c.name === "attribute").map((c) => c.attrs.name));
  const missing = names.filter((n) => !have.has(n)).map((name) => el("attribute", { name }));
  return missing.length ? addToEntity(fetch, ...missing) : fetch;
}

/** The cell names of a view's layout XML, in order, such as ["ofs_workorder", "wo.ofs_city"]. */
export function layoutColumns(layoutXml: string): string[] {
  const out: string[] = [];
  const walk = (n: XmlNode) => { if (n.name === "cell" && n.attrs.name) out.push(n.attrs.name); n.children.forEach(walk); };
  walk(parseXml(layoutXml));
  return out;
}

/** Link-entities directly under a node, with their alias. */
export function linkEntities(node: XmlNode): XmlNode[] {
  return node.children.filter((c) => c.name === "link-entity");
}
