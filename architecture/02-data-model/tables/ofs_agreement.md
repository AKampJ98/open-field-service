# Agreement

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

A contract to do recurring work for a customer between two dates, such as a monthly inspection. Its booking setups say what work is done and when, and the agreement generates the work orders (D41, [BL16](../../03-business-logic/bl16-agreements.md)). Schema name `ofs_Agreement`, logical name `ofs_agreement`, user/team owned, mirroring `msdyn_agreement` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreement) · [Agreements overview](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-customer-agreements)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement | ofs_agreementid | GUID | Yes | Generated | — | msdyn_agreementid | Cross-reference | |
| Agreement Number | ofs_name | Autonumber text, 100, primary name | Yes | Prefix plus sequence, such as AGR-000123 | — | msdyn_name | Preserve reference | Not required on the form: Dataverse fills it when the row is created. |
| Service Account | ofs_serviceaccount | Lookup | Yes | None | account | msdyn_serviceaccount | Resolve account | The customer where the work is done. Copied to generated work orders (BL16.9). |
| Billing Account | ofs_billingaccount | Lookup | Optional | None | account | msdyn_billingaccount | Resolve if populated | Copied to generated work orders. Empty means the Service Account (BL14.2). |
| Start Date | ofs_startdate | Date only | Yes | None | — | msdyn_startdate | Map | The first day a booking date can fall on. |
| End Date | ofs_enddate | Date only | Yes | None | — | msdyn_enddate | Map | The last day. On or after Start Date (BL16.1). After it the agreement becomes Expired (BL16.8). |
| System Status | ofs_systemstatus | Choice: Estimate, Active, Expired, Canceled | Yes | Estimate | — | msdyn_systemstatus | Map by label | Only Active agreements generate booking dates and work orders (BL16.5–BL16.8). |
| Substatus | ofs_substatus | Lookup | Optional | None | ofs_agreementsubstatus | msdyn_substatus | Map substatus first | Extra detail on the system status. Standard lookup with no logic (BL16.2). |
| Description | ofs_description | Text, 200 | Optional | None | — | msdyn_description | Transfer | |
| Agreement Details | ofs_agreementdetails | Multiline text, 4,000 | Optional | None | — | msdyn_agreementdetails | Transfer | The terms or scope, for the office. |
| Record Generation Time | ofs_agreementrecordgeneration | Date and time, time zone independent | Optional | None | — | msdyn_agreementrecordgeneration | Map | Only the time is used, and the form shows only a time: when this agreement's work orders are generated each day, in the owner's time zone. Empty uses Agreement Record Generation Timing in [Field Service Settings](ofs_fieldservicesetting.md) (BL16.8). |
| Date Canceled | ofs_datecanceled | Date only | Optional | Set when canceled | — | msdyn_datecanceled | Map | Read-only on the form (BL16.13). |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | Generated work orders get this owner. Its time zone decides the generation time. For a team, the team administrator's time zone (BL16.8). |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Deactivating hides an old agreement. System Status, not the row's state, drives the logic. |

Field Service columns not included: msdyn_pricelist, msdyn_salestaxcode, msdyn_taxable and msdyn_serviceterritory (price lists and tax are not part of Open Field Service, and generated work orders get their territory from their address and account, BL18.2), msdyn_originatingagreement, msdyn_duration, msdyn_childindex, msdyn_autonumbering and msdyn_processstartedon. Agreement invoice setups are not included in this version (D41).

## C. Relationships

| Child | Purpose | Microsoft table |
| --- | --- | --- |
| [Agreement Booking Setup](ofs_agreementbookingsetup.md) | What work is done and how often | msdyn_agreementbookingsetup |
| [Agreement Booking Date](ofs_agreementbookingdate.md) | One planned visit | msdyn_agreementbookingdate |
| [Agreement Booking Incident](ofs_agreementbookingincident.md), [Product](ofs_agreementbookingproduct.md), [Service](ofs_agreementbookingservice.md), [Service Task](ofs_agreementbookingservicetask.md) | The issues and lines generated work orders get | msdyn_agreementbookingincident, msdyn_agreementbookingproduct, msdyn_agreementbookingservice, msdyn_agreementbookingservicetask |
| [Work Order](ofs_workorder.md) | Work orders generated from the agreement, through Agreement on the work order | msdyn_workorder |

The children are deleted with the agreement (parental). Work orders keep their history: deleting an agreement removes their link. Deleting an account or substatus that an agreement references is restricted.

## D. Choices and status values

System Status labels follow Field Service: Estimate while the agreement is being set up, Active while it runs, Expired after its End Date, and Canceled. Numeric values come from the project publisher's prefix (D20). Migration maps by label to Microsoft's 690970000–690970003. Any status can be chosen by hand. The effects are in [BL16](../../03-business-logic/bl16-agreements.md): Active creates booking dates (BL16.5), Canceled cancels the remaining dates (BL16.13), Estimate removes the dates not yet generated (BL16.14), and Expired is set by the hourly run (BL16.8).

## E. Business logic dependencies

[BL16](../../03-business-logic/bl16-agreements.md): end date check (BL16.1), booking dates on activation (BL16.5), the hourly run that tops up dates, generates work orders and expires agreements (BL16.8), work order content (BL16.9), canceling and back to Estimate (BL16.13–BL16.14).

## F. Design and migration decisions

- Follows Field Service (D17, D22), without prices, tax and the agreement's own territory (D41, D44).
- The agreement generates work orders with system rights, so it keeps working when its owner leaves. In Field Service, agreement processes run with the owner's rights and fail if the owner no longer has access (BL16.15).
- **Migration:** map accounts and substatuses first, then agreements, booking setups, incidents and lines, then booking dates and work orders. Import agreements as Estimate and activate them in the destination, so Field Service creates its own booking dates, unless the dates are imported too.

## G. Open questions

None.
