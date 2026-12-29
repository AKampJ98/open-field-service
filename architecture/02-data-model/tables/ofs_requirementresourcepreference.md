# Requirement Resource Preference

**Design accepted (D45) · project owner · 4 December 2026 · built 4 December 2026.**

## A. General information

A preferred technician: for a customer, on the account ("Anna always does City Lifts"), or for one job, on the work order. Find availability puts preferred technicians first with a heart ([BL19](../../03-business-logic/bl19-preferred-resources.md)). Field Service keeps customer preferences in this table and marks the account's single Preferred Resource lookup as deprecated, so a customer can have several preferred technicians. Schema name `ofs_RequirementResourcePreference`, logical name `ofs_requirementresourcepreference`, user/team owned, mirroring `msdyn_requirementresourcepreference` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_requirementresourcepreference) · [Add preferred resources](https://learn.microsoft.com/en-us/dynamics365/field-service/resource-preferences)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Requirement Resource Preference | ofs_requirementresourcepreferenceid | GUID | Yes | Generated | — | msdyn_requirementresourcepreferenceid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Optional | None | — | msdyn_name | Map | Not needed: views show the resource. |
| Bookable Resource | ofs_bookableresource | Lookup | Yes | None | ofs_bookableresource | msdyn_bookableresource | Map resource first | The preferred technician. A resource that is someone's preference can't be deleted (restrict); deactivate it instead. |
| Account | ofs_account | Lookup | Optional | Parent account | account | msdyn_account | Resolve account | A customer's preference. Deleted with the account (cascade delete). |
| Work Order | ofs_workorder | Lookup | Optional | Parent work order | ofs_workorder | msdyn_workorder | Map job first | One job's preference. Deleting the work order removes the link. |
| Preference Type | ofs_preferencetype | Choice | Yes | Preferred | — | msdyn_preferencetype | Map by label | Preferred, or Restricted: the technician is never offered the job, assigned it or shown it for pickup (D52, BL21.5). Field Service's third kind, Must choose from, isn't included. |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Only active rows count. |

Field Service columns not included: msdyn_preferencetype (only Preferred is used; Restricted and Must choose from were declined, D45; migration sets Preferred), msdyn_resourcerequirement (a job's preference is set on its work order, which its requirements share), msdyn_expirationdate and msdyn_cascade.

## C. Relationships

- An account and a work order have many preferences, shown as a *Preferred Resources* subgrid on their forms (SR05).
- A row names an account or a work order. A row with neither counts for nothing.

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

[BL19](../../03-business-logic/bl19-preferred-resources.md): adding preferences (BL19.1), which count (BL19.2), and the heart and order in Find availability (BL19.3).

## F. Design and migration decisions

- Follows Field Service's current model (D17, D22), with only the Preferred kind (D45).
- **Migration:** after accounts, resources and work orders; Preference Type = Preferred.

## G. Open questions

None.
