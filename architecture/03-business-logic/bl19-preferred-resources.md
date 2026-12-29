# BL19 · Preferred resources

**Purpose.** Customers often want the technician who knows their site. The dispatcher sees at once who that is when finding a time for the job.

**Accepted by the project owner on 4 December 2026 (D45). Built the same day.** Only the Preferred kind: no Restricted or Must choose from, no expiry, and no hearts in the requirement list or on booking cards. Since D52 (17 December 2026) a row's Preference Type can also be Restricted: the technician is never offered, assigned or shown the job ([BL21.5](bl21-flexible-planning.md)); the rules below are about Preferred rows.

## Field Service behavior

- Resource preferences are rows of the Requirement Resource Preference table, each Preferred, Restricted or Must choose from, for an account, a work order or a requirement. Microsoft marks the account's single Preferred Resource lookup as deprecated. [Add preferred resources](https://learn.microsoft.com/en-us/dynamics365/field-service/resource-preferences) · [Requirement Resource Preference reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_requirementresourcepreference)
- In the schedule assistant, preferred resources are marked with a heart and listed first. (Add preferred resources)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL19.1 | Adding a preferred technician | Dispatchers add [preference rows](../02-data-model/tables/ofs_requirementresourcepreference.md) on the *Preferred Resources* subgrid of the account (the customer's technicians) or the work order (this job's). The resource lookup shows active resources. Name is not needed: the subgrid shows the resource. | **Config:** the subgrids, a quick create form and the lookup's view. |
| BL19.2 | Which preferences count | For a requirement: the active rows of its work order and of the work order's service account. They are read when Find availability starts, so a change on the account counts for open jobs straight away. Nothing is copied to the work order or the requirement. A requirement without a work order has none. | **Schedule board code.** |
| BL19.3 | Find availability runs | Preferred resources that pass its filters get a heart on their row and come first, in the view's order among themselves, followed by the rest in the view's order. The heart's tooltip says whether the preference is the customer's or the job's. A preferred resource that a filter leaves out stays out, until that chip is removed. Closing Find availability restores the view's order. | **Schedule board code.** |
| BL19.4 | Booking someone who isn't preferred | Allowed, with no warning (D09). | Nothing to build. |

## Edge cases

- **A preferred technician on leave:** with the Duration chip they drop out like anyone without free time. Removing the chip shows them again, with the heart.
- **Agreements:** a booking setup's Preferred Resource books generated work orders automatically, or assigns them when the setup has no start time (BL16.10). It is a setting on the agreement, not a preference row, and doesn't give a heart.
- **A resource that is someone's preference** can't be deleted; deactivate it instead. An inactive resource isn't on the board, so it gets no heart.

## Differences from Field Service

- Preferred and, since D52, Restricted: no Must choose from, and no expiry date or cascade setting (D45).
- Preferences are on the account and the work order, not on the requirement. Field Service can also hold them on a requirement.

## Open questions

None.
