// The logic behind Work Order Lines' cards (D55): a job with several incidents shows its service tasks, products and
// services under the asset they belong to. Kept apart from the drawing so it can be tested.

import { byAsset, type IncidentRow } from "./assets";

/** What places a line: the incident it came from and its customer asset, either of them empty. */
export interface PlacedLine { incidentId: string; assetId: string }
export interface Card<I> {
  key: string;
  /** Empty for an incident without an asset, and for the last card. */
  assetId: string;
  /** Empty for an asset that only lines name, and for the last card. */
  incidents: I[];
}
/** The last card: lines that belong to no asset. */
export const LOOSE = "loose";

/** Cards are for jobs with several incidents; with one, the lists show as they always did. */
export const usesCards = (incidents: unknown[]): boolean => incidents.length > 1;

/**
 * The cards: one per asset, the primary incident's first and then as they were added; one per incident without an asset;
 * one per asset that only a line names; and last the lines without an asset.
 */
export function planCards<I extends IncidentRow>(incidents: I[], lines: PlacedLine[]): Card<I>[] {
  const cards: Card<I>[] = [];
  for (const g of byAsset(incidents)) {
    if (g.assetId) cards.push({ key: g.assetId, assetId: g.assetId, incidents: g.rows });
    else cards.push(...g.rows.map((i) => ({ key: i.id, assetId: "", incidents: [i] })));
  }
  const known = new Set(incidents.map((i) => i.id));
  for (const l of lines) {
    if (l.assetId && !known.has(l.incidentId) && !cards.some((c) => c.assetId === l.assetId)) cards.push({ key: l.assetId, assetId: l.assetId, incidents: [] });
  }
  return [...cards, { key: LOOSE, assetId: "", incidents: [] }];
}

/** Whether a line belongs to a card, under one of its incidents or, with "", beside them. The line's incident comes before its asset. */
export function belongs<I extends IncidentRow>(line: PlacedLine, card: Card<I>, incidentId: string, incidents: I[]): boolean {
  if (incidents.some((i) => i.id === line.incidentId)) return line.incidentId === incidentId;
  if (incidentId) return false;
  return line.assetId ? card.assetId === line.assetId : card.key === LOOSE;
}

export interface Count { done: number; total: number }
export const count = (lines: { done: boolean }[]): Count => ({ done: lines.filter((l) => l.done).length, total: lines.length });

const isResolved = (incidents: { resolved: boolean }[]): boolean => incidents.length > 0 && incidents.every((i) => i.resolved);

/** A card's progress: its tasks, or its products and services when it has no tasks, and whether its incidents are resolved. */
export function cardText(tasks: Count, used: Count, incidents: { resolved: boolean }[]): string {
  const work = tasks.total ? `${tasks.done} of ${tasks.total} ${tasks.total === 1 ? "task" : "tasks"} done` : used.total ? `${used.done} of ${used.total} used` : "";
  const resolved = incidents.filter((i) => i.resolved).length;
  const state = isResolved(incidents) ? "Resolved" : resolved ? `${resolved} of ${incidents.length} incidents resolved` : "";
  return [work, state].filter(Boolean).join(" · ");
}

/** The line above the cards: "4 assets", "1 of 4 resolved". It counts incidents instead when one of them has no asset. */
export function overview<I extends IncidentRow & { resolved: boolean }>(cards: Card<I>[]): { title: string; text: string; done: number; total: number } {
  const own = cards.filter((c) => c.incidents.length);
  const assets = own.every((c) => c.assetId);
  const parts = assets ? own.map((c) => isResolved(c.incidents)) : own.flatMap((c) => c.incidents.map((i) => i.resolved));
  const done = parts.filter(Boolean).length, total = parts.length;
  return { title: assets ? `${total} ${total === 1 ? "asset" : "assets"}` : `${total} incidents`, text: `${done} of ${total} resolved`, done, total };
}

/** The card that is open to start with: the first that isn't resolved; none when all are. */
export const firstOpen = <I extends { resolved: boolean }>(cards: Card<I>[]): string => cards.find((c) => c.incidents.length && !isResolved(c.incidents))?.key ?? "";
export const cardResolved = <I extends { resolved: boolean }>(card: Card<I>): boolean => isResolved(card.incidents);
