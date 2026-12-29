// Small pieces that the email and file controls draw with (D53): elements, icons and buttons, and reading a Web API row.

export type Entity = ComponentFramework.WebApi.Entity;
/** What the shared parts need of a control's context. */
export type Host = Pick<ComponentFramework.Context<unknown>, "webAPI" | "formatting" | "navigation" | "userSettings" | "utils">;

export const FORMATTED = "@OData.Community.Display.V1.FormattedValue";
export const LOGICAL_NAME = "@Microsoft.Dynamics.CRM.lookuplogicalname";

const ICONS: Record<string, string[]> = {
  refresh: ["M16 10a6 6 0 1 1-1.8-4.3", "M16.2 3v3.2H13"],
  download: ["M10 3.5v9", "M6.5 9l3.5 3.5L13.5 9", "M4 16.5h12"],
  close: ["M5.5 5.5l9 9", "M14.5 5.5l-9 9"],
  previous: ["M12 5l-5 5 5 5"],
  next: ["M8 5l5 5-5 5"],
  mail: ["M3 5.5h14v9H3z", "M3 6l7 5 7-5"],
  note: ["M5 3.5h10v13H5z", "M7.5 7.5h5", "M7.5 10h5", "M7.5 12.5h3"],
  reply: ["M8 5l-5 4.5L8 14", "M3.3 9.5H11c3.6 0 5.5 2 5.5 5.5"],
  replyAll: ["M6.5 5.5L2 9.5l4.5 4", "M10.5 5.5L6 9.5l4.5 4", "M6.3 9.5H12c3.4 0 5.5 1.9 5.5 5.5"],
  forward: ["M12 5l5 4.5-5 4.5", "M16.7 9.5H9c-3.6 0-5.5 2-5.5 5.5"],
  add: ["M10 4v12", "M4 10h12"],
  attachment: ["M14.5 9.2l-5 5a2.9 2.9 0 0 1-4.1-4.1l5.7-5.7a1.9 1.9 0 0 1 2.7 2.7L8.2 12.7a.9.9 0 0 1-1.3-1.3l4.6-4.6"],
  incoming: ["M14.5 5.5l-8 8", "M6.5 7.5v6h6"],
  outgoing: ["M5.5 14.5l8-8", "M7.5 6.5h6v6"],
  open: ["M9 4H4v12h12v-5", "M11.5 3.5h5v5", "M16.3 3.7L9.5 10.5"],
  person: ["M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M4.5 16.5c0-3 2.4-4.5 5.5-4.5s5.5 1.5 5.5 4.5"],
  unread: ["M3 5.5h14v9H3z", "M3 6l7 5 7-5", "M15.5 3.2a1.6 1.6 0 1 0 .01 0z"],
  more: ["M5 10h.01", "M10 10h.01", "M15 10h.01"],
};

export function icon(name: string, cls = "ofs-icon"): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", cls);
  for (const d of ICONS[name]) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, words?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (words !== undefined) e.textContent = words;
  return e;
}

/** A button with an icon; with "words" they show beside it, otherwise the label is its tooltip only. */
export function button(cls: string, label: string, name: string, onClick: () => void, words?: string): HTMLButtonElement {
  const b = el("button", cls);
  b.type = "button";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.appendChild(icon(name));
  if (words) b.appendChild(el("span", undefined, words));
  b.addEventListener("click", onClick);
  return b;
}

export const cleanId = (id: unknown): string => String(id ?? "").replace(/[{}]/g, "").toLowerCase();
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const text = (row: Entity, column: string): string => (row[column] === null || row[column] === undefined ? "" : String(row[column]));
export const messageOf = (error: unknown): string => (error as { message?: string })?.message ?? "";

/** A date in a list: the time today, the day and time this week, otherwise the date. In the user's own format and time zone. */
export function listDate(host: Host, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = host.formatting.formatDateShort(d), time = host.formatting.formatDateShort(d, true).slice(day.length).replace(/^[,\s]+/, "");
  if (day === host.formatting.formatDateShort(new Date())) return time;
  const names = host.userSettings.dateFormattingInfo.abbreviatedDayNames;
  return Date.now() - d.getTime() < 6 * 86400000 && names?.length === 7 ? `${names[d.getDay()]} ${time}` : day;
}

/** The model-driven app's own client API: only it opens a record as a dialog. Missing in the test harness. */
export function appNavigation(): { navigateTo?: (page: object, options: object) => Promise<unknown> } | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (window as any).Xrm?.Navigation;
}

/** Keeps Tab inside an open overlay. */
export function keepFocus(e: KeyboardEvent, overlay: HTMLElement): void {
  const all = Array.from(overlay.querySelectorAll<HTMLElement>("button, a[href]"));
  if (!all.length) return;
  const first = all[0], last = all[all.length - 1];
  if (!overlay.contains(document.activeElement) || (e.shiftKey ? document.activeElement === first : document.activeElement === last)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}
