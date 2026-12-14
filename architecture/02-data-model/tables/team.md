# Team · `team`

**Standard Dataverse table · reuse as in Field Service · Approved · project owner · 25 November 2026.**

Groups users for security and ownership. Reused unchanged: no columns are added (D21). Microsoft recommends assigning Field Service roles through a team when many users share them. [Field Service users and licences](https://learn.microsoft.com/en-us/dynamics365/field-service/users-licenses-permissions)

| Team type | Proposed use |
| --- | --- |
| Microsoft Entra ID security group team | Optional way to give the Administrator, Dispatcher and Resource roles to many users. Membership follows the Entra ID group. Roles can equally be assigned to users directly in the Power Platform admin center. Both are standard platform features with no project logic. |
| Owner team | Optional. A dispatch team can own bookings and requirements so several dispatchers share them. |
| Access team | Not used in the MVP. Technician access comes from the Resource role and the technician app's views (D29). |

Teams are not crews. Crews are bookable resources of type Crew, added with D46 ([BL20](../../03-business-logic/bl20-crews.md)).

**Migration.** Recreate teams and their role assignments in the destination, then map owner-team ownership.
