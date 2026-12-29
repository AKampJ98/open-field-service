// Small DOM helpers for the board. Text always goes in as text, never as HTML.

type Child = Node | string | null | undefined | false;
interface Props {
  cls?: string;
  text?: string;
  title?: string;
  attrs?: Record<string, string>;
  style?: Partial<CSSStyleDeclaration>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (ev: HTMLElementEventMap[K]) => void }>;
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.cls) e.className = props.cls;
  if (props.text !== undefined) e.textContent = props.text;
  if (props.title) e.title = props.title;
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) e.setAttribute(k, v);
  if (props.style) Object.assign(e.style, props.style);
  if (props.on) for (const [k, fn] of Object.entries(props.on)) e.addEventListener(k, fn as EventListener);
  for (const c of children) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}

export function button(text: string, onClick: () => void, opts: { title?: string; cls?: string; disabled?: boolean; pressed?: boolean } = {}): HTMLButtonElement {
  const b = h("button", { cls: `ofs-sb-btn${opts.cls ? " " + opts.cls : ""}`, text, title: opts.title, attrs: { type: "button" } });
  if (opts.title) b.setAttribute("aria-label", opts.title);
  if (opts.pressed !== undefined) b.setAttribute("aria-pressed", String(opts.pressed));
  b.disabled = !!opts.disabled;
  b.addEventListener("click", onClick);
  return b;
}

export function select<T extends string | number>(label: string, options: { value: T; label: string }[], value: T | null, onChange: (v: T) => void, cls = ""): HTMLSelectElement {
  const s = h("select", { cls: `ofs-sb-select ${cls}`, attrs: { "aria-label": label }, title: label });
  for (const o of options) {
    const opt = h("option", { text: o.label });
    opt.value = String(o.value);
    if (o.value === value) opt.selected = true;
    s.append(opt);
  }
  s.addEventListener("change", () => {
    const found = options.find((o) => String(o.value) === s.value);
    if (found) onChange(found.value);
  });
  return s;
}

/** A button that opens a list of checkboxes, for choosing several categories or characteristics. */
export function multiSelect(label: string, options: { id: string; name: string }[], chosen: string[], onChange: (ids: string[]) => void, buttonText?: string): HTMLElement {
  const wrap = h("div", { cls: "ofs-sb-multi" });
  const summary = () => buttonText ?? (chosen.length ? `${label}: ${chosen.length}` : label);
  const toggle = h("button", { cls: `ofs-sb-btn${chosen.length ? " ofs-sb-active" : ""}`, text: `${summary()} ▾`, attrs: { type: "button", "aria-haspopup": "listbox", "aria-label": label } });
  const list = h("div", { cls: "ofs-sb-multi-list", attrs: { role: "listbox", "aria-multiselectable": "true" } });
  list.hidden = true;
  const current = new Set(chosen);
  if (!options.length) list.append(h("div", { cls: "ofs-sb-muted", text: "None defined" }));
  for (const o of options) {
    const box = h("input", { attrs: { type: "checkbox" } });
    box.checked = current.has(o.id);
    box.addEventListener("change", () => { if (box.checked) current.add(o.id); else current.delete(o.id); });
    list.append(h("label", { cls: "ofs-sb-multi-item" }, box, o.name));
  }
  const close = (apply: boolean) => {
    if (list.hidden) return;
    list.hidden = true;
    document.removeEventListener("pointerdown", outside, true);
    if (apply) {
      const ids = options.map((o) => o.id).filter((id) => current.has(id));
      if (ids.join() !== chosen.join()) onChange(ids);
    }
  };
  const outside = (ev: Event) => { if (!wrap.contains(ev.target as Node)) close(true); };
  toggle.addEventListener("click", () => {
    if (list.hidden) { list.hidden = false; document.addEventListener("pointerdown", outside, true); } else close(true);
  });
  list.addEventListener("keydown", (ev) => { if (ev.key === "Escape") close(false); });
  wrap.append(toggle, list);
  return wrap;
}

/** Opens a small modal dialog; resolves with the value of `read` when OK is pressed, or null. `read` can throw to say what's wrong. */
export function dialog<T>(root: HTMLElement, title: string, body: HTMLElement, read: () => T | null, okText = "OK", danger = false): Promise<T | null> {
  return new Promise((resolve) => {
    const backdrop = h("div", { cls: "ofs-sb-backdrop" });
    const error = h("div", { cls: "ofs-sb-error" });
    const done = (v: T | null) => { backdrop.remove(); resolve(v); };
    const ok = button(okText, () => {
      let v: T | null;
      try { v = read(); } catch (e) { error.textContent = (e as Error).message; return; }
      if (v === null) { error.textContent = "Check the values."; return; }
      done(v);
    }, { cls: danger ? "ofs-sb-dangerbtn" : "ofs-sb-primary" });
    const box = h("div", { cls: "ofs-sb-dialog", attrs: { role: "dialog", "aria-modal": "true", "aria-label": title } },
      h("div", { cls: "ofs-sb-dialog-title", text: title }), body, error, h("div", { cls: "ofs-sb-dialog-buttons" }, ok, button("Cancel", () => done(null))));
    backdrop.append(box);
    backdrop.addEventListener("keydown", (ev) => { if (ev.key === "Escape") done(null); if (ev.key === "Enter" && (ev.target as HTMLElement).tagName !== "SELECT") ok.click(); });
    root.append(backdrop);
    (box.querySelector<HTMLElement>("[data-autofocus]") ?? box.querySelector<HTMLElement>("input,select,button"))?.focus();
  });
}

/** A readable text colour on a background colour. */
export function textOn(hex: string | null): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.6 ? "#242424" : "#ffffff";
}

// Line icons on a 16 × 16 grid, drawn in the text colour.
const ICONS = {
  left: "M10 3.5 5.5 8l4.5 4.5",
  right: "M6 3.5 10.5 8 6 12.5",
  down: "M3.5 6 8 10.5 12.5 6",
  up: "M3.5 10 8 5.5 12.5 10",
  calendar: "M2.75 4.25h10.5v9H2.75z M2.75 7h10.5 M5.5 2.5v3 M10.5 2.5v3",
  undo: "M5.5 3.5 2.5 6.5l3 3 M2.5 6.5h7a3.5 3.5 0 0 1 0 7H8",
  refresh: "M13.25 8A5.25 5.25 0 1 1 11.7 4.3 M12.25 1.75v3h-3",
  filter: "M2.25 3.25h11.5L9.25 8.6v4l-2.5 1.15V8.6z",
  clock: "M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11z M8 5v3.25l2.1 1.35",
  info: "M8 2.25a5.75 5.75 0 1 0 0 11.5a5.75 5.75 0 1 0 0-11.5z M8 7.25v4 M8 4.85v.05",
  search: "M7 2.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9z M10.3 10.3 13.5 13.5",
  collapse: "M8 2.5v11 M1.75 8h4 M4 6l2 2-2 2 M14.25 8h-4 M12 6l-2 2 2 2",
  person: "M8 2.5a2.75 2.75 0 1 0 0 5.5a2.75 2.75 0 1 0 0-5.5z M2.75 13.5c.6-2.6 2.6-4 5.25-4s4.65 1.4 5.25 4",
} as const;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "ofs-sb-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

/** A button with an icon, and text when given. The label is what screen readers and the tooltip say. */
export function iconButton(name: IconName, label: string, onClick: () => void, opts: { text?: string; cls?: string; disabled?: boolean; pressed?: boolean } = {}): HTMLButtonElement {
  const b = button("", onClick, { title: label, cls: `ofs-sb-ibtn${opts.text ? " ofs-sb-ibtn-text" : ""}${opts.cls ? " " + opts.cls : ""}`, disabled: opts.disabled, pressed: opts.pressed });
  b.append(icon(name));
  if (opts.text) b.append(h("span", { text: opts.text }));
  return b;
}
