# Time Off Request

**Design accepted (D03) · project owner · 27 November 2026.**

## A. General information

Time a resource is not available: vacation, sickness, a course, a doctor's appointment, or equipment under repair. It can be whole days or a few hours. Schema name `ofs_TimeOffRequest`, logical name `ofs_timeoffrequest`, user/team owned, mirroring `msdyn_timeoffrequest` (D22).

A request counts as soon as it is saved. There is no approval step, as in Field Service when a resource doesn't require time-off approval. [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_timeoffrequest) · [Time off requests](https://learn.microsoft.com/en-us/dynamics365/field-service/submit-approve-time-off-requests)

## B. Field definitions

Work hours are not migrated, so there is no migration column (project owner, 27 November 2026).

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Time Off Request | ofs_timeoffrequestid | GUID | Yes | Generated | — | msdyn_timeoffrequestid | |
| Name | ofs_name | Text, 100, primary name | Optional | None | — | msdyn_name | The reason, such as "Vacation". Technicians can read all time off, so keep it general. |
| Resource | ofs_resource | Lookup | Yes | None | ofs_bookableresource | msdyn_resource | In the technician app, the lookup view lists only the technician's own resource. |
| Start Time | ofs_starttime | Date and time, Time zone independent | Yes | None | — | msdyn_starttime (User Local) | The resource's local time. A whole day starts at 00:00. |
| End Time | ofs_endtime | Date and time, Time zone independent | Yes | None | — | msdyn_endtime (User Local) | The resource's local time. A whole day ends at 00:00 the next day. |
| Owner | ownerid | Owner | Yes | The creating user | systemuser / team | ownerid | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | An active request counts. Deactivating it withdraws it. |

Field Service columns not included: msdyn_approvedby and the resource's Time-Off Approval Required, because there is no approval; msdyn_duration, which Microsoft has deprecated; and msdyn_internalflags.

## C. Relationships

A resource has many time off requests. Deleting the resource deletes its requests.

## D. Choices and status values

None beyond Status.

## E. Business logic dependencies

- **Counts at once:** an active request removes its time from the resource's working hours (BL13.6).
- **Local time:** the times are the resource's local time, whoever types or reads them. A manager in another country types the technician's own times, and everyone sees the same values. Dataverse's standard "time zone independent" setting does this with no code (BL13.4).
- **No check that End Time is after Start Time:** a request that ends before it starts removes no time.
- **Who creates them:** technicians create their own in the technician app, also offline. Dispatchers and administrators create and change anyone's (BL13.14 and [security](../../07-technical-and-licensing/security-and-access.md)). This is configuration only.

## F. Design decisions

Field Service converts these columns to each viewer's time zone (User Local). A dispatcher entering time off for someone in another zone then has to convert in their head, and dates can show a day off. Keeping the resource's local time avoids that (D03).

## G. Open questions

None.
