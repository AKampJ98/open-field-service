// Written by scripts/package/starting-data.mjs from scripts/data/starting-data.mjs. Don't edit by hand.
using System;
using System.Collections.Generic;
using Microsoft.Xrm.Sdk;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>The starting data, the same records and ids the package imports, in import order.</summary>
    internal static class StartingData
    {
        public static IEnumerable<Entity> Records()
        {
            yield return new Entity("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000001"))
            {
                ["ofs_name"] = "Scheduled",
                ["ofs_status"] = new OptionSetValue(583120001),
                ["ofs_fieldservicestatus"] = new OptionSetValue(583120000),
                ["ofs_statuscompletesworkorder"] = true,
                ["ofs_statuscolor"] = "#2B88D8",
                ["ofs_description"] = "The visit is planned.",
            };
            yield return new Entity("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000002"))
            {
                ["ofs_name"] = "In Progress",
                ["ofs_status"] = new OptionSetValue(583120001),
                ["ofs_fieldservicestatus"] = new OptionSetValue(583120001),
                ["ofs_statuscompletesworkorder"] = true,
                ["ofs_statuscolor"] = "#E3008C",
                ["ofs_description"] = "The technician is working on the visit.",
            };
            yield return new Entity("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000003"))
            {
                ["ofs_name"] = "Completed",
                ["ofs_status"] = new OptionSetValue(583120001),
                ["ofs_fieldservicestatus"] = new OptionSetValue(583120002),
                ["ofs_statuscompletesworkorder"] = true,
                ["ofs_statuscolor"] = "#107C10",
                ["ofs_description"] = "The visit is done and the work is finished.",
            };
            yield return new Entity("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000004"))
            {
                ["ofs_name"] = "Canceled",
                ["ofs_status"] = new OptionSetValue(583120002),
                ["ofs_fieldservicestatus"] = new OptionSetValue(583120003),
                ["ofs_statuscompletesworkorder"] = true,
                ["ofs_statuscolor"] = "#8A8886",
                ["ofs_description"] = "The visit won't happen. Its time is released.",
            };
            yield return new Entity("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000005"))
            {
                ["ofs_name"] = "Follow-up required",
                ["ofs_status"] = new OptionSetValue(583120001),
                ["ofs_fieldservicestatus"] = new OptionSetValue(583120002),
                ["ofs_statuscompletesworkorder"] = false,
                ["ofs_statuscolor"] = "#8764B8",
                ["ofs_description"] = "The visit is done, but a return visit is needed.",
            };
            yield return new Entity("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000006"))
            {
                ["ofs_name"] = "Traveling",
                ["ofs_status"] = new OptionSetValue(583120001),
                ["ofs_fieldservicestatus"] = new OptionSetValue(583120001),
                ["ofs_statuscompletesworkorder"] = true,
                ["ofs_statuscolor"] = "#CA5010",
                ["ofs_description"] = "The technician is on the way to the visit.",
            };
            yield return new Entity("ofs_requirementstatus", new Guid("6f1a0002-0000-4000-8000-000000000001"))
            {
                ["ofs_name"] = "Active",
                ["ofs_status"] = new OptionSetValue(583120000),
            };
            yield return new Entity("ofs_requirementstatus", new Guid("6f1a0002-0000-4000-8000-000000000002"))
            {
                ["ofs_name"] = "Completed",
                ["ofs_status"] = new OptionSetValue(583120001),
            };
            yield return new Entity("ofs_requirementstatus", new Guid("6f1a0002-0000-4000-8000-000000000003"))
            {
                ["ofs_name"] = "Canceled",
                ["ofs_status"] = new OptionSetValue(583120002),
            };
            yield return new Entity("ofs_bookingsetupmetadata", new Guid("6f1a0003-0000-4000-8000-000000000001"))
            {
                ["ofs_entitylogicalname"] = "ofs_workorder",
                ["ofs_defaultbookingcommittedstatus"] = new EntityReference("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000001")),
                ["ofs_defaultbookingcanceledstatus"] = new EntityReference("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000004")),
                ["ofs_defaultbookingcompletedstatus"] = new EntityReference("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000003")),
                ["ofs_defaultrequirementactivestatus"] = new EntityReference("ofs_requirementstatus", new Guid("6f1a0002-0000-4000-8000-000000000001")),
                ["ofs_defaultrequirementcompletedstatus"] = new EntityReference("ofs_requirementstatus", new Guid("6f1a0002-0000-4000-8000-000000000002")),
                ["ofs_defaultrequirementcanceledstatus"] = new EntityReference("ofs_requirementstatus", new Guid("6f1a0002-0000-4000-8000-000000000003")),
            };
            yield return new Entity("ofs_workhourtemplate", new Guid("6f1a0004-0000-4000-8000-000000000001"))
            {
                ["ofs_name"] = "Standard week",
                ["ofs_description"] = "Monday to Friday, 08:00–16:00.",
                ["ofs_repeateverydays"] = 7,
                ["ofs_cyclestart"] = new DateTime(2026, 1, 5, 0, 0, 0, DateTimeKind.Unspecified),
            };
            yield return new Entity("ofs_calendarrule", new Guid("6f1a0005-0000-4000-8000-000000000001"))
            {
                ["ofs_name"] = "Day 1–5 08:00–16:00",
                ["ofs_startday"] = 1,
                ["ofs_endday"] = 5,
                ["ofs_starttime"] = new OptionSetValue(583120480),
                ["ofs_endtime"] = new OptionSetValue(583120960),
                ["ofs_workhourtemplate"] = new EntityReference("ofs_workhourtemplate", new Guid("6f1a0004-0000-4000-8000-000000000001")),
            };
            yield return new Entity("ofs_fieldservicesetting", new Guid("6f1a0006-0000-4000-8000-000000000001"))
            {
                ["ofs_name"] = "Field Service Settings",
                ["ofs_generatebookingdatesxmonthsinadvance"] = 12,
                ["ofs_generateagreementwoxdaysinadvance"] = 7,
                ["ofs_agreementrecordgeneration"] = new DateTime(2000, 1, 1, 2, 0, 0, DateTimeKind.Unspecified),
                ["ofs_autogeneratewoforagreementbooking"] = true,
                ["ofs_startnowstatus"] = new EntityReference("ofs_bookingstatus", new Guid("6f1a0001-0000-4000-8000-000000000006")),
            };
        }
    }
}
