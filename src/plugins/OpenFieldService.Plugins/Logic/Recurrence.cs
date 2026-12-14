using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Xml.Linq;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>
    /// BL16.17: an agreement booking setup's Recurrence Settings, in Field Service's recurrence
    /// XML as the project reads it (architecture/05-custom-architecture/agreements.md):
    /// <code>&lt;root&gt;&lt;pattern&gt;&lt;period&gt;weekly&lt;/period&gt;&lt;option&gt;every&lt;/option&gt;&lt;weeks every='1'&gt;&lt;days&gt;1&lt;/days&gt;&lt;/weeks&gt;&lt;/pattern&gt;
    /// &lt;range&gt;&lt;start&gt;08/01/2020&lt;/start&gt;&lt;option&gt;endAfter&lt;/option&gt;&lt;end&gt;10&lt;/end&gt;&lt;/range&gt;&lt;datas/&gt;&lt;/root&gt;</code>
    /// Weekdays are 0 = Sunday to 6 = Saturday; dates are MM/dd/yyyy. The recurrence editor
    /// (src/controls/AgreementRecurrence) writes the same format.
    /// </summary>
    public sealed class Recurrence
    {
        private const int MaxSteps = 20000; // a guard against a pattern that never ends

        public string Period { get; private set; } = "weekly";
        public string Option { get; private set; } = "every";
        public int Every { get; private set; } = 1;
        public HashSet<DayOfWeek> Days { get; } = new HashSet<DayOfWeek>();
        public int Day { get; private set; } = 1;
        /// <summary>1–4, or 5 for the last such weekday of the month.</summary>
        public int Week { get; private set; } = 1;
        public DayOfWeek Weekday { get; private set; } = DayOfWeek.Monday;
        public int Month { get; private set; } = 1;
        public DateTime? Start { get; private set; }
        public string EndOption { get; private set; } = "noEnd";
        public DateTime? EndBy { get; private set; }
        public int? EndAfter { get; private set; }
        public List<DateTime> Extra { get; } = new List<DateTime>();

        private static readonly string[] DateFormats = { "MM/dd/yyyy", "M/d/yyyy", "yyyy-MM-dd" };

        /// <summary>Reads the XML, or returns null when it is empty or can't be read, so a bad value never stops other work.</summary>
        public static Recurrence Parse(string xml)
        {
            if (string.IsNullOrWhiteSpace(xml)) return null;
            try
            {
                var root = XElement.Parse(xml);
                var pattern = root.Element("pattern");
                if (pattern == null) return null;
                var r = new Recurrence
                {
                    Period = ((string)pattern.Element("period") ?? "").Trim().ToLowerInvariant(),
                    Option = ((string)pattern.Element("option") ?? "every").Trim(),
                };
                switch (r.Period)
                {
                    case "daily":
                        r.Every = Positive(pattern.Element("days")?.Attribute("every"));
                        break;
                    case "weekly":
                        var weeks = pattern.Element("weeks");
                        r.Every = Positive(weeks?.Attribute("every"));
                        foreach (var d in weeks?.Elements("days") ?? Enumerable.Empty<XElement>())
                        {
                            if (int.TryParse(d.Value.Trim(), out var n) && n >= 0 && n <= 6) r.Days.Add((DayOfWeek)n);
                        }
                        if (r.Days.Count == 0) return null;
                        break;
                    case "monthly":
                        var months = pattern.Element("months");
                        r.Every = Positive(months?.Attribute("every"));
                        ReadDay(r, months);
                        break;
                    case "yearly":
                        var years = pattern.Element("years");
                        r.Every = Positive(years?.Attribute("every"));
                        r.Month = Clamp(Int(years?.Attribute("month"), 1), 1, 12);
                        ReadDay(r, years);
                        break;
                    default:
                        return null;
                }
                var range = root.Element("range");
                r.Start = ParseDate((string)range?.Element("start"));
                r.EndOption = ((string)range?.Element("option") ?? "noEnd").Trim();
                var end = ((string)range?.Element("end") ?? "").Trim();
                if (r.EndOption == "endBy") r.EndBy = ParseDate(end);
                else if (r.EndOption == "endAfter" && int.TryParse(end, out var count) && count > 0) r.EndAfter = count;
                foreach (var d in root.Element("datas")?.Elements("data") ?? Enumerable.Empty<XElement>())
                {
                    var date = ParseDate(d.Value);
                    if (date.HasValue) r.Extra.Add(date.Value);
                }
                return r;
            }
            catch (Exception)
            {
                return null;
            }
        }

        /// <summary>
        /// The visit days, in order, that fall within the agreement's Start Date and End Date.
        /// "End after N" counts visits from the pattern's start; extra dates count only with a pattern.
        /// </summary>
        public IList<DateTime> Dates(DateTime agreementStart, DateTime agreementEnd)
        {
            var start = (Start ?? agreementStart).Date;
            var end = agreementEnd.Date;
            if (EndOption == "endBy" && EndBy.HasValue && EndBy.Value.Date < end) end = EndBy.Value.Date;
            var result = new SortedSet<DateTime>();
            var counted = 0;
            foreach (var d in PatternDates(start, end))
            {
                if (EndAfter.HasValue && counted >= EndAfter.Value) break;
                counted++;
                if (d >= agreementStart.Date && d <= agreementEnd.Date) result.Add(d);
            }
            foreach (var d in Extra)
            {
                if (d.Date >= agreementStart.Date && d.Date <= agreementEnd.Date) result.Add(d.Date);
            }
            return result.ToList();
        }

        private IEnumerable<DateTime> PatternDates(DateTime start, DateTime end)
        {
            var steps = 0;
            switch (Period)
            {
                case "daily":
                    if (Option == "weekdays")
                    {
                        for (var d = start; d <= end && steps++ < MaxSteps; d = d.AddDays(1))
                            if (d.DayOfWeek != DayOfWeek.Saturday && d.DayOfWeek != DayOfWeek.Sunday) yield return d;
                    }
                    else
                    {
                        for (var d = start; d <= end && steps++ < MaxSteps; d = d.AddDays(Every)) yield return d;
                    }
                    break;
                case "weekly":
                    // Weeks are counted from the week of the start, weeks starting on Sunday.
                    for (var week = start.AddDays(-(int)start.DayOfWeek); week <= end && steps++ < MaxSteps; week = week.AddDays(7 * Every))
                    {
                        for (var i = 0; i < 7; i++)
                        {
                            var d = week.AddDays(i);
                            if (d >= start && d <= end && Days.Contains(d.DayOfWeek)) yield return d;
                        }
                    }
                    break;
                case "monthly":
                    for (var m = new DateTime(start.Year, start.Month, 1); m <= end && steps++ < MaxSteps; m = m.AddMonths(Every))
                    {
                        var d = DayInMonth(m.Year, m.Month);
                        if (d >= start && d <= end) yield return d;
                    }
                    break;
                case "yearly":
                    for (var y = start.Year; y <= end.Year && steps++ < MaxSteps; y += Every)
                    {
                        var d = DayInMonth(y, Month);
                        if (d >= start && d <= end) yield return d;
                    }
                    break;
            }
        }

        private DateTime DayInMonth(int year, int month)
        {
            if (Option == "weekday") return NthWeekday(year, month, Week, Weekday);
            return new DateTime(year, month, Math.Min(Day, DateTime.DaysInMonth(year, month)));
        }

        public static DateTime NthWeekday(int year, int month, int week, DayOfWeek weekday)
        {
            if (week >= 5)
            {
                var last = new DateTime(year, month, DateTime.DaysInMonth(year, month));
                return last.AddDays(-(((int)last.DayOfWeek - (int)weekday + 7) % 7));
            }
            var first = new DateTime(year, month, 1);
            return first.AddDays(((int)weekday - (int)first.DayOfWeek + 7) % 7 + 7 * (week - 1));
        }

        private static void ReadDay(Recurrence r, XElement element)
        {
            if (r.Option == "weekday")
            {
                r.Week = Clamp(Int(element?.Attribute("week"), 1), 1, 5);
                r.Weekday = (DayOfWeek)Clamp(Int(element?.Attribute("day"), 1), 0, 6);
            }
            else
            {
                r.Option = "day";
                r.Day = Clamp(Int(element?.Attribute("day"), 1), 1, 31);
            }
        }

        private static DateTime? ParseDate(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return null;
            return DateTime.TryParseExact(value.Trim(), DateFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d.Date : (DateTime?)null;
        }

        private static int Int(XAttribute attribute, int fallback) => int.TryParse((string)attribute, out var n) ? n : fallback;
        private static int Positive(XAttribute attribute) => Math.Max(1, Int(attribute, 1));
        private static int Clamp(int value, int min, int max) => Math.Max(min, Math.Min(max, value));
    }
}
