# Relationships, ownership and choices

The relationships between the tables. Lookup names mirror Field Service (D22). Each table specification gives the requiredness, deletion and sharing behavior.

| Parent → child | Cardinality | Purpose and decision to review |
| --- | --- | --- |
| Account ↔ functional location | Many-to-many (`ofs_ofs_functionallocation_account`) | Model each physical site once. Internal sites can have zero accounts. Eligibility across a hierarchy is deferred (D15). |
| Account → asset, functional location → asset | Each parent can reference many assets | The asset has at most one current account and one current location. Job destinations survive moves. |
| Functional location → child location, asset → component and top-level asset | Zero or one parent per node | Preserve hierarchy by stable IDs. Loops are not checked (BL12). |
| Work order substatus → work order | Zero or one substatus per job | Each substatus names the system status it belongs to. No logic enforces it (D32, BL06.6). |
| Work order type → work order | Exactly one type per job | The type holds the Yes/No account requirement. The service account lookup sits on the work order. |
| Account, functional location, reported-by contact, primary incident type and asset → work order | Each lookup is zero or one per job | One contact lookup, the reported-by contact (D12). Validate links when present. |
| Work order → work order incident ← incident type | One-to-many from either parent | Several incidents connect several assets to one job (D11). Each incident may reference one asset, location and requirement. At most one is primary. |
| Incident type → incident type product, service and service task | One-to-many | Template lines copied to the work order when an incident is added (D11). |
| Incident type → incident type characteristic ← characteristic | One-to-many from either parent | Characteristics a job of this type needs, copied to the requirement when an incident is added (D36, BL03.5). |
| Work order → work order product, service and service task | One-to-many | Lines from templates or added directly. Each line may reference its incident, asset and booking. |
| Service task type → incident type service task and work order service task | One-to-many | Catalog of tasks. |
| Inspection template → inspection template version → inspection response → inspection attachment | One-to-many, each deleted with its parent; a version with responses can't be deleted | A template is published as locked versions; each response answers one version, and photos are notes on attachments (D42, BL17). |
| Inspection template → service task type, incident type, agreement booking and work order service task; version and response → work order service task | Zero or one per task | The task's inspection, the version it got and its answers (BL17.4–BL17.6). A task type restricts deleting its template; the other links are removed. |
| Inspection template version → inspection question; inspection response → inspection question response ← inspection question | One-to-many, deleted with the version or response | Analysis rows for views, charts and Power BI, each with its work order, task, asset, service account and resource (D42, approved under D21, BL17.10). |
| Unit group → unit, unit group and unit → product, product and unit → template and work order lines | One-to-many | Project copies of the product catalog (D23). |
| Work order → resource requirement | One generated primary per job, plus zero or more others | The requirement describes the demand (D08). |
| Resource requirement → requirement characteristic ← characteristic, work order incident | One-to-many, parental from the requirement | What the booked resource must have. A copied row names the incident it came from (D36). |
| Requirement status → resource requirement, priority → work order and resource requirement | One-to-many | Configurable status record and optional priority. The primary requirement takes the work order's priority. |
| Requirement → booking ← resource | One-to-many from either parent | One booking assigns one resource to one interval. Bookings may overlap (D09). The booking's work order must agree with its requirement. |
| Booking status and requirement status → booking setup metadata | Lookups to the default statuses | One settings row for work orders (D31). |
| Booking status → booking | One-to-many | Configurable status record (D10). Restrict deletion of a referenced status. |
| Work order → notes | One-to-many | Timeline notes, also entered from the booking form through a form component (D24). |
| Bookable resource → resource category association ← bookable resource category | One-to-many from either parent | Gives a resource one or more categories, such as Electrician (D33). |
| Bookable resource → bookable resource characteristic ← characteristic | One-to-many from either parent | Gives a resource skills and certifications, with no rating (D36). |
| User, contact or account → bookable resource | Each resource references the identity for its type (D07) | A booking gives a contact or account no app access. Equipment, facility and generic resources have no identity lookup. Crew and Pool are not created (D19). |
| Team → users | Many-to-many membership | Evaluate standard Dataverse teams for access. |
| Account → work order (billing account) | Zero or one per job | The account to bill. Empty means the service account (D35). |
| Work order → invoice ← account (customer) | One-to-many from either parent | At most one invoice basis per posted work order (BL14). |
| Invoice → invoice product ← product, unit | One-to-many | The lines to bill, copied from used work order lines (BL14.3). |
| Account (service and billing) and agreement substatus → agreement | Each lookup is zero or one per agreement | The customer and the account to bill, copied to generated work orders (D41). |
| Agreement → booking setup → booking date | One-to-many, parental | A booking setup is one kind of recurring visit. Each booking date is one planned visit, made from the setup's recurrence (BL16.5). |
| Booking setup → agreement booking incident, product, service and service task | One-to-many, parental | What each generated work order gets. Lines may name the incident they were copied for (BL16.4). |
| Work order type, priority and preferred resource → booking setup | Each lookup is zero or one per setup | Copied to generated work orders, and the resource for automatic bookings (BL16.9–BL16.10). |
| Agreement → work order, booking date → work order | Zero or one agreement and booking date per work order | A generated work order names its agreement, and each booking date names its one work order (BL16.12). |
| Agreement booking incident, product, service and service task → work order incident, product, service and service task | Zero or one source per generated row | Links a generated row to the agreement row it came from (BL16.9). |
| Booking, bookable resource and work order → time entry | One-to-many | Time recorded manually per resource and visit (D16). |
| Work hour template → calendar rule | One-to-many, parental | The template's cycle of working blocks (D03). |
| Bookable resource → work hour assignment ← work hour template | One-to-many from either parent | Which template a resource follows over a period. The latest Start Date wins (BL13.1). |
| Business closure calendar → business closure, business closure calendar → work hour template | One-to-many | Holiday lists per country or unit, chosen on the template (D03). |
| Bookable resource → time off request | One-to-many | Time a resource is away, with no approval (D03). |
| Territory → resource territory ← bookable resource | One-to-many from either parent; deleted with the resource, and a territory with resources can't be deleted | The territories a resource covers (D44, BL18). |
| Territory → postal code | One-to-many, deleted with the territory | Gives a work order its territory from its postal code (BL18.2). |
| Territory → account and work order (Service Territory), resource requirement (Territory) | Zero or one per row | The work order's comes from its postal code or account, and the primary requirement copies it (BL18.2–BL18.3). |
| Account and work order → requirement resource preference ← bookable resource | One-to-many; deleted with the account; a resource that is a preference can't be deleted | Preferred technicians, shown with a heart in Find availability (D45, BL19). |
| Crew (bookable resource) → bookable resource group ← member (bookable resource) | One-to-many from either parent; deleted with the crew; a member can't be deleted | Who is on a crew, from and to a date, and the leader (D46, BL20). |
| Crew (bookable resource) → booking (Crew) | Zero or one crew per booking | Links the members' bookings of one crew booking (BL20.3). |
| Organizational unit → bookable resource (Organizational Unit) | Zero or one per resource | The depot a resource starts and ends the day at when Start or End Location is Organizational Unit Address (D52, BL21.11). |
| Bookable resource → resource requirement (Assigned To) | Zero or one per requirement | The technician an assigned job belongs to (D52, BL21.2). |
| Booking status → Field Service Settings (Start Now Status) | Zero or one | The status a visit gets when the technician presses Start now, Traveling by default (D52, BL21.15). Restrict deletion of a referenced status. |
| Warehouse → bookable resource (Warehouse) and work order product (Warehouse) | Zero or one per row | A resource's default warehouse, and the warehouse a used product came from (D50). A product line added on a booking gets the booked resource's (BL08.14). Deleting a warehouse clears resources' lookup and is refused while a work order product uses it, as in Field Service. No stock is kept. |
| Case → work order (Case) | Zero or one case per work order | The case a work order was made from; deleting the case clears it (D53, BL22.4). |
| Case → case asset, case asset → work order incident | One-to-many, deleted with the case; zero or one incident per row | The assets a case is about; each becomes an incident once (BL22.6). An incident's deletion clears the link. |
| Account, contact, priority, case category, incident type, functional location, agreement and queue → case | Zero or one per case | The case's lookups; a referenced account, category, type or location can't be deleted while a case uses it. |
| Case category and incident type → knowledge article | Zero or one per article | Where an article is filed and shown (BL22.14). |

**Choices (D20).** Every choice field uses Field Service's labels with values from the project publisher's option-value prefix. Migration maps by label. Choice fields: Work Order System Status, Work Order Substatus System Status, Bookable Resource Resource Type, Resource Requirement Work Location, Booking Status Status and Field Service Status, Requirement Status, Product Field Service Product Type, Time Entry Type and Entry Status, Priority Level of Importance, Characteristic Type (D36), and Line Status on work order products and services. Added with D46: Crew as a Resource Type label, and Bookable Resource Group Crew Member Type (Leader, Member). Calendar Rule Start Time and End Time use the project's own Time of Day choice (D03, D21). Work Order System Status includes Posted (D35). Invoice Status Reason uses New and Canceled from Dynamics 365, plus our own Transferred (D35, D21). Agreement System Status, shared with Agreement Substatus, Agreement Booking Date Status, and the booking setup's Work Location, which uses the requirement's choice (D41). Added with D52: Bookable Resource Start Location and End Location (Resource Address, Organizational Unit Address, Location Agnostic), Requirement Resource Preference Preference Type (Preferred, Restricted), and the project's own Planned By on the booking (Office, Technician, Agreement; D21). Added with D53: Case Origin (Phone, Email, Web), and the case's status reasons In Progress, On Hold, Waiting for Details, Researching, Problem Solved, Information Provided and Canceled, with Customer Service's labels.

**Lifecycle.** The work order's System Status is derived from its bookings, whose configurable booking status decides the effect on the job (D10). Financial posting is deferred (D13).

**Ownership and history.** User/team ownership for operational records that need scoped access. Organization ownership for the product catalog, as in Field Service. Invoices are user/team owned, as in Dynamics 365. Agreements and their rows are user/team owned, and Field Service Settings organization owned (D41). Technician access comes from the security roles (D29), so reassigning a booking needs no access changes. Review historic attribution and accidental cascading deletion. [Dataverse role-based security](https://learn.microsoft.com/en-us/power-platform/admin/database-security)
