using System;
using System.Linq;
using OpenFieldService.Plugins.Common;
using OpenFieldService.Plugins.Logic;

namespace OpenFieldService.Plugins
{
    /// <summary>
    /// Custom API ofs_BookCrew (BL20.3, BL20.5): books each member on the crew that day for one
    /// requirement, start and end, linked by the booking's Crew. With UpdateMembers, it brings an
    /// existing crew booking in line with the crew's members instead.
    /// </summary>
    public class BookCrew : OfsPlugin
    {
        public BookCrew(string unsecure, string secure) : base(typeof(BookCrew)) { }

        protected override void Execute(Run run)
        {
            var input = run.Context.InputParameters;
            var update = input.Contains("UpdateMembers") && input["UpdateMembers"] is bool b && b;
            var result = new Crews(run.User, run.System).Book(
                (Guid)input["RequirementId"], (Guid)input["CrewId"],
                ((DateTime)input["StartTime"]).ToUniversalTime(), ((DateTime)input["EndTime"]).ToUniversalTime(),
                update, run.Settings.Value, run.Statuses);
            run.Context.OutputParameters["BookingIds"] = string.Join(",", result.BookingIds.Select(id => id.ToString()));
            run.Context.OutputParameters["BookingCount"] = result.BookingIds.Count;
            run.Context.OutputParameters["CanceledCount"] = result.Canceled;
        }
    }
}
