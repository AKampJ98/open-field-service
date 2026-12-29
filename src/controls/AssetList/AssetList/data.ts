// What the Asset List reads and writes, through the Web API, so the list also works offline in the mobile app (D26).

import { cleanId, text, type Entity } from "../../shared/dom";
import { assetFilter, type Asset, type Primary } from "../../shared/assets";
import { ASSET_COLUMNS, all, byIds, label, loadIncidents, num, toAsset, type Api } from "../../shared/assetdata";

export { loadAssets, loadIncidents, type Incident } from "../../shared/assetdata";
export type Kind = "caseAssets" | "incidents";

export interface IncidentType { id: string; name: string; minutes: number | null }
/** The case or work order the list is on. */
export interface Parent { id: string; closed: boolean; accountId: string; accountName: string; typeId: string; typeName: string }
export interface CaseAsset {
  id: string; assetId: string; typeId: string; typeName: string; description: string; add: boolean; createdOn: string;
  incidentId: string; workOrderId: string; workOrderName: string; resolved: boolean;
}

const PAGE = 100;

export async function loadParent(api: Api, kind: Kind, id: string): Promise<Parent> {
  const [table, account, type] = kind === "caseAssets" ? ["ofs_case", "_ofs_account_value", "_ofs_incidenttype_value"] : ["ofs_workorder", "_ofs_serviceaccount_value", "_ofs_primaryincidenttype_value"];
  const r = await api.retrieveRecord(table, id, `?$select=statecode,${account},${type}`);
  return { id, closed: r.statecode !== 0, accountId: cleanId(r[account]), accountName: label(r, account), typeId: cleanId(r[type]), typeName: label(r, type) };
}

export async function loadTypes(api: Api): Promise<IncidentType[]> {
  return (await all(api, "ofs_incidenttype", "?$select=ofs_name,ofs_estimatedduration&$filter=statecode eq 0&$orderby=ofs_name"))
    .map((r) => ({ id: cleanId(r.ofs_incidenttypeid), name: text(r, "ofs_name"), minutes: num(r.ofs_estimatedduration) }));
}

export async function loadCaseAssets(api: Api, caseId: string): Promise<CaseAsset[]> {
  const rows = await all(api, "ofs_caseasset", `?$select=_ofs_customerasset_value,_ofs_incidenttype_value,ofs_description,ofs_addtoworkorder,_ofs_workorderincident_value,createdon&$filter=statecode eq 0 and _ofs_case_value eq ${caseId}&$orderby=createdon`);
  const incidents = new Map((await byIds(api, "ofs_workorderincident", "_ofs_workorder_value,ofs_incidentresolved", rows.map((r) => cleanId(r._ofs_workorderincident_value)))
    .catch(() => [] as Entity[])).map((r) => [cleanId(r.ofs_workorderincidentid), r]));
  return rows.map((r) => {
    const incident = incidents.get(cleanId(r._ofs_workorderincident_value));
    return {
      id: cleanId(r.ofs_caseassetid), assetId: cleanId(r._ofs_customerasset_value), typeId: cleanId(r._ofs_incidenttype_value), typeName: label(r, "_ofs_incidenttype_value"),
      description: text(r, "ofs_description"), add: r.ofs_addtoworkorder === true, createdOn: text(r, "createdon"), incidentId: cleanId(r._ofs_workorderincident_value),
      workOrderId: incident ? cleanId(incident._ofs_workorder_value) : "", workOrderName: incident ? label(incident, "_ofs_workorder_value") : "", resolved: incident?.ofs_incidentresolved === true,
    };
  });
}

/** A work order's primary incident as it is now. */
export async function loadPrimary(api: Api, workOrderId: string): Promise<Primary | null> {
  const r = (await loadIncidents(api, workOrderId)).find((i) => i.primary);
  return r ? { id: r.id, typeId: r.typeId, assetId: r.assetId } : null;
}

/** A page of active assets, by name; `next` reads the following page, when there is one. */
export interface AssetPage { assets: Asset[]; next: (() => Promise<AssetPage>) | null }
export async function searchAssets(api: Api, search: string, accountId: string | null): Promise<AssetPage> {
  const read = async (options: string): Promise<AssetPage> => {
    const r = await api.retrieveMultipleRecords("ofs_customerasset", options, PAGE);
    return { assets: r.entities.map(toAsset), next: r.nextLink ? () => read(`?${r.nextLink.split("?")[1]}`) : null };
  };
  return read(`?$select=${ASSET_COLUMNS}&$filter=${assetFilter(search, accountId)}&$orderby=ofs_name`);
}

/** The minutes an incident of a type adds to the work order: its own, and those of the services it brings (BL04.2). */
export async function addedMinutes(api: Api, type: IncidentType): Promise<{ own: number; services: number }> {
  const services = await all(api, "ofs_incidenttypeservice", `?$select=ofs_duration&$filter=statecode eq 0 and _ofs_incidenttype_value eq ${type.id}`);
  return { own: type.minutes ?? 0, services: services.reduce((s, r) => s + (num(r.ofs_duration) ?? 0), 0) };
}

const bind = (set: string, id: string): string => `/${set}(${id})`;

export function newCaseAsset(parent: Parent, asset: Asset, typeId: string, description: string): Entity {
  return {
    "ofs_Case@odata.bind": bind("ofs_cases", parent.id), "ofs_CustomerAsset@odata.bind": bind("ofs_customerassets", asset.id),
    ...(parent.accountId ? { "ofs_Account@odata.bind": bind("accounts", parent.accountId) } : {}), // as the mapping does on the form (BL22.5)
    ...(typeId ? { "ofs_IncidentType@odata.bind": bind("ofs_incidenttypes", typeId) } : {}), ...(description ? { ofs_description: description } : {}),
    ofs_addtoworkorder: true,
  };
}

export function newIncident(parent: Parent, asset: Asset, typeId: string): Entity {
  return {
    "ofs_WorkOrder@odata.bind": bind("ofs_workorders", parent.id), "ofs_CustomerAsset@odata.bind": bind("ofs_customerassets", asset.id),
    "ofs_IncidentType@odata.bind": bind("ofs_incidenttypes", typeId),
  };
}

export const withAsset = (asset: Asset): Entity => ({ "ofs_CustomerAsset@odata.bind": bind("ofs_customerassets", asset.id) });
export const withType = (typeId: string): Entity => ({ "ofs_IncidentType@odata.bind": typeId ? bind("ofs_incidenttypes", typeId) : null });
