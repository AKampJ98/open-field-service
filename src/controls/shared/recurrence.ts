// Open Field Service · agreement recurrence (D41, BL16.17).
// Reads and writes an agreement booking setup's Recurrence Settings in Field Service's recurrence
// XML, as the project reads it (architecture/05-custom-architecture/agreements.md), and describes
// it in a sentence. The plugin (Logic/Recurrence.cs) reads the same format to make booking dates.
// Plain string handling, so it runs in the browser and in Node tests.

export type Period = "daily" | "weekly" | "monthly" | "yearly";
export type EndOption = "noEnd" | "endBy" | "endAfter";

export interface Recurrence {
  period: Period;
  /** Every N days, weeks, months or years. */
  every: number;
  /** Daily: Monday to Friday instead of every N days. */
  dailyWeekdays: boolean;
  /** Weekly: the weekdays, 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** Monthly and yearly: "the first Monday" instead of "day 8". */
  byWeekday: boolean;
  /** Day of the month, 1–31; a shorter month uses its last day. */
  day: number;
  /** 1–4, or 5 for the last. */
  week: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** Yearly: 1–12. */
  month: number;
  /** yyyy-mm-dd, or null for the agreement's Start Date. */
  start: string | null;
  end: EndOption;
  /** yyyy-mm-dd, with end "endBy". */
  endBy: string | null;
  /** A number of visits, with end "endAfter". */
  endAfter: number | null;
  /** Extra dates, yyyy-mm-dd. */
  extra: string[];
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const int = (v: string | null | undefined, fallback: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
};

/** MM/dd/yyyy ↔ yyyy-mm-dd. */
export function fromMdy(value: string | null | undefined): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(value ?? "");
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  const iso = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(value ?? "");
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null;
}
export function toMdy(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  return `${m}/${d}/${y}`;
}

/** A sensible starting pattern: every week on the given date's weekday. */
export function defaultRecurrence(today: Date): Recurrence {
  return {
    period: "weekly", every: 1, dailyWeekdays: false, days: [today.getDay()], byWeekday: false,
    day: today.getDate(), week: 1, weekday: today.getDay(), month: today.getMonth() + 1,
    start: null, end: "noEnd", endBy: null, endAfter: null, extra: [],
  };
}

function tag(xml: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? m[1].trim() : null;
}
function element(xml: string, name: string): string | null {
  const m = new RegExp(`<${name}(\\s[^>]*?)?\\s*/?>`).exec(xml);
  return m ? m[0] : null;
}
function attr(el: string | null, name: string): string | null {
  if (!el) return null;
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:'([^']*)'|"([^"]*)")`).exec(el);
  return m ? (m[1] ?? m[2]) : null;
}

/** Reads Recurrence Settings, or returns null when it is empty or can't be read. */
export function parseRecurrence(xml: string | null | undefined, today = new Date()): Recurrence | null {
  if (!xml || !xml.trim()) return null;
  const pattern = tag(xml, "pattern");
  if (pattern === null) return null;
  const period = (tag(pattern, "period") ?? "").toLowerCase() as Period;
  if (!["daily", "weekly", "monthly", "yearly"].includes(period)) return null;
  const option = tag(pattern, "option") ?? "every";
  const r = defaultRecurrence(today);
  r.period = period;
  if (period === "daily") {
    r.dailyWeekdays = option === "weekdays";
    r.every = Math.max(1, int(attr(element(pattern, "days"), "every"), 1));
  } else if (period === "weekly") {
    const weeks = new RegExp(`<weeks(\\s[^>]*)?>([\\s\\S]*?)</weeks>`).exec(pattern);
    r.every = Math.max(1, int(attr(weeks ? weeks[0] : element(pattern, "weeks"), "every"), 1));
    r.days = [...(weeks?.[2] ?? "").matchAll(/<days>\s*(\d)\s*<\/days>/g)].map((m) => Number(m[1])).filter((n) => n >= 0 && n <= 6);
    if (!r.days.length) return null;
  } else {
    const el = element(pattern, period === "monthly" ? "months" : "years");
    r.every = Math.max(1, int(attr(el, "every"), 1));
    r.byWeekday = option === "weekday";
    if (r.byWeekday) {
      r.week = clamp(int(attr(el, "week"), 1), 1, 5);
      r.weekday = clamp(int(attr(el, "day"), 1), 0, 6);
    } else {
      r.day = clamp(int(attr(el, "day"), 1), 1, 31);
    }
    if (period === "yearly") r.month = clamp(int(attr(el, "month"), 1), 1, 12);
  }
  const range = tag(xml, "range") ?? "";
  r.start = fromMdy(tag(range, "start"));
  const end = tag(range, "option");
  r.end = end === "endBy" || end === "endAfter" ? end : "noEnd";
  const endValue = tag(range, "end");
  if (r.end === "endBy") r.endBy = fromMdy(endValue);
  if (r.end === "endAfter") r.endAfter = Math.max(1, int(endValue, 1));
  r.extra = [...(tag(xml, "datas") ?? "").matchAll(/<data>([\s\S]*?)<\/data>/g)].map((m) => fromMdy(m[1])).filter((d): d is string => !!d).sort();
  return r;
}

/** Writes Recurrence Settings. */
export function serializeRecurrence(r: Recurrence): string {
  const every = Math.max(1, Math.round(r.every || 1));
  let pattern: string;
  switch (r.period) {
    case "daily":
      pattern = r.dailyWeekdays ? "<option>weekdays</option>" : `<option>every</option><days every='${every}'/>`;
      break;
    case "weekly":
      pattern = `<option>every</option><weeks every='${every}'>${[...new Set(r.days)].sort((a, b) => a - b).map((d) => `<days>${d}</days>`).join("")}</weeks>`;
      break;
    default: {
      const name = r.period === "monthly" ? "months" : "years";
      const month = r.period === "yearly" ? ` month='${clamp(r.month, 1, 12)}'` : "";
      pattern = r.byWeekday
        ? `<option>weekday</option><${name} every='${every}'${month} week='${clamp(r.week, 1, 5)}' day='${clamp(r.weekday, 0, 6)}'/>`
        : `<option>day</option><${name} every='${every}'${month} day='${clamp(r.day, 1, 31)}'/>`;
    }
  }
  const endValue = r.end === "endBy" && r.endBy ? toMdy(r.endBy) : r.end === "endAfter" && r.endAfter ? String(Math.max(1, Math.round(r.endAfter))) : "";
  const end = endValue ? r.end : "noEnd";
  const datas = r.extra.length ? `<datas>${[...new Set(r.extra)].sort().map((d) => `<data>${toMdy(d)}</data>`).join("")}</datas>` : "<datas/>";
  return `<root><pattern><period>${r.period}</period>${pattern}</pattern><range><start>${r.start ? toMdy(r.start) : ""}</start><option>${end}</option><end>${endValue}</end></range>${datas}</root>`;
}

export interface Names {
  weekday(n: number): string;
  month(n: number): string;
  date(ymd: string): string;
}

const ORDINAL = ["", "first", "second", "third", "fourth", "last"];
const list = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/** A sentence that says what the pattern means, such as "Every month on day 8, from the agreement's start, until the agreement ends." */
export function describeRecurrence(r: Recurrence, names: Names, firstDayOfWeek = 1): string {
  const n = Math.max(1, r.every);
  const unit = (one: string, many: string) => (n === 1 ? `Every ${one}` : `Every ${n} ${many}`);
  let what: string;
  switch (r.period) {
    case "daily":
      what = r.dailyWeekdays ? "Every weekday" : unit("day", "days");
      break;
    case "weekly": {
      const ordered = [...new Set(r.days)].sort((a, b) => ((a - firstDayOfWeek + 7) % 7) - ((b - firstDayOfWeek + 7) % 7));
      what = `${unit("week", "weeks")} on ${list(ordered.map(names.weekday))}`;
      break;
    }
    case "monthly":
      what = `${unit("month", "months")} on ${r.byWeekday ? `the ${ORDINAL[r.week]} ${names.weekday(r.weekday)}` : `day ${r.day}`}`;
      break;
    default:
      what = `${unit("year", "years")} on ${r.byWeekday ? `the ${ORDINAL[r.week]} ${names.weekday(r.weekday)} of ${names.month(r.month)}` : `${r.day} ${names.month(r.month)}`}`;
  }
  const from = r.start ? `from ${names.date(r.start)}` : "from the agreement's start";
  const until = r.end === "endBy" && r.endBy ? `until ${names.date(r.endBy)}` : r.end === "endAfter" && r.endAfter ? `${r.endAfter} visit${r.endAfter === 1 ? "" : "s"}` : "until the agreement ends";
  const also = r.extra.length ? ` Also on ${list(r.extra.map(names.date))}.` : "";
  return `${what}, ${from}, ${until}.${also}`;
}
