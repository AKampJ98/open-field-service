# Technician mobile and offline profile

**Accepted as the starting profile · project owner · 25 November 2026. Time Off Request added with D03 on 27 November 2026, inspections with D42 on 3 December 2026, Warehouse with D50 on 13 December 2026, cases and knowledge articles with D53 on 21 December 2026.** It holds the standard Field Service tables plus the ones our forms need offline, because a lookup works offline only when its table is in the profile. Administrators adjust tables, filters and sync intervals later in Power Apps, as they can with Microsoft's profile. Under D26, everything that works offline in the standard Field Service mobile app also works offline in ours. Technicians use the model-driven app in Power Apps mobile with an offline profile that mirrors Microsoft's **Field Service Mobile - Offline Profile**. [Set up the offline profile](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/set-up-offline-profile) · [Offline best practices and limitations](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/best-practices-limitations-offline-profile)

## Open Field Service Mobile - Offline Profile

| Table | Rows downloaded | Field Service default |
| --- | --- | --- |
| Bookable Resource Booking | Active bookings assigned to the current user that start or end today or within the next 7 days, and since D52 those of the past 14 days, for My work's Calendar (BL21.16) | Today and the next 7 days |
| Work Order | Related to those bookings | Included |
| Work Order Incident, Work Order Product, Work Order Service, Work Order Service Task | Related to those work orders | Included |
| Notes | Related to those work orders, so the timeline works offline (D24) | Not listed |
| Time Entry | The user's own entries related to those bookings, and new entries the user creates | Not listed. Technicians create time entries from the mobile menu. |
| Time Off Request | Requests for the user's own resource that end today or later, and new requests the user creates | Not listed. Technicians add their own time off in the app (D03). |
| Account, Contact, Functional Location, Customer Asset | Related to those work orders and incidents | Not listed |
| Bookable Resource, Resource Requirement | The user's own resource; requirements related to the bookings, and those assigned to the user's resource (D52), with their work orders | Not listed |
| Work Hour Assignment, User | The user's own work hours and user row, for My work's plan and a Resource Address start location (D52, BL21.6, BL21.11) | Not listed |
| Booking Status, Booking Setup Metadata, Priority, Work Order Type, Work Order Substatus, Incident Type and its lines, Service Task Type, Product, Unit, Unit Group, Warehouse (D50), Work Hour Template, Calendar Rule, Business Closure, Requirement Status, Field Service Settings, Organizational Unit (D52) | Active rows | Not listed |
| Inspection Template, Inspection Template Version | Active rows, so the checklist has its questions and a task added on the phone gets its template's version (D42, BL17.6) | Included in Microsoft's profile |
| Inspection Response, Inspection Attachment and the attachments' notes | Related to the downloaded work order service tasks, so answers and photos work offline (BL17.6) | Included in Microsoft's profile |
| Case (D53) | Related to those work orders, so the technician can read the case the job came from | Not listed. Case assets are not downloaded. |
| Knowledge Article, Case Category (D53) | Active rows, for the incident type's Knowledge Articles panel (BL22.14). Attachments (notes) on articles are not downloaded. | Not listed |

Microsoft's default also includes Work Order Not-To-Exceed and Work Order Resolution, which are not in this version. Agreements are back-office only and are not in the profile (D41): a work order's Agreement lookup shows its name, and generated work orders and bookings download like any other. Follow Microsoft's advice not to use "All records" as a filter, and stay within its limit of 15 linked tables per profile. A large product catalog may need a narrower filter. Sync runs every five minutes, as in Microsoft's profile.

## What works offline

- Reading and updating the downloaded bookings, work orders, incidents, lines, tasks, notes and time entries, and creating lines, notes, time entries and time off.
- Filling in, completing and correcting inspections, with photos, and the inspection PDF, which is made on the device (BL17.6–BL17.9). The analysis rows are written when the device syncs (BL17.10).
- My work (D52): Now and the next working day, **Start now** and **Arrived** (updates), the Calendar for the weeks on the device, the suggested order, **Start now** and **Book** on a job (new bookings) and Give back. **Take** needs a connection, so that two technicians can't take the same job (BL21.5), and *Available* shows only online.
- Reading the work order's case and the knowledge articles for its incident type (D53, BL22.14). An article's attachments need a connection.
- Form logic that runs on the device.
- Scanning (D43): scanning a barcode into Asset Tag or Product ID, and Scan on the work order's products (BL08.12, in the Work Order Lines component since D49), which finds the product among the downloaded ones. Work Order Lines reads and writes through the offline Web API, so ticking, quantities, the editable column and adding lines work offline too. Finding a record by scanning in the app's search needs a connection, because it uses Dataverse search, as in Field Service.
- Logic that runs on the server, such as work order status from booking status, copying incident type lines, and the primary requirement, runs when the device syncs, as in Field Service.

Same limitations as Microsoft's: no PDF export offline, no SharePoint documents, partial web resource support, and rows created offline that fall outside the filters are not synced until they meet them.

## Licensing and setup (checked 24 November 2026)

Microsoft documents no separate licence for offline. Model-driven apps need a premium licence such as Power Apps Premium, and offline is a setting on the app and its tables. Users need only the basic user role plus read access to the Mobile Offline Profile table. Microsoft's Basic User role includes that read access (checked in the build, 30 November 2026), so the Resource role adds nothing for offline. Like other customizations, the profile has a published copy, which devices and solution exports use, so changes to it are published. Each table must allow being taken offline, which custom tables support. Business rules run offline. Microsoft's limits: at most 15 related tables in a profile, fewer than 100 tables, and no more than 3,000,000 records. [Mobile offline overview](https://learn.microsoft.com/en-us/power-apps/mobile/mobile-offline-overview) · [Set up mobile offline](https://learn.microsoft.com/en-us/power-apps/mobile/setup-mobile-offline) · [Offline guidelines](https://learn.microsoft.com/en-us/power-apps/mobile/mobile-offline-guidelines) · [Licensing FAQ](https://learn.microsoft.com/en-us/power-platform/admin/powerapps-licensing-faq)

## Open items

None. Bookings use Microsoft's default range, today and the next seven days. A customer can change it in Power Apps.
