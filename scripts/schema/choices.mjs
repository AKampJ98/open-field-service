// Global choices: used by more than one column. Labels follow Field Service; values
// come from the publisher prefix (D20). Time of Day encodes the minutes (D03).

import { options, OPTION_PREFIX } from "./model.mjs";

const timeOfDay = [];
for (let m = 0; m < 24 * 60; m += 15) {
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  timeOfDay.push({ value: OPTION_PREFIX + m, label: `${hh}:${mm}` });
}

export const GLOBAL_CHOICES = [
  {
    name: "ofs_systemstatus",
    display: "System Status",
    description: "Work order system status, shared by Work Order and Work Order Substatus (D20, D35).",
    options: options(["Unscheduled", "Scheduled", "In Progress", "Completed", "Posted", "Canceled"]),
  },
  {
    name: "ofs_linestatus",
    display: "Line Status",
    description: "Estimated or Used, on work order products and services (BL08).",
    options: options(["Estimated", "Used"]),
  },
  {
    name: "ofs_agreementsystemstatus",
    display: "Agreement System Status",
    description: "Agreement system status, shared by Agreement and Agreement Substatus (D41).",
    options: options(["Estimate", "Active", "Expired", "Canceled"]),
  },
  {
    name: "ofs_timeofday",
    display: "Time of Day",
    description: "15-minute times of day. Value = prefix × 10,000 + minutes after midnight (D03).",
    options: timeOfDay,
  },
];

// Values used by logic and defaults.
export const SYSTEM_STATUS = { Unscheduled: OPTION_PREFIX, Scheduled: OPTION_PREFIX + 1, InProgress: OPTION_PREFIX + 2, Completed: OPTION_PREFIX + 3, Posted: OPTION_PREFIX + 4, Canceled: OPTION_PREFIX + 5 };
export const LINE_STATUS = { Estimated: OPTION_PREFIX, Used: OPTION_PREFIX + 1 };
export const AGREEMENT_STATUS = { Estimate: OPTION_PREFIX, Active: OPTION_PREFIX + 1, Expired: OPTION_PREFIX + 2, Canceled: OPTION_PREFIX + 3 };
export const BOOKING_DATE_STATUS = { Active: OPTION_PREFIX, Processed: OPTION_PREFIX + 1, Canceled: OPTION_PREFIX + 2 };
export const timeValue = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return OPTION_PREFIX + h * 60 + m; };
