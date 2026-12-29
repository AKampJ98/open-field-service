// The logic behind the Asset List control (D54): a case's assets and a work order's incidents by asset.
// Kept apart from the drawing so it can be tested.

export interface Asset { id: string; name: string; tag: string; location: string; parent: string; account: string; accountId: string }

/** The line under an asset's name: its tag, where it is, what it is part of and, with `account`, whose it is. */
export function assetLine(a: Pick<Asset, "tag" | "location" | "parent" | "account">, account = false): string {
  return [a.tag, a.location, a.parent ? `part of ${a.parent}` : "", account ? a.account : ""].filter(Boolean).join(" · ");
}

export interface IncidentRow { id: string; assetId: string; primary: boolean; createdOn: string }
export interface Group<T> { assetId: string; rows: T[] }

/** Incidents by asset: the primary incident's asset first, then in the order they were added; those without an asset last. */
export function byAsset<T extends IncidentRow>(rows: T[]): Group<T>[] {
  const sorted = [...rows].sort((a, b) => a.createdOn.localeCompare(b.createdOn));
  const groups = new Map<string, Group<T>>();
  for (const r of sorted) {
    const g = groups.get(r.assetId) ?? { assetId: r.assetId, rows: [] };
    g.rows.push(r);
    groups.set(r.assetId, g);
  }
  const rank = (g: Group<T>) => (!g.assetId ? 2 : g.rows.some((r) => r.primary) ? 0 : 1);
  // The primary incident first within its asset too.
  for (const g of groups.values()) g.rows.sort((a, b) => Number(b.primary) - Number(a.primary) || a.createdOn.localeCompare(b.createdOn));
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
}

export interface Primary { id: string; typeId: string; assetId: string }

/**
 * What adding assets to a work order does (BL03.16): one incident per asset, except that a primary incident of the same
 * type without an asset gets the first one, as when a case becomes a work order (BL22.6).
 */
export function planIncidents<T>(chosen: T[], typeId: string, primary: Primary | null): { onPrimary: T | null; create: T[] } {
  if (!chosen.length) return { onPrimary: null, create: [] };
  const fits = !!primary && !primary.assetId && primary.typeId === typeId;
  return fits ? { onPrimary: chosen[0], create: chosen.slice(1) } : { onPrimary: null, create: [...chosen] };
}

/** Text for an OData string: quotes doubled, and encoded for the address. */
export const odataText = (s: string): string => encodeURIComponent(s.trim().replace(/'/g, "''"));

/** The filter that finds active assets by name or tag, for one account or all; every word must be in one of them. */
export function assetFilter(search: string, accountId: string | null): string {
  const words = search.trim().split(/\s+/).filter(Boolean);
  return ["statecode eq 0", accountId ? `_ofs_account_value eq ${accountId}` : "",
    ...words.map((w) => `(contains(ofs_name,'${odataText(w)}') or contains(ofs_assettag,'${odataText(w)}'))`)].filter(Boolean).join(" and ");
}
