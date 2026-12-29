# Resource Requirement

**Approved · project owner · 23 November 2026. Territory accepted and built with D44 · 4 December 2026. Assigned To, Assigned On and Open for Pickup added for flexible planning (D52) · 17 December 2026.**

## A. General information

**Scheduling model accepted under D08. Updated 22 November 2026.** A requirement describes the demand. A booking assigns one resource for a time interval against that demand. Schema name `ofs_ResourceRequirement`, logical name `ofs_resourcerequirement`, user/team owned, mirroring `msdyn_resourcerequirement` (D22). The core app uses this project table, not Microsoft's (D01). [Microsoft requirement types](https://learn.microsoft.com/en-us/dynamics365/field-service/scheduling-requirement-types)

**What Is Primary means.** Field Service creates one requirement automatically for each work order and marks it primary. It is the work order's own scheduling demand: its duration, dates and location follow the work order. Further requirements on the same job are not primary. They cover extra demand, for example a second resource. A work order therefore has exactly one primary requirement.

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Resource Requirement | ofs_resourcerequirementid | GUID | Yes | Generated | — | msdyn_resourcerequirementid | Cross-reference | Identifies demand across repeat bookings. |
| Name | ofs_name | Text, 100 | Recommended | Work order number for the generated primary | — | msdyn_name | Map | Dispatcher-facing label. |
| Work Order | ofs_workorder | Lookup | For job-related demand | Originating order | ofs_workorder | msdyn_workorder | Resolve job | Standalone requirements have none. |
| Is Primary | ofs_isprimary | Yes/No | Yes | Yes for the generated requirement, otherwise No | — | msdyn_isprimary | Map | Exactly one primary per work order. |
| Duration | ofs_duration | Whole number, minutes | For demand estimates | From the work order's incidents | — | msdyn_duration | Map | Estimated demand, independent of actual labor. |
| From Date / To Date | ofs_fromdate / ofs_todate | Two date-only columns | Optional | None | — | msdyn_fromdate / msdyn_todate | Map | Planning range. |
| Work Location | ofs_worklocation | Choice | Yes | Onsite | — | msdyn_worklocation | Map by label | Onsite, Facility or Location Agnostic. |
| Status | ofs_status | Lookup | Yes | The active status for Active | ofs_requirementstatus | msdyn_status | Map by status and name | Requirement status record. |
| Priority | ofs_priority | Lookup | Optional | None | ofs_priority | msdyn_priority | Map priority first | Shown on the board. The primary requirement takes the work order's priority. |
| Territory | ofs_territory | Lookup | Optional | The work order's Service Territory (BL18.3) | territory | msdyn_territory | Map territory first | Filters the board's requirement list and becomes a Find availability chip (BL18.6–BL18.7). |
| Assigned To | ofs_assignedto | Lookup | Optional | None | ofs_bookableresource | — (D52) | Map to a Must choose from preference | Flexible planning (BL21.2): the technician who does the job by its To Date and picks the time. Set by the board, an agreement or Take on the phone. |
| Assigned On | ofs_assignedon | Date and time | Optional | When Assigned To was last set (BL21.2) | — | — (D52) | Map | Shows a job as new in the technician app for a day. |
| Open for Pickup | ofs_openforpickup | Yes/No | Yes | No | — | — (D52) | Map | Offered to every technician who may do it (BL21.4). Cleared when someone is assigned. |
| Owner | ownerid | Owner | Yes | Creating user or owning team | systemuser / team | ownerid | Resolve | Access follows Dataverse roles. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Row administration. |

Field Service columns not included: msdyn_timewindowstart / msdyn_timewindowend, msdyn_timezonefortimewindow, msdyn_timefrompromised / msdyn_timetopromised, msdyn_latitude / msdyn_longitude, msdyn_fulfilledduration / msdyn_proposedduration / msdyn_remainingduration, msdyn_allocationmethod, msdyn_effort, msdyn_resourcetype, msdyn_requirementgroupid and the template and appointment columns. [Field Service reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_resourcerequirement)

## C. Relationships

One work order generates one primary requirement. Additional requirements can describe independently scheduled work. Each requirement can have many bookings, including overlapping bookings for different resources or repeat bookings for the same resource. Each booking references one requirement. Its work order, when present, must agree with that requirement. A work order incident can reference the requirement that schedules it. Each requirement references one [Requirement Status](ofs_requirementstatus.md) and optionally one [Priority](ofs_priority.md). It can have many [Requirement Characteristics](ofs_requirementcharacteristic.md), copied from its incidents' types or added by hand (D36).

## D. Choices and status values

Work Location labels follow Field Service: Onsite, Facility, Location Agnostic. Numeric values come from the project publisher's prefix (D20). Migration maps by label to Microsoft's 690970000, 690970001 and 690970002. Requirement status is a record whose Requirement Status choice is Active, Completed or Canceled.

## E. Business logic dependencies

Generate the primary requirement once, including on retries. Keep its duration, dates and work location in step with the work order. Preserve independently entered requirements. Set the status to Completed when the work order completes and to Canceled when it is canceled. A manual booking or move selects the requirement, resource and interval. Two intentional submissions at the same time can create two bookings. Incidents copy their type's characteristics to the requirement ([BL03](../../03-business-logic/bl03-incidents-and-templates.md), BL03.5).

## F. Design and migration decisions

Import or identify the work order first. Match its generated primary requirement before creating additional requirements. Match requirement statuses and priorities first. Reconcile primary count, requirement-to-booking links and planned minutes after a repeat import.

## G. Open research

Grouped requirements and promise windows are not included. They can be added from the Field Service structure later. Characteristics are included without ratings (D36, 27 November 2026).
