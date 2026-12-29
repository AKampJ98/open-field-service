# Security and access

**Accepted structure (D27–D29) · 24 November 2026.** Structured like Dynamics 365 Field Service (D27). Every user has a Power Apps Premium licence (D01). [Field Service security roles](https://learn.microsoft.com/en-us/dynamics365/field-service/security-permissions) · [Users and licences](https://learn.microsoft.com/en-us/dynamics365/field-service/users-licenses-permissions) · [Dataverse security](https://learn.microsoft.com/en-us/power-platform/admin/database-security)

## Security roles

| Open Field Service role (D28, accepted) | Field Service counterpart | Who gets it | Purpose |
| --- | --- | --- | --- |
| Open Field Service - Administrator | Field Service - Administrator | IT administrators and service managers | Full access to all Open Field Service tables and configuration. |
| Open Field Service - Dispatcher | Field Service - Dispatcher | Dispatchers and coordinators | Create and schedule work orders, assign resources, manage customers, locations and assets. |
| Open Field Service - Resource | Field Service - Resource | Technicians | Work from their own bookings in the technician app: update the jobs they are booked on, and record their time, tasks, products and services (D29). Since D52: take open jobs and give them back, and book their own assigned jobs (BL21.17). |
| Open Field Service - Customer Service (D53) | Customer Service's own roles (not mirrored) | Office staff who handle cases, and the teams that own case queues | Cases, case assets, knowledge articles, case categories and email to cases. It is the switch for cases: a company that doesn't use them gives it to nobody. |

Not mirrored: Field Service - Inventory Purchase (no inventory or purchasing), IoT - Administrator and IoT - Endpoint User (no IoT). Microsoft does not document Field Service field security profiles for these tables. One is added for D52: *Open Field Service - Maps Key*, the only profile that reads or changes the Azure Maps key in Field Service Settings. Give it only to the administrators who manage the key; System Administrators read secured columns anyway, and the geocoding plugin reads the key as the system ([BL21.10](../03-business-logic/bl21-flexible-planning.md)).

## Privileges

Depth: **Org** = organization, **User** = records the user owns or that are shared with them, — = none. C create, R read, W write, D delete. Append and Append To follow the create and write rights needed for lookups. Administrators and dispatchers also hold Assign and Share on the tables they write.

| Tables | Administrator | Dispatcher | Resource |
| --- | --- | --- | --- |
| Configuration: Work Order Type, Work Order Substatus, Incident Type and its product, service, service task and characteristic lines, Service Task Type, Booking Status, Booking Setup Metadata, Requirement Status, Priority, Bookable Resource Category, Characteristic, Product, Unit, Unit Group, Work Hour Template, Calendar Rule, Business Closure Calendar, Business Closure, Inspection Template, Inspection Template Version (D42), Territory, Resource Territory and Postal Code (D44), Warehouse (D50), Organizational Unit (D52) | Org CRWD | Org R | Org R |
| Customers and places: Account, Contact, Functional Location, Customer Asset | Org CRWD | Org CRW | Org R |
| Work Order and Work Order Incident | Org CRWD | Org CRW | Org RW |
| Work Order Product, Work Order Service, Work Order Service Task, work order notes | Org CRWD | Org CRW | User C, Org RW |
| Bookable Resource, Bookable Resource Category Assn, Bookable Resource Characteristic | Org CRWD | Org R | Org R |
| Resource Requirement (technicians write it to take and give back jobs, D52) | Org CRWD | Org CRW | Org RW |
| Requirement Characteristic | Org CRWD | Org CRW | Org R |
| Bookable Resource Booking (technicians create their own with Start and Plan, D52) | Org CRWD | Org CRW | User C, Org RW |
| Time Entry | Org CRWD | Org CRW | User CRW |
| Invoice, Invoice Product | Org CRWD | Org CRW | — |
| Agreement and its booking setups, booking dates, incidents, products, services and service tasks (D41) | Org CRWD | Org CRW | — |
| Agreement Substatus, Field Service Settings (D41) | Org CRWD | Org R | Org R |
| Work Hour Assignment | Org CRWD | Org R | Org R |
| Time Off Request | Org CRWD | Org CRW | User CW, Org R |
| Inspection Response, Inspection Attachment (D42) | Org CRWD | Org CRW | User C, Org RW |
| Inspection Question, Inspection Question Response (D42): analysis rows written by a plugin with system rights | Org CRWD | Org R | — |
| Requirement Resource Preference (D45; technicians read it so Restricted keeps them off a job, D52) | Org CRWD | Org CRW | Org R |
| Bookable Resource Group, crew membership (D46): written by the crew planner | Org CRWD | Org CRW | Org R |

**Customer Service role (D53).** The other roles get no case rights, except that technicians read cases, case assets, knowledge articles and categories, so they can open the case from their work order and read the articles offline. Administrators create and change queues but see cases only with this role too.

| Tables | Customer Service |
| --- | --- |
| Case, Case Asset, Knowledge Article, Case Category | Org CRWD |
| Account, Contact, Functional Location, Customer Asset, notes | Org CRW |
| Activities (email, phone call, task) | Org CRWD |
| Configuration, Work Order and Work Order Incident, Agreement, Queue, email templates | Org R |
| Mailbox | User R |

Making a work order from a case needs the Dispatcher role as well, which creates work orders. A team that owns a case queue needs this role: Dataverse requires the owner of a queue, of its mailbox and of its cases to be able to read them. Process Case Email runs with system rights and requires the Create Case privilege of whoever calls it.

Dispatchers and technicians do not delete operational records: they cancel or deactivate them, so history survives. A wrong requirement characteristic is deactivated, and inactive ones don't count (D36). Agreements are set up in the back office, so technicians have no access to them; generated work orders reach them like any other, and the agreement plugins run with system rights (BL16.15). Invoices are marked Transferred or Canceled by deactivating them. Technicians have no access to invoices, so they can't post a work order (BL14.1). Time off is withdrawn by deactivating it. Corrections to time entries are traced with Dataverse's standard auditing: Time Entry ships with auditing turned on, and the administrator switches on auditing for the environment. Technicians can read all time off, so its names stay general, such as "Vacation" (D03). The schedule board needs at least what Microsoft lists for its board: read resources and requirements, and create, read and write bookings. Saved board filters are personal views, so dispatchers and administrators also hold the standard Saved View privileges at user level, including share (D37). [Schedule board privileges](https://learn.microsoft.com/en-us/dynamics365/field-service/security-permissions)

## How a technician gets access to their work (D29, revised 25 November 2026)

Configuration only, with no logic ([BL11](../03-business-logic/bl11-technician-access.md)). Microsoft says the Resource role lets technicians see the work orders assigned to them, but doesn't say how. The only assignment filter it documents is the offline profile's, so Open Field Service does the same:

1. The Resource role can read and update all work orders, their incidents, lines, tasks and notes, and all bookings, as in the table above. A technician can therefore update any job they are booked on, even though a dispatcher owns it.
2. The technician app's views show the technician's own bookings and the work orders they are booked on.
3. The [offline profile](../04-components/mobile-offline-profile.md) downloads only their bookings for today and the next seven days, the jobs assigned to them (D52), and the related records.
4. Time entries the technician creates are owned by them, and they edit only their own. Bookings for contact, account, equipment or facility resources have no user, so dispatchers update them, as in Field Service.

Customers, locations, assets and configuration are readable organization-wide, so the technician can open lookups and asset history. Online, a technician can search for and open other jobs. The project owner accepted this on 25 November 2026, replacing the booking-driven sharing accepted on 24 November.

## Business units and teams

- One root business unit by default. Microsoft's general guidance is to keep few business units and use hierarchy security if needed. A customer that must separate regions can create business units and lower the Dispatcher depth to Business Unit.
- Assign roles the normal Power Platform way: directly to users in the Power Platform admin center, or through Microsoft Entra ID group [teams](../02-data-model/tables/team.md). No project logic is involved. Owner teams can own a dispatch group's bookings.
- [User](../02-data-model/tables/systemuser.md) setup for a technician: user account, Power Apps Premium licence, Microsoft's Basic User role plus the Resource role, a Bookable Resource of type User linked to the user, and a Work Hour Assignment for the resource. The [administrator guide](../../docs/administrator-guide.md) lists the steps.

## Open items

None. Technician access uses configuration only (D29, 25 November 2026).
