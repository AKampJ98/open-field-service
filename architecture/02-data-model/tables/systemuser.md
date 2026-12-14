# User · `systemuser`

**Standard Dataverse table · reuse as in Field Service · Approved · project owner · 25 November 2026.**

A signed-in person: technician, dispatcher or administrator. Reused unchanged: no columns are added (D21). A technician is linked to their [Bookable Resource](ofs_bookableresource.md) through the resource's User lookup (`ofs_userid`), as in Field Service. [Microsoft user reference](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/systemuser)

| Standard column | Use |
| --- | --- |
| systemuserid | Identity referenced by resources, owners and Closed By. |
| fullname, internalemailaddress, mobilephone | Shown on resources and bookings. |
| businessunitid | Business unit the user belongs to. Drives the scope of Business Unit privileges. |
| isdisabled | Disabled users keep their history. Retire their resource and reassign future bookings. |

**Setup for a technician, mirroring Field Service:** a user account, a Power Apps Premium licence (D01), membership of the environment, the Open Field Service - Resource security role (directly or through a team), and an active Bookable Resource of type User linked to the user. See [security and access](../../07-technical-and-licensing/security-and-access.md).

**Time zone.** The user's own time zone setting governs how they see dates. The resource's Time Zone governs scheduling suggestions.

**Migration.** Map to a provisioned destination user. Field Service needs a Field Service licence for its users. Define attribution for departed staff.
