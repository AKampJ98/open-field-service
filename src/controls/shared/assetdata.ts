// Reading customer assets and a work order's incidents through the Web API, for the Asset List (D54) and Work Order Lines (D55).

import { FORMATTED, cleanId, text, type Entity } from "./dom";
import type { Asset, IncidentRow } from "./assets";

export type Api = ComponentFramework.WebApi;
export interface Incident extends IncidentRow { name: string; typeId: string; typeName: string; description: string; minutes: number | null; resolved: boolean; location: string }

export const label = (r: Entity, column: string): string => String(r[column + FORMATTED] ?? "");
export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const ASSET_COLUMNS = "ofs_customerassetid,ofs_name,ofs_assettag,_ofs_account_value,_ofs_functionallocation_value,_ofs_parentasset_value";

export async function all(api: Api, table: string, options: string): Promise<Entity[]> {
  const out: Entity[] = [];
  let r = await api.retrieveMultipleRecords(table, options, 500);
  out.push(...r.entities);
  while (r.nextLink) {
    r = await api.retrieveMultipleRecords(table, `?${r.nextLink.split("?")[1]}`, 500);
    out.push(...r.entities);
  }
  return out;
}

export async function byIds(api: Api, table: string, select: string, ids: string[]): Promise<Entity[]> {
  const wanted = [...new Set(ids.filter(Boolean))], out: Entity[] = [];
  for (let i = 0; i < wanted.length; i += 40) {
    out.push(...await all(api, table, `?$select=${select}&$filter=${wanted.slice(i, i + 40).map((id) => `${table}id eq ${id}`).join(" or ")}`));
  }
  return out;
}

export const toAsset = (r: Entity): Asset => ({
  id: cleanId(r.ofs_customerassetid), name: text(r, "ofs_name"), tag: text(r, "ofs_assettag"), location: label(r, "_ofs_functionallocation_value"),
  parent: label(r, "_ofs_parentasset_value"), account: label(r, "_ofs_account_value"), accountId: cleanId(r._ofs_account_value),
});

export async function loadAssets(api: Api, ids: string[]): Promise<Map<string, Asset>> {
  return new Map((await byIds(api, "ofs_customerasset", ASSET_COLUMNS, ids)).map((r) => [cleanId(r.ofs_customerassetid), toAsset(r)]));
}

export async function loadIncidents(api: Api, workOrderId: string): Promise<Incident[]> {
  const rows = await all(api, "ofs_workorderincident", `?$select=ofs_name,_ofs_incidenttype_value,_ofs_customerasset_value,_ofs_functionallocation_value,ofs_isprimary,ofs_description,ofs_estimatedduration,ofs_incidentresolved,createdon&$filter=statecode eq 0 and _ofs_workorder_value eq ${workOrderId}&$orderby=createdon`);
  return rows.map((r) => ({
    id: cleanId(r.ofs_workorderincidentid), assetId: cleanId(r._ofs_customerasset_value), name: text(r, "ofs_name"), typeId: cleanId(r._ofs_incidenttype_value), typeName: label(r, "_ofs_incidenttype_value"),
    description: text(r, "ofs_description"), minutes: num(r.ofs_estimatedduration), primary: r.ofs_isprimary === true, resolved: r.ofs_incidentresolved === true, createdOn: text(r, "createdon"),
    location: label(r, "_ofs_functionallocation_value"),
  }));
}

// The Technician work order form has both lists, each on its own tab: what one changes on an incident, the other reads again.
const CHANGED = "ofs-incidents-changed";
/** `lines`: incidents were added or removed, so the work order's lines change too, new ones a few seconds later (BL03.5). */
export function announceIncidents(workOrderId: string, by: object, lines = false): void {
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: { workOrderId, by, lines } }));
}
/** Calls `run` when another control changed this work order's incidents. Returns how to stop listening. */
export function onIncidentsChanged(by: object, workOrderId: () => string, run: (lines: boolean) => void): () => void {
  const listen = (ev: Event): void => {
    const d = (ev as CustomEvent<{ workOrderId: string; by: object; lines: boolean }>).detail;
    if (d.by !== by && d.workOrderId && d.workOrderId === workOrderId()) run(d.lines);
  };
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}
