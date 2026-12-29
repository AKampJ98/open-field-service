// The small parts the lists and the asset cards draw with.

import { el } from "../../shared/dom";

// Icons drawn as SVG paths (20 × 20).
const ICONS: Record<string, string[]> = {
  check: ["M5 10.5l3.2 3.2L15 7"],
  checklist: ["M6 3.5h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2z", "M7 9.5l1.5 1.5 2.8-2.8", "M7 14h6"],
  chevron: ["M8 5l5 5-5 5"],
  down: ["M5 8l5 5 5-5"],
  plus: ["M10 4.5v11", "M4.5 10h11"],
  minus: ["M4.5 10h11"],
  close: ["M5.5 5.5l9 9", "M14.5 5.5l-9 9"],
  scan: ["M3 6V4.5A1.5 1.5 0 0 1 4.5 3H6", "M14 3h1.5A1.5 1.5 0 0 1 17 4.5V6", "M17 14v1.5a1.5 1.5 0 0 1-1.5 1.5H14", "M6 17H4.5A1.5 1.5 0 0 1 3 15.5V14", "M6.5 7v6", "M9 7v6", "M11.5 7v6", "M13.5 7v6"],
  search: ["M8.5 3.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z", "M12.2 12.2l4.3 4.3"],
  asset: ["M10 3l6 3.3v7.4L10 17l-6-3.3V6.3z", "M4 6.3l6 3.4 6-3.4", "M10 9.7V17"],
  job: ["M4 7h12v9H4z", "M7.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2", "M4 11h12"],
};

export function icon(name: string, cls = "ofs-wol-icon"): SVGSVGElement {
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

/** Makes a text box as high as its text. A hidden tab has no height yet: the stylesheet's one line applies until it is shown. */
export function fit(box: HTMLTextAreaElement): void {
  box.style.height = "auto";
  if (box.scrollHeight) box.style.height = `${box.scrollHeight + 2}px`;
}

export function progressBar(done: number, total: number, label: string): HTMLElement {
  const bar = el("div", "ofs-wol-progress");
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(total));
  bar.setAttribute("aria-valuenow", String(done));
  bar.setAttribute("aria-label", label);
  const fill = el("div", "ofs-wol-progress-fill");
  fill.style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
  bar.append(fill);
  return bar;
}
