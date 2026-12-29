// The minimum starting data an environment needs (build plan, "Package and starting data"):
// booking statuses (D10), requirement statuses, the Booking Setup Metadata row (D31), the
// Standard week work hour template (D03) and the Field Service Settings row for agreements
// (D41). Records are matched by name.
//
// The package imports this on first install only; seed.mjs applies it to a development
// environment. Fixed ids keep records the same across environments, so the package and
// later updates can recognise them.

import { OPTION_PREFIX as P } from "../schema/model.mjs";
import { timeValue } from "../schema/choices.mjs";

const BOOKING = { Proposed: P, Committed: P + 1, Canceled: P + 2 };
const FS = { Scheduled: P, InProgress: P + 1, Completed: P + 2, Canceled: P + 3 };
const REQ = { Active: P, Completed: P + 1, Canceled: P + 2 };

export const BOOKING_STATUSES = [
  { id: "6f1a0001-0000-4000-8000-000000000001", ofs_name: "Scheduled", ofs_status: BOOKING.Committed, ofs_fieldservicestatus: FS.Scheduled, ofs_statuscompletesworkorder: true, ofs_statuscolor: "#2B88D8", ofs_description: "The visit is planned." },
  { id: "6f1a0001-0000-4000-8000-000000000002", ofs_name: "In Progress", ofs_status: BOOKING.Committed, ofs_fieldservicestatus: FS.InProgress, ofs_statuscompletesworkorder: true, ofs_statuscolor: "#E3008C", ofs_description: "The technician is working on the visit." },
  { id: "6f1a0001-0000-4000-8000-000000000003", ofs_name: "Completed", ofs_status: BOOKING.Committed, ofs_fieldservicestatus: FS.Completed, ofs_statuscompletesworkorder: true, ofs_statuscolor: "#107C10", ofs_description: "The visit is done and the work is finished." },
  { id: "6f1a0001-0000-4000-8000-000000000004", ofs_name: "Canceled", ofs_status: BOOKING.Canceled, ofs_fieldservicestatus: FS.Canceled, ofs_statuscompletesworkorder: true, ofs_statuscolor: "#8A8886", ofs_description: "The visit won't happen. Its time is released." },
  { id: "6f1a0001-0000-4000-8000-000000000005", ofs_name: "Follow-up required", ofs_status: BOOKING.Committed, ofs_fieldservicestatus: FS.Completed, ofs_statuscompletesworkorder: false, ofs_statuscolor: "#8764B8", ofs_description: "The visit is done, but a return visit is needed." },
  // D52, BL21.15: Field Service's Traveling, as a status that counts as In Progress (D10). Start now sets it.
  { id: "6f1a0001-0000-4000-8000-000000000006", ofs_name: "Traveling", ofs_status: BOOKING.Committed, ofs_fieldservicestatus: FS.InProgress, ofs_statuscompletesworkorder: true, ofs_statuscolor: "#CA5010", ofs_description: "The technician is on the way to the visit." },
];

export const REQUIREMENT_STATUSES = [
  { id: "6f1a0002-0000-4000-8000-000000000001", ofs_name: "Active", ofs_status: REQ.Active },
  { id: "6f1a0002-0000-4000-8000-000000000002", ofs_name: "Completed", ofs_status: REQ.Completed },
  { id: "6f1a0002-0000-4000-8000-000000000003", ofs_name: "Canceled", ofs_status: REQ.Canceled },
];

export const BOOKING_SETUP_METADATA = {
  id: "6f1a0003-0000-4000-8000-000000000001",
  ofs_entitylogicalname: "ofs_workorder",
  committed: "Scheduled", canceled: "Canceled", completed: "Completed",
  requirementActive: "Active", requirementCompleted: "Completed", requirementCanceled: "Canceled",
  ofs_defaultbookingduration: null, // Microsoft documents no seeded value.
};

// Agreement settings (D41, BL16). Microsoft documents 7 days when nothing is set; the months
// ahead and the generation time are the project's starting values. Only the time of
// ofs_agreementrecordgeneration is used (time zone independent).
export const FIELD_SERVICE_SETTINGS = {
  id: "6f1a0006-0000-4000-8000-000000000001",
  ofs_name: "Field Service Settings",
  ofs_generatebookingdatesxmonthsinadvance: 12,
  ofs_generateagreementwoxdaysinadvance: 7,
  ofs_agreementrecordgeneration: "2000-01-01T02:00:00",
  ofs_autogeneratewoforagreementbooking: true,
  // D52, BL21.15: Start now sets Traveling.
  ofs_startnowstatus: BOOKING_STATUSES.find((s) => s.ofs_name === "Traveling"),
};

export const WORK_HOUR_TEMPLATES = [
  {
    id: "6f1a0004-0000-4000-8000-000000000001",
    ofs_name: "Standard week",
    ofs_description: "Monday to Friday, 08:00–16:00.",
    ofs_repeateverydays: 7,
    ofs_cyclestart: "2026-01-05", // A Monday, so Day 1 is Monday.
    rules: [
      { id: "6f1a0005-0000-4000-8000-000000000001", ofs_name: "Day 1–5 08:00–16:00", ofs_startday: 1, ofs_endday: 5, ofs_starttime: timeValue("08:00"), ofs_endtime: timeValue("16:00") },
    ],
  },
];
