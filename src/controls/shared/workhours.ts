// Reading work hours, closures and time off for availability (BL13), for the schedule board and the
// technician's My work screen (D52). Plain queries only, so it works offline in the mobile app too.

import type { Assignment, Closure, Interval, ResourceData, Template, TimeOff } from "./availability";

export type Query = (entity: string, options: string) => Promise<Record<string, unknown>[]>;

const PREFIX = 583120000;
const CHUNK = 150;
const str = (v: unknown) => (v == null ? "" : String(v));
const guid = (v: unknown) => (v ? String(v).replace(/[{}]/g, "").toLowerCase() : null);
const chunks = <T>(list: T[], size = CHUNK): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const anyOf = (column: string, ids: string[]) => ids.map((id) => `${column} eq ${id}`).join(" or ");
const isoDate = (v: unknown) => (v ? String(v).slice(0, 10) : null);

/** Work hours, closures and time off of resources around a range; their bookings are added by the caller. */
export async function loadAvailability(query: Query, resources: { id: string; timeZoneCode: number | null }[], range: Interval): Promise<Map<string, ResourceData>> {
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
      query("ofs_workhourassignment", `?$select=_ofs_resource_value,_ofs_workhourtemplate_value,ofs_startdate,ofs_enddate,createdon&$filter=statecode eq 0 and (${anyOf("_ofs_resource_value", part)})`),
      query("ofs_timeoffrequest", `?$select=_ofs_resource_value,ofs_name,ofs_starttime,ofs_endtime&$filter=statecode eq 0 and ${between} and (${anyOf("_ofs_resource_value", part)})`),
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
      query("ofs_workhourtemplate", `?$select=ofs_name,ofs_repeateverydays,ofs_cyclestart,_ofs_businessclosurecalendar_value&$filter=${anyOf("ofs_workhourtemplateid", part)}`),
      query("ofs_calendarrule", `?$select=_ofs_workhourtemplate_value,ofs_startday,ofs_endday,ofs_starttime,ofs_endtime&$filter=statecode eq 0 and (${anyOf("_ofs_workhourtemplate_value", part)})`),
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
    const rows = await query("ofs_businessclosure", `?$select=_ofs_businessclosurecalendar_value,ofs_name,ofs_starttime,ofs_endtime&$filter=statecode eq 0 and ${between} and (${anyOf("_ofs_businessclosurecalendar_value", part)})`);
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
