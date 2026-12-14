// Tests for the schedule board logic (BL15) and the FetchXML helper. Run from the repository root:
// node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { localToInstant, type ResourceData, resourceTime } from "./availability.ts";
import { parseXml, serializeXml, layoutColumns } from "./fetchxml.ts";
import {
  snap, clock, hourTicks, tickStep, rangeOf, lanes, overlaps, outsideHours, bookedMinutes, remainingMinutes, dropMinutes, isFullyBooked, searchDates,
  withAllCharacteristics, resourceFetch, savedViewFetch, bookingFetch, cardColumns, cardValue, requirementFetch, likeText, readSettings,
  isCanceled, UndoStack, xOf, instantAt, fittingSlots, minutesIn, noQuickFilters, wallClock, PREFIX, type BookingStatus,
  hiddenGaps, visibleSegments, isHidden, parseDuration, formatDuration, sortRequirements, NO_TERRITORY, preferredFirst, preferenceText,
} from "./board.ts";

const CPH = "Europe/Paris";
const H = 3600000;
const at = (date: string, hhmm: string, zone = CPH) => localToInstant(date, Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)), zone);

test("FetchXML parses, keeps values and escapes on the way out", () => {
  const xml = `<?xml version="1.0"?><fetch version="1.0"><!-- c --><entity name="a"><attribute name="x" /><filter type="and"><condition attribute="n" operator="in"><value>1</value><value>2</value></condition><condition attribute="t" operator="like" value="%a&amp;b%" /></filter></entity></fetch>`;
  const tree = parseXml(xml);
  assert.equal(tree.name, "fetch");
  assert.equal(tree.children[0].children[1].children[0].children[1].text, "2");
  assert.equal(tree.children[0].children[1].children[1].attrs.value, "%a&b%");
  assert.equal(serializeXml(tree), `<fetch version="1.0"><entity name="a"><attribute name="x" /><filter type="and"><condition attribute="n" operator="in"><value>1</value><value>2</value></condition><condition attribute="t" operator="like" value="%a&amp;b%" /></filter></entity></fetch>`);
  assert.throws(() => parseXml("<fetch><entity></fetch>"));
});

test("layout columns come in the view's order", () => {
  assert.deepEqual(layoutColumns(`<grid name="resultset" object="10"><row name="result" id="x"><cell name="ofs_workorder" width="150" /><cell name="wo.ofs_city" width="100" /></row></grid>`), ["ofs_workorder", "wo.ofs_city"]);
});

test("BL15.5 times snap to 15 minutes, and clocks follow the board's time zone", () => {
  assert.equal(snap(at("2026-11-30", "10:07")), at("2026-11-30", "10:00"));
  assert.equal(snap(at("2026-11-30", "10:08")), at("2026-11-30", "10:15"));
  assert.equal(clock(at("2026-11-30", "08:00", "Europe/London"), CPH), "09:00"); // BL13.10
  assert.equal(clock(at("2026-11-30", "23:30"), CPH), "23:30");
  // BL15.9: a Copenhagen 10:15 slot opens the booking form at 09:15 for a user whose time zone is London.
  assert.equal(wallClock(at("2026-11-30", "10:15"), "Europe/London"), "2026-11-30T09:15:00");
  assert.equal(wallClock(at("2026-07-01", "10:15"), CPH), "2026-07-01T10:15:00");
});

test("hour ticks skip the missing hour when the clocks go forward", () => {
  const ticks = hourTicks(["2026-03-29"], CPH, 60);
  assert.equal(ticks.length, 23);
  assert.ok(!ticks.some((t) => t.label === "02:00"));
  assert.equal(hourTicks(["2026-10-25"], CPH, 60).length, 24); // the repeated hour is shown once
  assert.equal(tickStep(60), 60);
  assert.equal(tickStep(200), 15);
  assert.equal(tickStep(4), 720);
  const r = rangeOf(["2026-03-29"], CPH);
  assert.equal((r.end - r.start) / H, 23);
});

test("geometry turns moments into pixels and back", () => {
  const g = { start: at("2026-11-30", "00:00"), pxPerHour: 60 };
  assert.equal(xOf(g, at("2026-11-30", "08:30")), 510);
  assert.equal(instantAt(g, 510), at("2026-11-30", "08:30"));
});

test("overlapping bookings go into lanes and get overlap marks", () => {
  const b = [{ id: "a", start: 8, end: 10 }, { id: "b", start: 9, end: 11 }, { id: "c", start: 10, end: 12 }, { id: "d", start: 12, end: 13 }];
  const l = lanes(b);
  assert.equal(l.count, 2);
  assert.deepEqual([...l.lane.entries()].sort(), [["a", 0], ["b", 1], ["c", 0], ["d", 0]]);
  const o = overlaps(b);
  assert.deepEqual(o.get("a"), [{ start: 9, end: 10 }]);
  assert.deepEqual(o.get("b"), [{ start: 9, end: 11 }]);
  assert.equal(o.has("d"), false); // touching isn't overlapping (BL13.8)
});

test("BL13.9 the part of a booking outside working hours is marked", () => {
  assert.deepEqual(outsideHours({ start: 14, end: 18 }, [{ start: 8, end: 16 }]), [{ start: 16, end: 18 }]);
  assert.deepEqual(outsideHours({ start: 9, end: 10 }, [{ start: 8, end: 16 }]), []);
  assert.equal(minutesIn({ start: 0, end: 120 * 60000 }, { start: 60 * 60000, end: 999 * 60000 }), 60);
});

test("BL04.9, BL15.5 booked and remaining time, and what a drop books", () => {
  const statuses = new Map<string, BookingStatus>([
    ["sch", { id: "sch", name: "Scheduled", color: "#2B88D8", status: PREFIX + 1, fieldServiceStatus: PREFIX }],
    ["can", { id: "can", name: "Canceled", color: "#8A8886", status: PREFIX + 2, fieldServiceStatus: PREFIX + 3 }],
  ]);
  assert.equal(isCanceled(statuses.get("can")), true);
  // Either column marks it canceled, as BookingStatuses.IsCanceled does in the plugins.
  assert.equal(isCanceled({ id: "x", name: "Custom", color: null, status: PREFIX + 1, fieldServiceStatus: PREFIX + 3 }), true);
  assert.equal(isCanceled({ id: "y", name: "Custom", color: null, status: PREFIX + 2, fieldServiceStatus: PREFIX }), true);
  assert.equal(isCanceled({ id: "z", name: "Completed", color: null, status: PREFIX + 1, fieldServiceStatus: PREFIX + 2 }), false);
  assert.equal(isCanceled(statuses.get("sch")), false);
  const bookings = [{ requirementId: "r", duration: 60, statusId: "sch" }, { requirementId: "r", duration: 90, statusId: "can" }, { requirementId: "x", duration: 30, statusId: "sch" }];
  assert.equal(bookedMinutes("r", bookings, statuses), 60);
  assert.equal(remainingMinutes(120, 60), 60);
  assert.equal(dropMinutes(120, 60), 60);
  assert.equal(dropMinutes(120, 120), 120); // nothing left: book the full Duration again
  assert.equal(dropMinutes(120, 200), 120);
  // No Duration: shown until booked, and a drop books an hour.
  assert.equal(isFullyBooked(0, 0), false);
  assert.equal(isFullyBooked(0, 30), true);
  assert.equal(isFullyBooked(120, 60), false);
  assert.equal(isFullyBooked(120, 120), true);
  assert.equal(dropMinutes(0, 0), 60);
});

test("BL15.11 search dates: the requirement's From–To, or the next 14 days", () => {
  assert.deepEqual(searchDates({ fromDate: "2026-11-28", toDate: "2026-12-01" }, "2026-11-30"), { from: "2026-11-28", to: "2026-12-01" });
  assert.deepEqual(searchDates({ fromDate: null, toDate: null }, "2026-11-30"), { from: "2026-11-30", to: "2026-12-13" });
  assert.deepEqual(searchDates({ fromDate: "2026-12-05", toDate: null }, "2026-11-30"), { from: "2026-12-05", to: "2026-12-18" });
});

test("BL15.11 free time and characteristics chips", () => {
  const data: ResourceData = { timeZoneCode: 105, assignments: [{ templateId: "t", startDate: "2026-01-05", createdOn: "x" }],
    templates: new Map([["t", { id: "t", name: "Std", repeatEveryDays: 7, cycleStart: "2026-01-05", rules: [{ startDay: 1, endDay: 5, startMinutes: 480, endMinutes: 960 }] }]]),
    closures: [], timeOff: [], bookings: [{ start: at("2026-11-30", "09:00"), end: at("2026-11-30", "15:00") }] };
  const t = resourceTime(data, rangeOf(["2026-11-30"], CPH));
  assert.equal(fittingSlots(t, 60).length, 2); // 08–09 and 15–16
  assert.equal(fittingSlots(t, 120).length, 0);
  const have = new Map([["anna", new Set(["gas", "elec"])], ["ben", new Set(["gas"])]]);
  assert.deepEqual([...withAllCharacteristics(["gas", "elec"], have)], ["anna"]);
  assert.deepEqual([...withAllCharacteristics([], have)].sort(), ["anna", "ben"]);
});

const RESOURCE_VIEW = `<fetch version="1.0" mapping="logical"><entity name="ofs_bookableresource"><attribute name="ofs_name" /><filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter><order attribute="ofs_name" /></entity></fetch>`;

test("BL15.12 quick filters add to the view's query, with user text escaped", () => {
  const q = { categories: ["c1", "c2"], characteristics: ["gas", "elec"], resourceType: PREFIX + 2, name: "50%_[x]", territories: [] };
  const fetch = resourceFetch(RESOURCE_VIEW, q);
  assert.match(fetch, /<order attribute="ofs_name" \/>/); // the view's sort stays
  assert.match(fetch, /<condition attribute="statecode" operator="eq" value="0" \/>/); // and its filter
  assert.match(fetch, /<link-entity name="ofs_bookableresourcecategoryassn" from="ofs_resource" to="ofs_bookableresourceid" link-type="any"><filter type="and"><condition attribute="ofs_resourcecategory" operator="in"><value>c1<\/value><value>c2<\/value><\/condition>/);
  assert.equal((fetch.match(/ofs_bookableresourcecharacteristic/g) ?? []).length, 2); // all chosen characteristics
  assert.match(fetch, /value="%50\[%\]\[_\]\[\[\]x\[\]\]%"/);
  assert.match(fetch, /<attribute name="ofs_timezone" \/>/);
  assert.equal(likeText("a"), "%a%");
  assert.equal(resourceFetch(RESOURCE_VIEW, noQuickFilters()).includes("link-entity"), false);
  const saved = savedViewFetch(RESOURCE_VIEW, q);
  assert.equal(saved.includes("ofs_timezone"), false); // Save as view keeps the view's own columns
  assert.equal((saved.match(/<entity[^>]*>(?:(?!<link-entity)[\s\S])*?<filter /g) ?? []).length, 1); // one root filter
  assert.match(saved, /<filter type="and"><condition attribute="statecode" operator="eq" value="0" \/><condition attribute="ofs_resourcetype"/);
  const orView = RESOURCE_VIEW.replace('<filter type="and">', '<filter type="or">');
  assert.match(savedViewFetch(orView, { ...noQuickFilters(), name: "a" }), /<filter type="and"><filter type="or">.*<\/filter><condition attribute="ofs_name" operator="like" value="%a%" \/><\/filter>/);
});

const CARD_VIEW = `<fetch version="1.0" mapping="logical"><entity name="ofs_bookableresourcebooking"><attribute name="ofs_workorder" /><filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter><link-entity name="ofs_workorder" from="ofs_workorderid" to="ofs_workorder" link-type="outer" alias="wo"><attribute name="ofs_serviceaccount" /><attribute name="ofs_city" /><filter><condition attribute="ofs_city" operator="not-null" /></filter></link-entity><order attribute="ofs_starttime" /></entity></fetch>`;
const CARD_LAYOUT = `<grid name="resultset" object="1"><row name="result" id="ofs_bookableresourcebookingid"><cell name="ofs_workorder" width="150" /><cell name="wo.ofs_serviceaccount" width="150" /><cell name="wo.ofs_city" width="100" /></row></grid>`;

test("BL15.3 the card's columns come from the view; its filter and sort don't", () => {
  const range = { start: at("2026-11-30", "00:00"), end: at("2026-12-01", "00:00") };
  const fetch = bookingFetch(CARD_VIEW, ["r1", "r2"], range);
  assert.doesNotMatch(fetch, /not-null|<order/);
  assert.match(fetch, /<link-entity name="ofs_workorder"[^>]*alias="wo"><attribute name="ofs_serviceaccount" \/><attribute name="ofs_city" \/><\/link-entity>/);
  assert.match(fetch, /<condition attribute="ofs_resource" operator="in"><value>r1<\/value><value>r2<\/value><\/condition>/);
  assert.match(fetch, /<condition attribute="ofs_starttime" operator="lt" value="2026-11-30T23:00:00Z" \/>/);
  assert.match(fetch, /<condition attribute="ofs_endtime" operator="gt" value="2026-11-29T23:00:00Z" \/>/);
  assert.match(fetch, /alias="ofs_boardpriority"><attribute name="ofs_prioritycolor" \/>/);
  const cols = cardColumns(CARD_LAYOUT, CARD_VIEW);
  assert.deepEqual(cols.map((c) => [c.name, c.table, c.column]), [["ofs_workorder", "ofs_bookableresourcebooking", "ofs_workorder"], ["wo.ofs_serviceaccount", "ofs_workorder", "ofs_serviceaccount"], ["wo.ofs_city", "ofs_workorder", "ofs_city"]]);
  const row = { "_ofs_workorder_value": "g", "_ofs_workorder_value@OData.Community.Display.V1.FormattedValue": "WO-000001", "wo.ofs_serviceaccount": "g2", "wo.ofs_serviceaccount@OData.Community.Display.V1.FormattedValue": "Nordic Pumps A/S", "wo.ofs_city": "Aarhus" };
  assert.deepEqual(cols.map((c) => cardValue(row, c)), ["WO-000001", "Nordic Pumps A/S", "Aarhus"]);
});

test("BL15.4 the requirement view keeps its filter and sort and gains the pane's columns and search", () => {
  const view = `<fetch version="1.0"><entity name="ofs_resourcerequirement"><attribute name="ofs_name" /><filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter><link-entity name="ofs_priority" from="ofs_priorityid" to="ofs_priority" link-type="outer" alias="pr"><order attribute="ofs_priorityvalue" descending="true" /></link-entity><order attribute="ofs_fromdate" /></entity></fetch>`;
  const f = requirementFetch(view, "WO-1");
  assert.match(f, /<order attribute="ofs_priorityvalue" descending="true" \/>/);
  assert.match(f, /alias="ofs_boardwo"><attribute name="ofs_name" \/><attribute name="ofs_serviceaccount" \/>/);
  assert.match(f, /<filter type="or"><condition attribute="ofs_name" operator="like" value="%WO-1%" \/><condition entityname="ofs_boardwo" attribute="ofs_name" operator="like" value="%WO-1%" \/><\/filter>/);
  assert.match(f, /<attribute name="ofs_duration" \/>/);
});

test("BL15.1 remembered settings ignore bad values", () => {
  assert.equal(readSettings(null).scale, "hours");
  assert.equal(readSettings("not json").days, 1);
  const s = readSettings(JSON.stringify({ scale: "days", days: 99, weeks: 0, pxPerHour: "x", timeZoneCode: 105, showCanceled: true }));
  assert.deepEqual([s.scale, s.days, s.weeks, s.pxPerHour, s.timeZoneCode, s.showCanceled, s.showFullyBooked], ["days", 14, 1, 60, 105, true, false]);
  // Layout: filter row closed and pane open by default; the pane's share stays within its limits.
  assert.deepEqual([s.filtersOpen, s.paneShare, s.paneOpen], [false, 0.3, true]);
  const l = readSettings(JSON.stringify({ filtersOpen: true, paneShare: 0.95, paneOpen: false }));
  assert.deepEqual([l.filtersOpen, l.paneShare, l.paneOpen], [true, 0.7, false]);
  assert.equal(readSettings(JSON.stringify({ paneShare: "big" })).paneShare, 0.3);
  assert.equal(readSettings(JSON.stringify({ paneShare: 0.01 })).paneShare, 0.15);
  assert.equal(readSettings(null).hideNonWorking, false);
  assert.equal(readSettings(JSON.stringify({ hideNonWorking: true })).hideNonWorking, true);
  assert.deepEqual([readSettings(null).bookSort, readSettings(null).bookOnlyOpen], ["newest", false]);
  const book = readSettings(JSON.stringify({ bookSort: "oldest", bookOnlyOpen: true }));
  assert.deepEqual([book.bookSort, book.bookOnlyOpen], ["oldest", true]);
  assert.equal(readSettings(JSON.stringify({ bookSort: "random" })).bookSort, "newest");
});

test("BL15.16 the Book dialog sorts by Created On, or keeps the view's order", () => {
  const list = [{ id: "a", createdOn: 200 }, { id: "b", createdOn: null }, { id: "c", createdOn: 300 }, { id: "d", createdOn: 100 }];
  assert.deepEqual(sortRequirements(list, "newest").map((r) => r.id), ["c", "a", "d", "b"]);
  assert.deepEqual(sortRequirements(list, "oldest").map((r) => r.id), ["d", "a", "c", "b"]);
  assert.deepEqual(sortRequirements(list, "view").map((r) => r.id), ["a", "b", "c", "d"]);
  assert.deepEqual(list.map((r) => r.id), ["a", "b", "c", "d"], "the list itself is left as it was");
});

test("Hide non-working hours leaves out gaps of 4 hours or more when nobody works", () => {
  // Mon 30 Nov – Sun 6 Dec. Anna works Mon–Fri 08–16, Ben Mon–Fri 07–15:30 and Tue 18–20; one booking Sat 10–12.
  const range = { start: at("2026-11-30", "00:00"), end: at("2026-12-07", "00:00") };
  const busy = [];
  for (const d of ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]) {
    busy.push({ start: at(d, "08:00"), end: at(d, "16:00") }, { start: at(d, "07:00"), end: at(d, "15:30") });
  }
  busy.push({ start: at("2026-12-01", "18:00"), end: at("2026-12-01", "20:00") }, { start: at("2026-12-05", "10:00"), end: at("2026-12-05", "12:00") });
  const gaps = hiddenGaps(range, busy);
  // Tuesday's 16:00–18:00 gap is only 2 hours, so it stays; the night after 20:00 goes.
  assert.deepEqual(gaps.map((g) => [g.start, g.end]), [
    [range.start, at("2026-11-30", "07:00")],
    [at("2026-11-30", "16:00"), at("2026-12-01", "07:00")],
    [at("2026-12-01", "20:00"), at("2026-12-02", "07:00")],
    [at("2026-12-02", "16:00"), at("2026-12-03", "07:00")],
    [at("2026-12-03", "16:00"), at("2026-12-04", "07:00")],
    [at("2026-12-04", "16:00"), at("2026-12-05", "10:00")],
    [at("2026-12-05", "12:00"), range.end],
  ]);
  assert.deepEqual(hiddenGaps(range, []), [], "nobody works at all: nothing is hidden");
  assert.equal(isHidden(gaps, at("2026-11-30", "03:00")), true);
  assert.equal(isHidden(gaps, at("2026-11-30", "07:00")), false, "a gap's end is shown");
  assert.equal(isHidden(gaps, at("2026-11-30", "16:00")), true, "a gap's start is hidden");

  // The axis: hidden time takes no width, and x and time convert both ways.
  const segments = visibleSegments(range, gaps);
  const g = { start: range.start, pxPerHour: 60, segments };
  assert.equal(xOf(g, at("2026-11-30", "07:00")), 0);
  assert.equal(xOf(g, at("2026-11-30", "15:00")), 480);
  assert.equal(xOf(g, at("2026-11-30", "16:00")), 540, "the gap's start sits at the end of Monday");
  assert.equal(xOf(g, at("2026-11-30", "23:00")), 540, "hidden time sits at the gap");
  assert.equal(xOf(g, at("2026-12-01", "07:00")), 540, "Tuesday starts where Monday ended");
  assert.equal(instantAt(g, 540), at("2026-12-01", "07:00"));
  assert.equal(instantAt(g, 600), at("2026-12-01", "08:00"));
  assert.equal(instantAt(g, 9999999), at("2026-12-05", "12:00"), "past the end: the last shown moment");
  assert.equal(xOf(g, range.start), 0, "before the first shown stretch");
  // Without segments nothing changes.
  assert.equal(xOf({ start: range.start, pxPerHour: 60 }, at("2026-11-30", "07:00")), 420);
});

test("BL15.11 duration box reads common ways of writing a duration", () => {
  assert.equal(parseDuration("2:30"), 150);
  assert.equal(parseDuration("2 h 30 min"), 150);
  assert.equal(parseDuration("2h30"), 150);
  assert.equal(parseDuration("2.5"), 150);
  assert.equal(parseDuration("2,5"), 150);
  assert.equal(parseDuration("3"), 180);
  assert.equal(parseDuration("90 min"), 90);
  assert.equal(parseDuration("45m"), 45);
  assert.equal(parseDuration("10 min"), null, "under 15 minutes");
  assert.equal(parseDuration("25"), null, "over 24 hours");
  assert.equal(parseDuration("soon"), null);
  assert.equal(formatDuration(150), "2 h 30 min");
  assert.equal(formatDuration(45), "45 min");
  assert.equal(formatDuration(180), "3 h");
});

test("BL15.10 undo gives back the last action's places", () => {
  const u = new UndoStack();
  u.push([{ id: "a", start: 1, end: 2, resourceId: "r" }]);
  u.push([{ id: "b", start: 3, end: 4, resourceId: "r" }, { id: "c", start: 5, end: 6, resourceId: "s" }]);
  u.push([]);
  assert.equal(u.size, 2);
  assert.deepEqual(u.pop()?.map((p) => p.id), ["b", "c"]);
  assert.deepEqual(u.pop()?.map((p) => p.id), ["a"]);
  assert.equal(u.pop(), undefined);
});

test("BL18.5: the Territory filter: chosen territories, no territory, or either", () => {
  const only = resourceFetch(RESOURCE_VIEW, { ...noQuickFilters(), territories: ["t1", "t2"] });
  assert.match(only, /<link-entity name="ofs_resourceterritory" from="ofs_resource" to="ofs_bookableresourceid" link-type="any"><filter type="and"><condition attribute="ofs_territory" operator="in"><value>t1<\/value><value>t2<\/value><\/condition><condition attribute="statecode" operator="eq" value="0" \/>/);
  const none = resourceFetch(RESOURCE_VIEW, { ...noQuickFilters(), territories: [NO_TERRITORY] });
  assert.match(none, /link-type="not any"><filter type="and"><condition attribute="statecode" operator="eq" value="0" \/><\/filter><\/link-entity>/);
  const both = resourceFetch(RESOURCE_VIEW, { ...noQuickFilters(), territories: ["t1", NO_TERRITORY] });
  assert.match(both, /<filter type="or"><link-entity name="ofs_resourceterritory"[^>]*link-type="any">[\s\S]*<link-entity name="ofs_resourceterritory"[^>]*link-type="not any">/);
  // Save as view keeps the "or" whole inside the root filter.
  assert.match(savedViewFetch(RESOURCE_VIEW, { ...noQuickFilters(), territories: ["t1", NO_TERRITORY] }), /<filter type="and"><condition attribute="statecode" operator="eq" value="0" \/><filter type="or"><link-entity/);
});

test("BL18.6: Also filter requirements limits the requirement list to the territories", () => {
  const view = `<fetch><entity name="ofs_resourcerequirement"><filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter></entity></fetch>`;
  assert.equal(requirementFetch(view, "").includes('attribute="ofs_territory" operator'), false);
  assert.match(requirementFetch(view, "", ["t1", NO_TERRITORY]), /<filter type="or"><condition attribute="ofs_territory" operator="in"><value>t1<\/value><\/condition><condition attribute="ofs_territory" operator="null" \/><\/filter>/);
  assert.match(requirementFetch(view, ""), /<attribute name="ofs_territory" \/>/);
});

test("BL20.4: bookings can be read for crews instead of resources", () => {
  const range = { start: at("2026-11-30", "00:00"), end: at("2026-12-01", "00:00") };
  assert.match(bookingFetch(CARD_VIEW, ["c1"], range, "ofs_crew"), /<condition attribute="ofs_crew" operator="in"><value>c1<\/value><\/condition>/);
  assert.match(bookingFetch(CARD_VIEW, ["r1"], range), /<attribute name="ofs_crew" \/>/);
});

test("BL19.3: preferred resources come first, in the view's order", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  assert.deepEqual(preferredFirst(list, new Map([["c", "customer"], ["b", "job"]])).map((r) => r.id), ["b", "c", "a", "d"]);
  assert.deepEqual(preferredFirst(list, new Map()).map((r) => r.id), ["a", "b", "c", "d"]);
  assert.equal(preferenceText("both"), "Preferred for this customer and this job");
});
