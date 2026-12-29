// The small parts the list and the Add assets window draw with.

import { el, messageOf } from "../../shared/dom";
import type { IncidentType } from "./data";

const ICONS: Record<string, string[]> = {
  plus: ["M10 4.5v11", "M4.5 10h11"],
  close: ["M5.5 5.5l9 9", "M14.5 5.5l-9 9"],
  search: ["M8.5 3.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z", "M12.2 12.2l4.3 4.3"],
  asset: ["M10 3l6 3.3v7.4L10 17l-6-3.3V6.3z", "M4 6.3l6 3.4 6-3.4", "M10 9.7V17"],
  more: ["M5 10h.01", "M10 10h.01", "M15 10h.01"],
};

export function icon(name: string, cls = "ofs-al-icon"): SVGSVGElement {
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

export function button(cls: string, words: string, onClick: () => void, opts: { icon?: string; label?: string } = {}): HTMLButtonElement {
  const b = el("button", cls);
  b.type = "button";
  if (opts.icon) b.append(icon(opts.icon));
  if (words) b.append(el("span", undefined, words));
  if (opts.label) { b.setAttribute("aria-label", opts.label); if (!words) b.title = opts.label; }
  b.addEventListener("click", (ev) => { ev.stopPropagation(); onClick(); });
  return b;
}

/** A dropdown of incident types; `none` is the text of the empty choice. A type that is no longer active stays selectable while chosen. */
export function typeSelect(types: IncidentType[], value: string, valueName: string, none: string, label: string): HTMLSelectElement {
  const s = el("select", "ofs-al-input");
  s.setAttribute("aria-label", label);
  s.append(new Option(none, ""));
  if (value && !types.some((t) => t.id === value)) s.append(new Option(valueName || "Incident type", value));
  for (const t of types) s.append(new Option(t.name, t.id));
  s.value = value;
  return s;
}

/** An on/off switch with its words beside it. */
export function toggle(words: string, on: boolean, label: string, onChange: (on: boolean) => void): { root: HTMLLabelElement; input: HTMLInputElement } {
  const root = el("label", "ofs-al-toggle"), input = el("input", "ofs-al-check");
  input.type = "checkbox";
  input.checked = on;
  input.setAttribute("aria-label", label);
  input.addEventListener("change", () => onChange(input.checked));
  root.append(input, el("span", undefined, words));
  return { root, input };
}

export const problem = (words: string, e: unknown): string => [words, messageOf(e)].filter(Boolean).join(" ");
