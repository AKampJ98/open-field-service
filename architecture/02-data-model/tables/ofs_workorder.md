# Work Order

**Approved · project owner · 23 November 2026. Service Territory and preferred resources accepted and built with D44–D45 · 4 December 2026.**

## A. General information

| Property | Proposal |
| --- | --- |
| Display name / schema name / logical name | Work Order / `ofs_WorkOrder` / `ofs_workorder` |
| Purpose and feature | Record the requested service, customer and operational outcome. [Work Order Management](../../01-feature-analysis/work-order-management.md) |
| Origin and ownership | Custom Dataverse table, user/team owned. The owner is accountable for the record. Resource assignment belongs to a booking. Notes are enabled: the timeline holds the job's notes, including notes added from the booking form (D24). |
| Microsoft counterpart | `msdyn_workorder`, mapped migration, high priority. Column names mirror Microsoft's (D22). |
| Scope and review | MVP. Updated 22–23 November 2026 for D11, D12, D20–D22, D24 and work order priority. Approved by the project owner on 23 November 2026. The publisher prefix is `ofs` (D38). |

## B. Field definitions

Requiredness describes the proposed business rules across all entry points. Under D21 the table has no column that Field Service lacks. [Microsoft Work Order entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workorder)

| Display name | Logical name | Data type | Required | Default | Lookup target | Microsoft FS equivalent | Migration requirement | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Work Order | ofs_workorderid | GUID, primary key | Yes | Generated | — | msdyn_workorderid | Cross-reference | Use source environment and GUID to identify repeat imports. |
| Work Order Number | ofs_name | Autonumber text, 50 characters, primary name | Yes | Prefix plus sequence | — | msdyn_name | Preserve reference | Read-only after creation. Resolve collisions with existing destination numbers. Not required on the form: Dataverse fills it when the row is created. |
| Work Order Type | ofs_workordertype | Lookup | At creation | None | ofs_workordertype | msdyn_workordertype | Map type first | Determines account requiredness. |
| Service Account | ofs_serviceaccount | Lookup | When the selected type requires it | None | account | msdyn_serviceaccount | Resolve if populated | Built-in Dataverse Account. An optional type accepts a populated or blank lookup. |
| Billing Account | ofs_billingaccount | Lookup | Optional | None | account | msdyn_billingaccount | Resolve if populated | The account to bill. Empty means the Service Account (BL14.2, D35). |
| Reported By Contact | ofs_reportedbycontact | Lookup | Optional | None | contact | msdyn_reportedbycontact | Map | Person who reported the issue, including a householder with no account. The only contact lookup and the last address fallback (D12). |
| Work Order Summary | ofs_workordersummary | Multiline text, 8,000 | Optional (BL01.1, 25 November 2026) | None | — | msdyn_workordersummary | Transfer | The work requested. |
| Functional Location | ofs_functionallocation | Lookup | Optional | None | ofs_functionallocation | msdyn_functionallocation | Map location when present | Internal sites may have no account. |
| Street 1 / 2 / 3 | ofs_address1 / ofs_address2 / ofs_address3 | Three text columns, 250 each | As applicable | Resolved as one address | — | msdyn_address1 / msdyn_address2 / msdyn_address3 | Map each component | A manual street address can identify a one-off destination. |
| City | ofs_city | Text, 80 | As applicable | Same address source | — | msdyn_city | Map | |
| State Or Province | ofs_stateorprovince | Text, 50 | As applicable | Same address source | — | msdyn_stateorprovince | Map | |
| Postal Code | ofs_postalcode | Text, 20 | As applicable | Same address source | — | msdyn_postalcode | Map | Text, so leading zeroes survive. |
| Country/Region | ofs_country | Text, 80 | As applicable | Same address source | — | msdyn_country | Map | |
| Latitude / Longitude | ofs_latitude / ofs_longitude | Two floating-point columns, 5 decimals, −90 to 90 and −180 to 180 | Optional | Copied with the address | — | msdyn_latitude / msdyn_longitude | Map | Locates a site that has no street address. |
| Primary Incident Type | ofs_primaryincidenttype | Lookup | Optional | None | ofs_incidenttype | msdyn_primaryincidenttype | Map type first | Creates or updates the primary work order incident (D11). |
| Primary Incident Description | ofs_primaryincidentdescription | Multiline text, 8,000 | Optional | From incident type | — | msdyn_primaryincidentdescription | Transfer | Kept in step with the primary incident. |
| Primary Incident Estimated Duration | ofs_primaryincidentestimatedduration | Whole number, minutes | Optional | From incident type | — | msdyn_primaryincidentestimatedduration | Map | Can inform the primary requirement's duration. |
| Primary Incident Customer Asset | ofs_customerasset | Lookup | Optional | None | ofs_customerasset | msdyn_customerasset | Map asset first | The primary incident's asset. Further assets sit on work order incidents (D11). The lookup shows the service account's assets through standard lookup filtering (BL12). |
| Agreement | ofs_agreement | Lookup | Optional | Set when the work order is generated from an agreement (BL16.9) | ofs_agreement | msdyn_agreement | Map agreement first | The agreement the work order came from (D41). Read-only on the form. |
| Case | ofs_servicerequest | Lookup | Optional | Set when the work order is made from a case (BL22.4) | ofs_case | msdyn_servicerequest | Map case first | The case the work order came from (D53). Hidden on the form while empty (BL22.7); technicians read the case from it. Deleting the case clears it. |
| Service Territory | ofs_serviceterritory | Lookup | Optional | From the address's postal code, otherwise the service account (BL18.2) | territory | msdyn_serviceterritory | Map territory first | Copied to the requirement (BL18.3). |
| Priority | ofs_priority | Lookup | Optional | None | ofs_priority | msdyn_priority | Map priority first | Proposed: copied to the primary requirement. |
| System Status | ofs_systemstatus | Choice | Yes | Unscheduled | — | msdyn_systemstatus | Map by label | Operational stage, independent of row activation. |
| Substatus | ofs_substatus | Lookup | Recommended | None | ofs_workordersubstatus | msdyn_substatus | Map substatus first | Extra detail on the system status (D32). Standard lookup with no logic (BL06.6). |
| Completed On | ofs_completedon | Date and time, User Local | On operational completion | Derived completion instant | — | msdyn_completedon | Reconcile | For booked work, the latest qualifying visit end. |
| Closed On | ofs_timeclosed | Date and time, User Local | On cancellation | Cancellation instant | — | msdyn_timeclosed | Preserve instant | |
| Closed By | ofs_closedby | Lookup | On cancellation | User canceling the job | systemuser | msdyn_closedby | Preserve attribution | |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve ownership | Use an eligible destination owner. |
| Status / Status Reason | statecode / statuscode | Platform State / Status Reason | Yes | Active and its default reason | — | statecode / statuscode | Resolve separately | Govern activation or retirement of the row. |
| Created On / Modified On | createdon / modifiedon | System date and time | Yes | Platform | — | createdon / modifiedon | Preserve source creation time | Destination import time may differ. |

Removed under D21 because Field Service has no such column: Address source and Closure note. A cancellation reason or job outcome is recorded as a note on the work order timeline (D24).

Field Service columns not included: msdyn_instructions, msdyn_pricelist, msdyn_taxable, msdyn_preferredresource (preferences are rows, D45), msdyn_timewindowstart / msdyn_timewindowend, msdyn_datewindowstart / msdyn_datewindowend, msdyn_timefrompromised / msdyn_timetopromised, msdyn_parentworkorder, msdyn_servicerequest, msdyn_supportcontact, msdyn_totalestimatedduration, msdyn_worklocation.

## C. Relationships

Each order references one required work order type, one owner and zero or one service account according to the type. Functional location, reported-by contact, primary incident type and primary incident customer asset each have zero or one reference per order. Restrict deletion of referenced business records and use deactivation where appropriate. Resolve ownership explicitly when a person leaves the organization.

A work order made from a [case](ofs_case.md) keeps it in Case, and the case's ticked [case assets](ofs_caseasset.md) become its incidents (D53, [BL22](../../03-business-logic/bl22-cases.md)).

A work order can have its own [preferred resources](ofs_requirementresourcepreference.md) (D45, [BL19](../../03-business-logic/bl19-preferred-resources.md)), shown as a subgrid; its customer's preferred resources count too.

| Child of work order | Cardinality and purpose | Destination counterpart |
| --- | --- | --- |
| [Work Order Incident](ofs_workorderincident.md) | Zero to many. Each incident has an incident type and may reference its own asset (D11). At most one is primary. | Work Order Incident |
| [Resource Requirement](ofs_resourcerequirement.md) | One generated primary, plus zero or more additional requirements (D08). | Resource Requirement |
| [Bookable Resource Booking](ofs_bookableresourcebooking.md) | Zero to many. Each visit references one requirement and one resource. Visits may overlap (D09). | Bookable Resource Booking |
| [Work Order Product](ofs_workorderproduct.md) | Zero to many. Added directly or from an incident type (D11). | Work Order Product |
| [Work Order Service](ofs_workorderservice.md) | Zero to many. Added directly or from an incident type (D11). | Work Order Service |
| [Work Order Service Task](ofs_workorderservicetask.md) | Zero to many. Added directly or from an incident type. Required tasks affect completion. | Work Order Service Task |
| Note (annotation) | Zero to many timeline notes, including notes entered on the booking form (D24). | Notes regarding the work order |

Retain orders with service history and prevent cascading deletion of child records. Changing a work order owner preserves booking resource assignment. Access follows the security roles, with no sharing ([security and access](../../07-technical-and-licensing/security-and-access.md), D29).

## D. Choices and status values

System Status uses Field Service's labels. Its numeric values come from the project publisher's option-value prefix, not Microsoft's (D20). Migration maps by label:

| Label | When to use it | Microsoft value |
| --- | --- | --- |
| Unscheduled | New order, canceled-only visits or follow-up awaiting a new visit. | 690970000 |
| Scheduled | Booked work awaiting the start of service. | 690970001 |
| In Progress | Work is underway, including an order with one completed visit and another scheduled. | 690970002 |
| Completed | Qualifying visits have finished and the booking status permits job completion. | 690970003 |
| Posted | A dispatcher or administrator hands a completed job over for billing, which creates its invoice basis. Final, as in Field Service (BL14). | 690970004 |
| Canceled | Authorized user cancels the job explicitly. | 690970005 |

Posted creates the invoice basis for the ERP (D35, [BL14](../../03-business-logic/bl14-invoice-basis.md)). When importing into Field Service, set its Work Order Invoice Creation to Never first, so posted work orders don't create invoices again. [Microsoft status behavior](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status)

## E. Business logic dependencies

Detailed rules: [BL01](../../03-business-logic/bl01-work-order-intake.md), [BL02](../../03-business-logic/bl02-service-address.md), [BL03](../../03-business-logic/bl03-incidents-and-templates.md), [BL06](../../03-business-logic/bl06-work-order-status.md), [BL07](../../03-business-logic/bl07-cancel-and-close.md), [BL14](../../03-business-logic/bl14-invoice-basis.md).

| Trigger | Inputs and checks | Expected outcome |
| --- | --- | --- |
| Create or edit intake | Authorized writer, active type on new selection, summary and type-specific account rule | Create as Unscheduled and generate the primary requirement once. A valid optional-type order can have a blank account. |
| Add or change incidents | Incident type, optional asset and the primary flag | Copy the incident type's products, services and service tasks to the work order, linked to the incident and its asset, as Field Service does (D11). Keep the primary incident in step with the order's primary incident fields. |
| Resolve on-site destination | Direct address, functional location address, service account address, then reported-by contact address (D12) | Use the first usable address as one unit, with its latitude and longitude where present. ([BL02](../../03-business-logic/bl02-service-address.md)) |
| Change account, location or type | Check affected relations | The new source's address replaces the old one (BL02.3). A newly required account must be filled in before the form saves (BL01.2). Preserve previously confirmed history. |
| Book, reschedule or cancel a visit | Consider all bookings on the order | Recalculate the operational stage. Canceling the only booking returns the job to Unscheduled. Explicit cancellation of the order is a separate action. |
| Finish a visit | Booking status, outcome note and outstanding tasks | A completing status may complete the job. Follow-up required returns it to scheduling. For multiple bookings evaluate the aggregate. Keep the individual visit history. |
| Review or cancel | Dispatcher cancels, or completes a job with no open visits | Scheduled bookings are canceled, Closed By and Closed On are set, and the reason is saved as a timeline note ([BL07](../../03-business-logic/bl07-cancel-and-close.md)). A review does not post financial transactions. |
| Post | A dispatcher or administrator posts a Completed work order | Its invoice basis is created from the used lines, and it stays Posted ([BL14](../../03-business-logic/bl14-invoice-basis.md)). |
| Concurrent changes | Closure coincides with a booking or task change | Re-evaluate the current job and related bookings before accepting the update. |

[Booking Status](ofs_bookingstatus.md) distinguishes a status that completes the job from Follow-up required (D10), as Microsoft's Partially Completed example does.

## F. Design decisions and migration differences

- A custom job record supports independent intake and dispatch on Power Apps Premium alone (D01). Names mirror Field Service (D22), and no column is added that Field Service lacks (D21).
- One primary incident customer asset plus work order incidents for further assets (D11). Case conversion and price lists are outside the MVP. Agreements generate work orders (D41, BL16). Posting creates an invoice basis for the ERP (D35).
- Field Service requires a price list and the taxable flag on its work order. Migration needs an approved destination price list default. Include tax configuration, owner resolution and status-triggered behavior in migration preparation. [Microsoft creation guide](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order)
- If the target generates a different number, retain the original reference. Migrate timeline notes with the work order. [Migration register](../../06-migration/README.md)

## G. Open questions for the reviewer

1. **Closed 28 November 2026:** no address part is required, as in Field Service. Campuses use functional locations with buildings and rooms as child locations, and rural sites use coordinates on their location ([BL02](../../03-business-logic/bl02-service-address.md)).
2. **Closed 27 November 2026:** yes. With only a Follow-up required booking left, the job returns to Unscheduled ([BL06](../../03-business-logic/bl06-work-order-status.md), BL06.2).
3. **Closed 27 November 2026:** the first incident added becomes primary, or the one set in Primary Incident Type ([BL03](../../03-business-logic/bl03-incidents-and-templates.md), BL03.1–BL03.3).

None remain open.
