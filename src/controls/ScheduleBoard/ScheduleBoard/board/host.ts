// The board's only contact with its surroundings: Dataverse through the Web API with the user's own
// rights (security applies as everywhere else), the standard forms, and the browser's storage.
// Everything else in the board works on plain data.

import { IInputs } from "../generated/ManifestTypes";

export type Row = Record<string, unknown>;
export interface LookupValue { id: string; name: string; entityType: string }
export interface ColumnInfo { label: string; options: { value: number; label: string }[] }
export interface ActionParam { value: unknown; type: "Edm.Guid" | "Edm.DateTimeOffset" | "Edm.Boolean" | "Edm.String" | "Edm.Int32" }

export interface Host {
  readonly userId: string;
  /** 0 = Sunday … 6 = Saturday, from the user's personal settings. */
  readonly firstDayOfWeek: number;
  /** What the page shows: "crews" for the crew planner's own page (BL20.8), otherwise the board. */
  readonly view?: string;
  fetch(entity: string, fetchXml: string): Promise<Row[]>;
  query(entity: string, options: string): Promise<Row[]>;
  retrieve(entity: string, id: string, options: string): Promise<Row>;
  create(entity: string, data: Row): Promise<string>;
  update(entity: string, id: string, data: Row): Promise<void>;
  delete(entity: string, id: string): Promise<void>;
  /** Display names of columns, and option labels of choice columns. */
  columnInfo(entity: string, columns: string[]): Promise<Map<string, ColumnInfo>>;
  /** Opens the standard form of a row in the side pane (or as a dialog where side panes don't exist). */
  openRecord(entity: string, id: string): void;
  /** Opens the standard quick create form with values filled in; resolves with the new row's id, or null when closed. */
  openQuickCreate(entity: string, values: Row): Promise<string | null>;
  /** Calls an unbound Custom API, such as Book Crew (BL20.3), and returns its response. */
  action(name: string, params: Record<string, ActionParam>): Promise<Row>;
  load(key: string): string | null;
  save(key: string, value: string): void;
}

const PANE_ID = "ofsScheduleBoardDetails";

/** The host on a custom page or form, using the PCF context. */
export class PcfHost implements Host {
  constructor(private context: ComponentFramework.Context<IInputs>) {}

  setContext(context: ComponentFramework.Context<IInputs>): void { this.context = context; }

  get userId(): string { return (this.context.userSettings.userId ?? "").replace(/[{}]/g, "").toLowerCase(); }
  get firstDayOfWeek(): number { return this.context.userSettings.dateFormattingInfo?.firstDayOfWeek ?? 1; }
  get view(): string { return this.context.parameters.view?.raw ?? ""; }

  async fetch(entity: string, fetchXml: string): Promise<Row[]> {
    const rows: Row[] = [];
    // Page through results so a large view still loads completely (5,000 rows a page).
    let page = 1;
    let cookie: string | null = null;
    for (;;) {
      const xml: string = page === 1 ? fetchXml : withPage(fetchXml, page, cookie);
      const r = await this.context.webAPI.retrieveMultipleRecords(entity, `?fetchXml=${encodeURIComponent(xml)}`);
      rows.push(...(r.entities as Row[]));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const more = (r as any)["@Microsoft.Dynamics.CRM.morerecords"] ?? (r as any).moreRecords;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pagingCookie = (r as any)["@Microsoft.Dynamics.CRM.fetchxmlpagingcookie"] as string | undefined;
      if (!more || !pagingCookie || page >= 20) break;
      cookie = decodeURIComponent(decodeURIComponent((/pagingcookie="([^"]*)"/.exec(pagingCookie)?.[1]) ?? ""));
      page++;
    }
    return rows;
  }

  async query(entity: string, options: string): Promise<Row[]> {
    const rows: Row[] = [];
    let r = await this.context.webAPI.retrieveMultipleRecords(entity, options);
    rows.push(...(r.entities as Row[]));
    while (r.nextLink) {
      r = await this.context.webAPI.retrieveMultipleRecords(entity, `?${r.nextLink.split("?")[1]}`);
      rows.push(...(r.entities as Row[]));
    }
    return rows;
  }

  async retrieve(entity: string, id: string, options: string): Promise<Row> {
    return (await this.context.webAPI.retrieveRecord(entity, id, options)) as Row;
  }

  async create(entity: string, data: Row): Promise<string> {
    const r = await this.context.webAPI.createRecord(entity, data);
    return r.id.replace(/[{}]/g, "").toLowerCase();
  }

  async update(entity: string, id: string, data: Row): Promise<void> {
    await this.context.webAPI.updateRecord(entity, id, data);
  }

  async delete(entity: string, id: string): Promise<void> {
    await this.context.webAPI.deleteRecord(entity, id);
  }

  async columnInfo(entity: string, columns: string[]): Promise<Map<string, ColumnInfo>> {
    const out = new Map<string, ColumnInfo>();
    // The metadata object differs between hosts: read the label and options wherever they are,
    // and fall back to the form's own metadata API.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const read = (meta: any) => {
      for (const c of columns) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const a: any = meta?.Attributes?.get?.(c) ?? meta?.Attributes?.[c];
        if (!a) continue;
        const label = (a.DisplayName ?? a.attributeDescriptor?.DisplayName ?? a._displayName) as string | undefined;
        const list = a.attributeDescriptor?.OptionSet ?? a.OptionSet;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const raw: any[] = Array.isArray(list) ? list.map((o: any) => ({ value: o.Value, label: o.Label }))
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          : list && typeof list === "object" ? Object.values(list).map((o: any) => ({ value: o.value, label: o.text })) : [];
        const options = raw.map((o) => ({ value: Number(o.value), label: String(o.label) })).filter((o) => Number.isFinite(o.value));
        if (label) out.set(c, { label, options });
      }
    };
    try { read(await this.context.utils.getEntityMetadata(entity, columns)); } catch { /* try the form's API below */ }
    if (columns.some((c) => !out.has(c))) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      try { read(await (window as any).Xrm?.Utility?.getEntityMetadata?.(entity, columns)); } catch { /* labels fall back to column names */ }
    }
    for (const c of columns) if (!out.has(c)) out.set(c, { label: c, options: [] });
    return out;
  }

  openRecord(entity: string, id: string): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const xrm = (window as any).Xrm;
    const page = { pageType: "entityrecord", entityName: entity, entityId: id };
    const panes = xrm?.App?.sidePanes;
    if (panes?.createPane) {
      const existing = panes.getPane?.(PANE_ID);
      const open = existing ? Promise.resolve(existing) : panes.createPane({ paneId: PANE_ID, title: "Details", canClose: true, width: 520 });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      void open.then((pane: any) => { pane.select?.(); return pane.navigate(page); }).catch(() => this.openDialog(page));
      return;
    }
    this.openDialog(page);
  }

  private openDialog(page: Record<string, string>): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const xrm = (window as any).Xrm;
    if (xrm?.Navigation?.navigateTo) { void xrm.Navigation.navigateTo(page, { target: 2, position: 2, width: { value: 40, unit: "%" } }); return; }
    void this.context.navigation.openForm({ entityName: page.entityName, entityId: page.entityId, openInNewWindow: true });
  }

  async openQuickCreate(entity: string, values: Row): Promise<string | null> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r: any = await this.context.navigation.openForm({ entityName: entity, useQuickCreateForm: true }, values as ComponentFramework.Dictionary);
    const saved = r?.savedEntityReference?.[0]?.id as string | undefined;
    return saved ? saved.replace(/[{}]/g, "").toLowerCase() : null;
  }

  async action(name: string, params: Record<string, ActionParam>): Promise<Row> {
    // The Web API on the app's own site, with the user's sign-in. (Xrm.WebApi.online.execute sends Guid
    // parameters as "undefined" from a custom page, so it isn't used.)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const xrm = (window as any).Xrm;
    const base = (xrm?.Utility?.getGlobalContext?.().getClientUrl?.() as string | undefined) ?? window.location.origin;
    const body = Object.fromEntries(Object.entries(params).map(([k, p]) => [k, p.value instanceof Date ? p.value.toISOString() : p.value]));
    const r = await fetch(`${base}/api/data/v9.2/${name}`, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json", "OData-Version": "4.0", "OData-MaxVersion": "4.0" },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    const json = text ? (JSON.parse(text) as Row) : {};
    if (!r.ok) throw new Error((json as { error?: { message?: string } }).error?.message ?? r.statusText);
    return json;
  }

  load(key: string): string | null {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }

  save(key: string, value: string): void {
    try { window.localStorage.setItem(key, value); } catch { /* storage may be blocked; settings then last for this visit */ }
  }
}

/** Sets the page and paging cookie on a fetch for the next page. */
function withPage(fetchXml: string, page: number, cookie: string | null): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return fetchXml.replace(/^<fetch\b([^>]*?)(\s*\/?)>/, (_m, attrs: string, close: string) => {
    const kept = attrs.replace(/\s(page|paging-cookie)="[^"]*"/g, "");
    return `<fetch${kept} page="${page}"${cookie ? ` paging-cookie="${esc(cookie)}"` : ""}${close}>`;
  });
}
