# Bookable Resource Group

**Design accepted (D46) · project owner · 4 December 2026 · built 4 December 2026.**

## A. General information

One person's membership of a crew, for a period: the crew (the parent resource, of type Crew), the member (the child resource), from and to which day, and whether they lead it ([BL20](../../03-business-logic/bl20-crews.md)). The crew planner writes these rows when people are dragged between crews ([crews design](../../05-custom-architecture/crews.md)). Schema name `ofs_BookableResourceGroup`, logical name `ofs_bookableresourcegroup`, user/team owned, mirroring `bookableresourcegroup` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/bookableresourcegroup) · [Schedule crews](https://learn.microsoft.com/en-us/dynamics365/field-service/resource-crews)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bookable Resource Group | ofs_bookableresourcegroupid | GUID | Yes | Generated | — | bookableresourcegroupid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Optional | None | — | name | Map | Not needed: views show the crew, the member and the dates. |
| Parent Resource | ofs_parentresource | Lookup | Yes | The crew | ofs_bookableresource | parentresource | Map crew first | Only crews can be chosen (lookup view, BL20.1). Parental: deleted with the crew. |
| Child Resource | ofs_childresource | Lookup | Yes | None | ofs_bookableresource | childresource | Map member first | The member. Crews can't be chosen (lookup view, BL20.1). A resource that is a member can't be deleted (restrict). |
| From Date | ofs_fromdate | Date only | Optional | None | — | fromdate | Map | The first day on the crew. Empty: from the start. |
| To Date | ofs_todate | Date only | Optional | None | — | todate | Map | The last day on the crew. Empty: until further notice. |
| Crew Member Type | ofs_crewmembertype | Choice: Leader, Member | Yes | Member | — | msdyn_crewmembertype | Map by label | The leader is listed first on the board and in the planner. No other logic. |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Only active rows count. |

Field Service columns not included: msdyn_internalflags, and Field Service's Crew Member Type label None (a member is a Member or the Leader).

## C. Relationships

- A crew resource has many members over time, deleted with it (parental). A member resource can belong to several crews, on different days.
- The crew's form shows its members as a subgrid (SR05); the crew planner shows them by day.

## D. Choices and status values

Crew Member Type: Leader and Member, Field Service's labels, with values from the project prefix (D20). Migration maps by label to Microsoft's 192350000 and 192350001.

## E. Business logic dependencies

[BL20](../../03-business-logic/bl20-crews.md): setting up (BL20.1), who is on a crew on a day (BL20.2), booking a crew (BL20.3), the planner (BL20.8).

## F. Design and migration decisions

- Follows Field Service's table (D17, D22), without its crew strategies (D46).
- A person on two crews on the same day is allowed but shown as a conflict in the planner; booking both crews books them twice, which the board shows as an overlap (D09).
- **Migration:** after resources.

## G. Open questions

None.
