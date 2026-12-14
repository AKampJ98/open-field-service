// Reading and writing the board's rows. Every read is limited to what the board shows: the chosen
// views, the visible resources and the visible dates (schedule-board.md, "Size and performance").

import type { Host, Row } from "./host";
import type { Membership } from "../../../shared/crews";
import { LEADER } from "../../../shared/crews";
import type { Assignment, Closure, DateKey, Interval, ResourceData, Template, TimeOff } from "../../../shared/availability";
import {
  bookingFetch, cardColumns, cardValue, requirementFetch, resourceFetch, PRIORITY_ALIAS,
  type BoardBooking, type BoardRequirement, type BoardResource, type BookingStatus, type Preference, type QuickFilters,
} from "../../../shared/board";

const PREFIX = 583120000;
const FMT = "@OData.Community.Display.V1.FormattedValue";
const CHUNK = 150;

export interface ViewInfo { id: string; name: string; personal: boolean; isDefault: boolean; fetchXml: string; layoutXml: string }
export interface NamedId { id: string; name: string }
export interface CardView { fetchXml: string; columns: { name: string; alias: string | null; column: string; table: string; label: string }[] }

const str = (v: unknown) => (v == null ? "" : String(v));
const fmt = (r: Row, key: string) => str(r[key + FMT] ?? r[key]);
const guid = (v: unknown) => (v ? String(v).replace(/[{}]/g, "").toLowerCase() : null);
const chunks = <T>(list: T[], size = CHUNK): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const anyOf = (column: string, ids: string[]) => ids.map((id) => `${column} eq ${id}`).join(" or ");

/** Runs `read` on each part, up to four at a time, and returns the results in order. */
async function eachPart<T, R>(parts: T[][], read: (part: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[][] = new Array(parts.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, parts.length) }, async () => {
    while (next < parts.length) { const i = next++; out[i] = await read(parts[i]); }
  }));
  return out.flat();
}
const isoDate = (v: unknown) => (v ? String(v).slice(0, 10) : null);

export class BoardData {
  constructor(private host: Host) {}

  // ---------- Reference data ----------

  async statuses(): Promise<Map<string, BookingStatus>> {
    const rows = await this.host.query("ofs_bookingstatus", "?$select=ofs_name,ofs_statuscolor,ofs_status,ofs_fieldservicestatus&$filter=statecode eq 0&$orderby=ofs_name");
    return new Map(rows.map((r) => [String(r.ofs_bookingstatusid), {
      id: String(r.ofs_bookingstatusid), name: str(r.ofs_name), color: (r.ofs_statuscolor as string) || null,
      status: (r.ofs_status as number) ?? null, fieldServiceStatus: (r.ofs_fieldservicestatus as number) ?? null,
    }]));
  }

  /** System views and the user's own and shared personal views of a table (BL15.2, BL15.4, BL15.13). */
  async views(table: string): Promise<ViewInfo[]> {
    const [sys, mine] = await Promise.all([
      this.host.query("savedquery", `?$select=name,isdefault,fetchxml,layoutxml&$filter=returnedtypecode eq '${table}' and querytype eq 0 and statecode eq 0&$orderby=name`),
      this.host.query("userquery", `?$select=name,fetchxml,layoutxml&$filter=returnedtypecode eq '${table}' and querytype eq 0 and statecode eq 0&$orderby=name`).catch(() => [] as Row[]),
    ]);
    return [
      ...sys.map((r) => ({ id: String(r.savedqueryid), name: str(r.name), personal: false, isDefault: r.isdefault === true, fetchXml: str(r.fetchxml), layoutXml: str(r.layoutxml) })),
      ...mine.map((r) => ({ id: String(r.userqueryid), name: str(r.name), personal: true, isDefault: false, fetchXml: str(r.fetchxml), layoutXml: str(r.layoutxml) })),
    ];
  }

  /** BL15.3: the Schedule board card view and the labels of its columns. */
  async cardView(): Promise<CardView> {
    const rows = await this.host.query("savedquery", "?$select=fetchxml,layoutxml&$filter=returnedtypecode eq 'ofs_bookableresourcebooking' and name eq 'Schedule board card' and statecode eq 0");
    const fallbackFetch = `<fetch><entity name="ofs_bookableresourcebooking"><attribute name="ofs_name" /></entity></fetch>`;
    const fetchXml = rows[0] ? str(rows[0].fetchxml) : fallbackFetch;
    const layoutXml = rows[0] ? str(rows[0].layoutxml) : `<grid><row><cell name="ofs_name" /></row></grid>`;
    const cols = cardColumns(layoutXml, fetchXml);
    const byTable = new Map<string, string[]>();
    for (const c of cols) if (c.table) byTable.set(c.table, [...(byTable.get(c.table) ?? []), c.column]);
    const labels = new Map<string, string>();
    for (const [table, columns] of byTable) {
      const info = await this.host.columnInfo(table, columns);
      for (const c of columns) labels.set(`${table}.${c}`, info.get(c)?.label ?? c);
    }
    return { fetchXml, columns: cols.map((c) => ({ ...c, label: labels.get(`${c.table}.${c.column}`) ?? c.column })) };
  }

  async categories(): Promise<NamedId[]> {
    const rows = await this.host.query("ofs_bookableresourcecategory", "?$select=ofs_name&$filter=statecode eq 0&$orderby=ofs_name");
    return rows.map((r) => ({ id: String(r.ofs_bookableresourcecategoryid), name: str(r.ofs_name) }));
  }

  async characteristics(): Promise<NamedId[]> {
    const rows = await this.host.query("ofs_characteristic", "?$select=ofs_name&$filter=statecode eq 0&$orderby=ofs_name");
    return rows.map((r) => ({ id: String(r.ofs_characteristicid), name: str(r.ofs_name) }));
  }

  async resourceTypes(): Promise<{ value: number; label: string }[]> {
    const info = await this.host.columnInfo("ofs_bookableresource", ["ofs_resourcetype"]);
    return info.get("ofs_resourcetype")?.options ?? [];
  }

  async timeZones(): Promise<{ code: number; name: string }[]> {
    const rows = await this.host.query("timezonedefinition", "?$select=timezonecode,userinterfacename&$orderby=bias desc,userinterfacename");
    return rows.map((r) => ({ code: Number(r.timezonecode), name: str(r.userinterfacename) }));
  }

  async userTimeZone(): Promise<number | null> {
    try { return Number((await this.host.retrieve("usersettings", this.host.userId, "?$select=timezonecode")).timezonecode); } catch { return null; }
  }

  // ---------- Resources (BL15.2, BL15.12) ----------

  async resources(view: ViewInfo, quick: QuickFilters): Promise<BoardResource[]> {
    const rows = await this.host.fetch("ofs_bookableresource", resourceFetch(view.fetchXml, quick));
    const seen = new Set<string>();
    const out: BoardResource[] = [];
    for (const r of rows) {
      const id = String(r.ofs_bookableresourceid);
      if (seen.has(id)) continue; // a view with a one-to-many link can return a resource twice
      seen.add(id);
      out.push({ id, name: str(r.ofs_name), type: (r.ofs_resourcetype as number) ?? null, typeName: fmt(r, "ofs_resourcetype"), timeZoneCode: (r.ofs_timezone as number) ?? null, categories: [], categoryIds: [] });
    }
    return out;
  }

  /** Categories of resources: names for the row header, ids for Find availability's category filter. */
  async resourceCategories(ids: string[]): Promise<Map<string, NamedId[]>> {
    const out = new Map<string, NamedId[]>();
    for (const part of chunks(ids)) {
      const rows = await this.host.query("ofs_bookableresourcecategoryassn", `?$select=_ofs_resource_value,_ofs_resourcecategory_value&$filter=statecode eq 0 and (${anyOf("_ofs_resource_value", part)})`);
      for (const r of rows) {
        const id = guid(r._ofs_resource_value)!;
        const category = guid(r._ofs_resourcecategory_value);
        if (category) out.set(id, [...(out.get(id) ?? []), { id: category, name: fmt(r, "_ofs_resourcecategory_value") }]);
      }
    }
    return out;
  }

  async resourceCharacteristics(ids: string[]): Promise<Map<string, Set<string>>> {
    const out = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
    for (const part of chunks(ids)) {
      const rows = await this.host.query("ofs_bookableresourcecharacteristic", `?$select=_ofs_resource_value,_ofs_characteristic_value&$filter=statecode eq 0 and (${anyOf("_ofs_resource_value", part)})`);
      for (const r of rows) out.get(guid(r._ofs_resource_value)!)?.add(guid(r._ofs_characteristic_value)!);
    }
    return out;
  }

  // ---------- Bookings (BL15.3) ----------

  /** Bookings of resources in a range; with `by` = "ofs_crew", the bookings made for crews (BL20.4). */
  async bookings(card: CardView, resourceIds: string[], range: Interval, by: "ofs_resource" | "ofs_crew" = "ofs_resource"): Promise<BoardBooking[]> {
    const out: BoardBooking[] = [];
    for (const part of chunks(resourceIds, 50)) {
      const rows = await this.host.fetch("ofs_bookableresourcebooking", bookingFetch(card.fetchXml, part, range, by));
      for (const r of rows) {
        const fields = card.columns.map((c) => ({ label: c.label, value: cardValue(r, c) }));
        out.push({
          id: String(r.ofs_bookableresourcebookingid), name: str(r.ofs_name),
          resourceId: guid(r._ofs_resource_value)!, requirementId: guid(r._ofs_resourcerequirement_value),
          workOrderId: guid(r._ofs_workorder_value), workOrderName: fmt(r, "_ofs_workorder_value"),
          start: Date.parse(String(r.ofs_starttime)), end: Date.parse(String(r.ofs_endtime)),
          duration: Number(r.ofs_duration) || 0, statusId: guid(r._ofs_bookingstatus_value),
          priorityColor: (r[`${PRIORITY_ALIAS}.ofs_prioritycolor`] as string) || null, crewId: guid(r._ofs_crew_value), fields,
        });
      }
    }
    return out;
  }

  // ---------- Availability (BL13) ----------

  /** Work hours, closures and time off of resources around a range; bookings are added by the board. */
  async availability(resources: { id: string; timeZoneCode: number | null }[], range: Interval): Promise<Map<string, ResourceData>> {
    const out = new Map<string, ResourceData>();
    if (!resources.length) return out;
    const ids = resources.map((r) => r.id);
    const from = new Date(range.start - 2 * 86400000).toISOString().slice(0, 10);
    const to = new Date(range.end + 2 * 86400000).toISOString().slice(0, 10);
    const between = `ofs_endtime gt ${from}T00:00:00Z and ofs_starttime lt ${to}T00:00:00Z`;
    const assignments: (Assignment & { resourceId: string })[] = [];
    const timeOff: (TimeOff & { resourceId: string })[] = [];
    for (const part of chunks(ids)) {
      const [a, o] = await Promise.all([
        this.host.query("ofs_workhourassignment", `?$select=_ofs_resource_value,_ofs_workhourtemplate_value,ofs_startdate,ofs_enddate,createdon&$filter=statecode eq 0 and (${anyOf("_ofs_resource_value", part)})`),
        this.host.query("ofs_timeoffrequest", `?$select=_ofs_resource_value,ofs_name,ofs_starttime,ofs_endtime&$filter=statecode eq 0 and ${between} and (${anyOf("_ofs_resource_value", part)})`),
      ]);
      for (const r of a) {
        if (!r._ofs_workhourtemplate_value || !r.ofs_startdate) continue;
        assignments.push({ resourceId: guid(r._ofs_resource_value)!, templateId: guid(r._ofs_workhourtemplate_value)!, startDate: isoDate(r.ofs_startdate)!, endDate: isoDate(r.ofs_enddate), createdOn: str(r.createdon) });
      }
      for (const r of o) {
        if (!r.ofs_starttime || !r.ofs_endtime) continue;
        timeOff.push({ resourceId: guid(r._ofs_resource_value)!, name: str(r.ofs_name) || "Time off", start: str(r.ofs_starttime).slice(0, 16), end: str(r.ofs_endtime).slice(0, 16) });
      }
    }
    const templates = new Map<string, Template>();
    const templateIds = [...new Set(assignments.map((a) => a.templateId))];
    for (const part of chunks(templateIds)) {
      const [t, rules] = await Promise.all([
        this.host.query("ofs_workhourtemplate", `?$select=ofs_name,ofs_repeateverydays,ofs_cyclestart,_ofs_businessclosurecalendar_value&$filter=${anyOf("ofs_workhourtemplateid", part)}`),
        this.host.query("ofs_calendarrule", `?$select=_ofs_workhourtemplate_value,ofs_startday,ofs_endday,ofs_starttime,ofs_endtime&$filter=statecode eq 0 and (${anyOf("_ofs_workhourtemplate_value", part)})`),
      ]);
      for (const r of t) {
        const cycleStart = isoDate(r.ofs_cyclestart);
        templates.set(guid(r.ofs_workhourtemplateid)!, { id: guid(r.ofs_workhourtemplateid)!, name: str(r.ofs_name), repeatEveryDays: Number(r.ofs_repeateverydays) || 7,
          cycleStart: cycleStart ?? "1970-01-05", closureCalendarId: guid(r._ofs_businessclosurecalendar_value), rules: [] });
        if (!cycleStart) templates.get(guid(r.ofs_workhourtemplateid)!)!.rules = []; // no Cycle Start: no days can be worked out
      }
      for (const r of rules) {
        const tpl = templates.get(guid(r._ofs_workhourtemplate_value)!);
        if (!tpl || r.ofs_startday == null || r.ofs_starttime == null || r.ofs_endtime == null || tpl.cycleStart === "1970-01-05") continue;
        tpl.rules.push({ startDay: Number(r.ofs_startday), endDay: r.ofs_endday == null ? null : Number(r.ofs_endday), startMinutes: Number(r.ofs_starttime) - PREFIX, endMinutes: Number(r.ofs_endtime) - PREFIX });
      }
    }
    const closures: Closure[] = [];
    const calendars = [...new Set([...templates.values()].map((t) => t.closureCalendarId).filter((x): x is string => !!x))];
    for (const part of chunks(calendars)) {
      const rows = await this.host.query("ofs_businessclosure", `?$select=_ofs_businessclosurecalendar_value,ofs_name,ofs_starttime,ofs_endtime&$filter=statecode eq 0 and ${between} and (${anyOf("_ofs_businessclosurecalendar_value", part)})`);
      for (const r of rows) if (r.ofs_starttime && r.ofs_endtime) closures.push({ calendarId: guid(r._ofs_businessclosurecalendar_value)!, name: str(r.ofs_name) || "Closed", start: str(r.ofs_starttime).slice(0, 16), end: str(r.ofs_endtime).slice(0, 16) });
    }
    for (const r of resources) {
      out.set(r.id, {
        timeZoneCode: r.timeZoneCode ?? -1,
        assignments: assignments.filter((a) => a.resourceId === r.id),
        templates, closures, timeOff: timeOff.filter((t) => t.resourceId === r.id), bookings: [],
      });
    }
    return out;
  }

  // ---------- Requirements (BL15.4, BL04.9) ----------

  /** One requirement with the pane's columns, whatever view it is in (Book another resource). */
  async requirement(id: string): Promise<BoardRequirement | null> {
    const fetch = `<fetch><entity name="ofs_resourcerequirement"><filter><condition attribute="ofs_resourcerequirementid" operator="eq" value="${guid(id)}" /></filter></entity></fetch>`;
    return (await this.requirements({ fetchXml: fetch } as ViewInfo, ""))[0] ?? null;
  }

  async requirements(view: ViewInfo, search: string, territories: string[] = []): Promise<BoardRequirement[]> {
    const rows = await this.host.fetch("ofs_resourcerequirement", requirementFetch(view.fetchXml, search, territories));
    const seen = new Set<string>();
    const out: BoardRequirement[] = [];
    for (const r of rows) {
      const id = String(r.ofs_resourcerequirementid);
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id, name: str(r.ofs_name), workOrderId: guid(r._ofs_workorder_value), workOrderName: str(r["ofs_boardwo.ofs_name"]) || fmt(r, "_ofs_workorder_value"),
        account: fmt(r, "ofs_boardwo.ofs_serviceaccount"), city: str(r["ofs_boardwo.ofs_city"]), incidentType: fmt(r, "ofs_boardwo.ofs_primaryincidenttype"),
        duration: Number(r.ofs_duration) || 0, fromDate: isoDate(r.ofs_fromdate), toDate: isoDate(r.ofs_todate),
        priorityName: fmt(r, "_ofs_priority_value"), priorityColor: (r["ofs_boardpr.ofs_prioritycolor"] as string) || null,
        createdOn: r.createdon ? Date.parse(String(r.createdon)) : null,
        accountId: guid(r["ofs_boardwo.ofs_serviceaccount"]), territoryId: guid(r._ofs_territory_value), territoryName: fmt(r, "_ofs_territory_value"),
      });
    }
    return out;
  }

  /** Every active booking of some requirements, for booked and remaining time (BL04.9). */
  async requirementBookings(requirementIds: string[]): Promise<{ requirementId: string; duration: number; statusId: string | null }[]> {
    // A few parts at a time: a view with hundreds of requirements needs a dozen or more of these reads.
    const rows = await eachPart(chunks(requirementIds), (part) =>
      this.host.query("ofs_bookableresourcebooking", `?$select=_ofs_resourcerequirement_value,ofs_duration,_ofs_bookingstatus_value&$filter=statecode eq 0 and (${anyOf("_ofs_resourcerequirement_value", part)})`));
    return rows.map((r) => ({ requirementId: guid(r._ofs_resourcerequirement_value)!, duration: Number(r.ofs_duration) || 0, statusId: guid(r._ofs_bookingstatus_value) }));
  }

  /** The requirement's active characteristics (D36), for Find availability. */
  async requirementCharacteristics(requirementId: string): Promise<NamedId[]> {
    const rows = await this.host.query("ofs_requirementcharacteristic", `?$select=_ofs_characteristic_value&$filter=statecode eq 0 and _ofs_resourcerequirement_value eq ${requirementId}`);
    const seen = new Map<string, string>();
    for (const r of rows) if (r._ofs_characteristic_value) seen.set(guid(r._ofs_characteristic_value)!, fmt(r, "_ofs_characteristic_value"));
    return [...seen].map(([id, name]) => ({ id, name }));
  }

  // ---------- Territories (BL18) and preferred resources (BL19) ----------

  async territories(): Promise<NamedId[]> {
    const rows = await this.host.query("territory", "?$select=name&$orderby=name").catch(() => [] as Row[]);
    return rows.map((r) => ({ id: String(r.territoryid), name: str(r.name) }));
  }

  /** The resources that are in a territory (BL18.7). */
  async resourcesInTerritory(territoryId: string): Promise<Set<string>> {
    const rows = await this.host.query("ofs_resourceterritory", `?$select=_ofs_resource_value&$filter=statecode eq 0 and _ofs_territory_value eq ${territoryId}`);
    return new Set(rows.map((r) => guid(r._ofs_resource_value)!));
  }

  /** BL19.2: the active preferences of a work order and of its service account, read live. */
  async preferences(workOrderId: string | null, accountId: string | null): Promise<Map<string, Preference>> {
    const out = new Map<string, Preference>();
    const parts = [workOrderId ? `_ofs_workorder_value eq ${workOrderId}` : "", accountId ? `_ofs_account_value eq ${accountId}` : ""].filter(Boolean);
    if (!parts.length) return out;
    const rows = await this.host.query("ofs_requirementresourcepreference", `?$select=_ofs_bookableresource_value,_ofs_workorder_value,_ofs_account_value&$filter=statecode eq 0 and (${parts.join(" or ")})`);
    for (const r of rows) {
      const id = guid(r._ofs_bookableresource_value);
      if (!id) continue;
      const kind: Preference = workOrderId && guid(r._ofs_workorder_value) === guid(workOrderId) ? "job" : "customer";
      const had = out.get(id);
      out.set(id, had && had !== kind ? "both" : kind);
    }
    return out;
  }

  // ---------- Crews (BL20) ----------

  /** Membership rows of some crews (all crews when null) that touch the days from–to. */
  async memberships(crewIds: string[] | null, from: DateKey, to: DateKey): Promise<Membership[]> {
    const out: Membership[] = [];
    const dates = `(ofs_fromdate eq null or ofs_fromdate le ${to}) and (ofs_todate eq null or ofs_todate ge ${from})`;
    const read = async (crews: string) => {
      const rows = await this.host.query("ofs_bookableresourcegroup", `?$select=_ofs_parentresource_value,_ofs_childresource_value,ofs_fromdate,ofs_todate,ofs_crewmembertype&$filter=statecode eq 0 and ${dates}${crews}`);
      for (const r of rows) out.push({
        id: String(r.ofs_bookableresourcegroupid), crewId: guid(r._ofs_parentresource_value)!, memberId: guid(r._ofs_childresource_value)!,
        memberName: fmt(r, "_ofs_childresource_value"), from: isoDate(r.ofs_fromdate), to: isoDate(r.ofs_todate), leader: r.ofs_crewmembertype === LEADER,
      });
    };
    if (crewIds === null) await read("");
    else for (const part of chunks(crewIds)) await read(` and (${anyOf("_ofs_parentresource_value", part)})`);
    return out;
  }

  /** Resources by id: crew members who aren't in the resource view. */
  async resourcesByIds(ids: string[]): Promise<BoardResource[]> {
    const out: BoardResource[] = [];
    for (const part of chunks(ids)) {
      const rows = await this.host.query("ofs_bookableresource", `?$select=ofs_name,ofs_resourcetype,ofs_timezone&$filter=${anyOf("ofs_bookableresourceid", part)}`);
      for (const r of rows) out.push({ id: String(r.ofs_bookableresourceid), name: str(r.ofs_name), type: (r.ofs_resourcetype as number) ?? null, typeName: fmt(r, "ofs_resourcetype"), timeZoneCode: (r.ofs_timezone as number) ?? null, categories: [], categoryIds: [] });
    }
    return out;
  }

  /** Active resources of type Crew, or every active resource that isn't a crew (the crew planner, BL20.8). */
  async activeResources(crews: boolean, crewType: number): Promise<BoardResource[]> {
    const rows = await this.host.query("ofs_bookableresource", `?$select=ofs_name,ofs_resourcetype,ofs_timezone&$filter=statecode eq 0 and ofs_resourcetype ${crews ? "eq" : "ne"} ${crewType}&$orderby=ofs_name`);
    return rows.map((r) => ({ id: String(r.ofs_bookableresourceid), name: str(r.ofs_name), type: (r.ofs_resourcetype as number) ?? null, typeName: fmt(r, "ofs_resourcetype"), timeZoneCode: (r.ofs_timezone as number) ?? null, categories: [], categoryIds: [] }));
  }

  createMembership(crewId: string, memberId: string, from: DateKey | null, to: DateKey | null, leader: boolean): Promise<string> {
    return this.host.create("ofs_bookableresourcegroup", {
      "ofs_ParentResource@odata.bind": `/ofs_bookableresources(${crewId})`, "ofs_ChildResource@odata.bind": `/ofs_bookableresources(${memberId})`,
      ofs_fromdate: from, ofs_todate: to, ofs_crewmembertype: leader ? LEADER : LEADER + 1,
    });
  }
  updateMembership(id: string, data: { from?: DateKey | null; to?: DateKey | null; leader?: boolean }): Promise<void> {
    const body: Row = {};
    if ("from" in data) body.ofs_fromdate = data.from;
    if ("to" in data) body.ofs_todate = data.to;
    if ("leader" in data) body.ofs_crewmembertype = data.leader ? LEADER : LEADER + 1;
    return this.host.update("ofs_bookableresourcegroup", id, body);
  }
  deleteMembership(id: string): Promise<void> { return this.host.delete("ofs_bookableresourcegroup", id); }

  /** BL20.3, BL20.5: Book Crew, or Update members with `updateMembers`. */
  async bookCrew(requirementId: string, crewId: string, start: number, end: number, updateMembers = false): Promise<{ booked: number; canceled: number }> {
    const r = await this.host.action("ofs_BookCrew", {
      RequirementId: { value: requirementId, type: "Edm.Guid" }, CrewId: { value: crewId, type: "Edm.Guid" },
      StartTime: { value: new Date(start), type: "Edm.DateTimeOffset" }, EndTime: { value: new Date(end), type: "Edm.DateTimeOffset" },
      UpdateMembers: { value: updateMembers, type: "Edm.Boolean" },
    });
    return { booked: Number(r.BookingCount) || 0, canceled: Number(r.CanceledCount) || 0 };
  }

  // ---------- Writing (BL15.5–BL15.8, BL15.13) ----------

  /** BL15.5: one booking; the booking plugin fills status, work order, name and duration (BL05.1). */
  createBooking(requirementId: string, resourceId: string, start: number, end: number): Promise<string> {
    return this.host.create("ofs_bookableresourcebooking", {
      "ofs_ResourceRequirement@odata.bind": `/ofs_resourcerequirements(${requirementId})`,
      "ofs_Resource@odata.bind": `/ofs_bookableresources(${resourceId})`,
      ofs_starttime: new Date(start).toISOString(), ofs_endtime: new Date(end).toISOString(),
    });
  }

  /** BL15.6, BL15.7: the same row gets a new time or resource; the plugin recalculates Duration (BL05.4). */
  moveBooking(id: string, start: number, end: number, resourceId: string): Promise<void> {
    return this.host.update("ofs_bookableresourcebooking", id, {
      ofs_starttime: new Date(start).toISOString(), ofs_endtime: new Date(end).toISOString(),
      "ofs_Resource@odata.bind": `/ofs_bookableresources(${resourceId})`,
    });
  }

  /** BL15.8: delete a booking. The booking plugin then works out the work order's and requirement's status again (BL06, BL04.5). */
  deleteBooking(id: string): Promise<void> {
    return this.host.delete("ofs_bookableresourcebooking", id);
  }

  /** BL15.8: change status, including to a canceled status (BL05.6). */
  setStatus(id: string, statusId: string): Promise<void> {
    return this.host.update("ofs_bookableresourcebooking", id, { "ofs_BookingStatus@odata.bind": `/ofs_bookingstatuses(${statusId})` });
  }

  /** BL15.13: a personal view of bookable resources. */
  saveView(name: string, fetchXml: string, layoutXml: string): Promise<string> {
    return this.host.create("userquery", { name, returnedtypecode: "ofs_bookableresource", querytype: 0, fetchxml: fetchXml, layoutxml: layoutXml });
  }
}
