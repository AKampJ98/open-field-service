# Administrator guide

For the person who installs and runs Open Field Service in a company's Power Platform environment. Open Field Service mirrors Dynamics 365 Field Service, so its tables, labels and roles will look familiar to anyone who knows Field Service ([decision log](../architecture/00-project-scope/decision-log.md), D17).

**What you install:** one managed solution, *Open Field Service* (publisher prefix `ofs`), which you import in Power Apps. Each release also has it in a Package Deployer package, for Windows and pipelines. It contains:
- the tables, forms, views and business logic;
- three security roles;
- two model-driven apps: **Open Field Service** for the back office and **Open Field Service Mobile** for technicians;
- the schedule board;
- agreements, with the clock flow that generates their work orders (on from the install, section 7);
- inspections: checklist templates, the checklist on work order service tasks, its PDF and reports (section 8);
- the technician app's offline profile.

## 1. Before you install

| Check | Why |
| --- | --- |
| **Licences:** every user needs Power Apps Premium. No Dynamics 365 licence is needed (D01). | Model-driven apps, offline and the board's custom page are covered by Power Apps Premium. |
| **Environment:** a Dataverse environment of type Production or Sandbox. No Dynamics 365 apps are needed. Labels are in English (United States). | Open Field Service has its own tables (`ofs_...`), so it doesn't depend on Field Service or Universal Resource Scheduling. |
| **Your role:** System Administrator in the environment. | Installing a solution and changing environment settings need it. |
| **Code components setting:** switch on *Allow publishing of canvas apps with code components*. | The schedule board is a code component on a custom page. Microsoft requires this setting before such a solution is imported, and again whenever a page with a code component is republished. |

To switch on the code components setting:
1. Open the [Power Platform admin center](https://admin.powerplatform.microsoft.com) and select **Manage**, then **Environments**, then your environment.
2. Select **Settings**, **Product** and then **Features**.
3. Switch on **Allow publishing of canvas apps with code components**, then select **Save**.

## 2. Install

Import the solution in Power Apps. No other tools are needed:

1. Download `OpenFieldService_managed.zip` from the release.
2. Open [Power Apps](https://make.powerapps.com), choose your environment at the top right, and select **Solutions**, then **Import solution**.
3. Select **Browse**, choose the file, and select **Next**. Power Apps shows *OpenFieldService*, *Managed* and the version.
4. Leave **Enable Plugin steps and flows included in the solution** ticked (under **Advanced settings**) and select **Next**.
5. Under **Connections**, *Open Field Service - Dataverse* gets a green check: Power Apps makes the connection with your sign-in. Select **Import**.

The import takes about 20 minutes; Power Apps shows its progress at the top of the Solutions page. Then the setup flow, *Open Field Service - Add starting data after install*, runs by itself within a few minutes. It adds the starting data and switches itself off:
- five booking statuses: Scheduled, In Progress, Completed, Canceled and Follow-up required (D10);
- three requirement statuses: Active, Completed and Canceled;
- the Booking Setup Metadata row that names the default statuses (D31);
- the *Standard week* work hour template: Monday to Friday, 08:00–16:00 (D03);
- the Field Service Settings row for agreements (D41).

The setup flow adds nothing when Booking Setup Metadata already exists, so your own statuses and settings are never overwritten. If the starting data doesn't appear, open the flow in **Solutions › Open Field Service › Cloud flows**: a failed run shows its error, and the flow tries again every 15 minutes until a run succeeds.

**With the package instead,** on Windows or in a pipeline: download `OpenFieldService.Package.<version>.pdpkg.zip`, sign in with `pac auth create --environment https://<your-org>.crm.dynamics.com` and run `pac package deploy --package OpenFieldService.Package.<version>.pdpkg.zip`, or use Microsoft's Package Deployer tool. The package imports the same solution and adds the same starting data, on first install only. [Microsoft: Deploy packages](https://learn.microsoft.com/power-platform/alm/package-deployer-tool)

## 3. Switch on auditing

Corrections to time entries are traced with Dataverse auditing. Time Entry comes with auditing switched on, but auditing works only when it is also on for the environment:

1. In the Power Platform admin center, open your environment and select **Settings**.
2. Select **Audit and logs**, then **Audit settings**.
3. Select **Start Auditing**, then **Save**.

[Microsoft: Manage Dataverse auditing](https://learn.microsoft.com/power-platform/admin/manage-dataverse-auditing)

## 4. Give people access

Every user gets Microsoft's **Basic User** role for the platform basics, plus one Open Field Service role. Basic User also gives the read access to the offline profile that the technician app needs.

| Role | For | Opens |
| --- | --- | --- |
| Open Field Service - Administrator | IT administrators and service managers | Both apps. Full access, including settings. |
| Open Field Service - Dispatcher | Dispatchers and coordinators | Open Field Service. Creates and schedules work orders, manages customers, locations and assets. |
| Open Field Service - Resource | Technicians | Open Field Service Mobile. Works from their own bookings, and records time, tasks, products and services. |

Assign roles the normal way: on the user in the Power Platform admin center (**Settings**, **Users + permissions**, **Users**, then **Manage security roles**), or through a Microsoft Entra group team. The full privilege table is in [Security and access](../architecture/07-technical-and-licensing/security-and-access.md).

**A new technician needs:**
1. A user account with a Power Apps Premium licence, and the Basic User and Open Field Service - Resource roles. A new user starts on the environment's default time zone, and forms show times in the user's own, so have them set theirs (**Settings**, **Personal app settings**).
2. A **Resource** (Bookable Resource) of type User, linked to that user. Set the resource's **Time Zone**: work hours are read in the resource's local time.
3. A **Work Hour Assignment** that links the resource to a work hour template, from a start date. Without an assignment the resource has no working hours, though it can still be booked.
4. Optionally, **Categories** and **Characteristics**. Find availability uses the characteristics a requirement asks for.

## 5. Set up the basics

All of these are in the back-office app's **Settings** and **Resources** areas.

| What | Where | Notes |
| --- | --- | --- |
| Work hours | Resources › Work Hour Templates | Edit *Standard week* or add your own patterns, such as shifts or rotations. Each template can point to a Business Closure Calendar. |
| Public holidays | Resources › Business Closure Calendars | One calendar per country or site, with the year's closures. Templates that point to it are closed on those days. |
| Default Booking Duration | Settings › Booking Setup Metadata | Empty by default, as in Field Service. A requirement's duration is the sum of its work order's incident and service estimates. When there are none, it takes this default. With no default it has no duration, and dragging it onto the board books 1 hour. Set a default if your visits have a usual length. |
| Booking statuses and colours | Settings › Booking Statuses | The colour shows on the schedule board. Keep the five starting statuses: the logic relies on their Field Service Status. |
| Work order types, incident types, priorities | Settings › Work Orders | Incident types bring their products, services, service tasks and characteristics to new work orders. |
| Products, services and units | Settings › Products | Products of type Service are used as services on work orders. A product's Product ID is also its barcode value for scanning. |
| Warehouses (optional) | Settings › Products › Warehouses | Places products are taken from, such as a depot or a van. Give a technician a default warehouse on their resource (General tab): products they add on their bookings get it, and it can be changed on the line. The technician sees it on each product in the list. Nothing is counted: stock stays in the ERP. |
| Territories (optional) | Settings › Territories | Create territories, add each technician's territories on their resource (Territories and Crews tab), and optionally import postal codes for each territory. A new work order gets its territory from its postal code, otherwise from its customer's Service Territory (account form, Field Service tab). |
| Crews (optional) | Resources › Crews | A crew is a resource of type Crew with a time zone. Plan who is on it in **Resources › Crew Planner**, or with the **Crew planner** button on the resource lists. |

## 6. The schedule board

Dispatchers open **Schedule Board** at the top of Service › Work Orders in the back-office app. It runs in the browser and is online only.

You configure it with ordinary views:
- **Resource rows:** the views of Bookable Resource. Dispatchers pick one on the board, such as *Active Bookable Resources*.
- **Requirements to schedule:** the Resource Requirement views *Active Requirements*, *Unscheduled Work Orders* and *Overdue Requirements*.
- **Booking cards:** the columns of the Bookable Resource Booking view *Schedule board card*, in order. Change that view to change every card.
- **Saved filters:** a dispatcher's **Save as view** creates a personal view, which they can share like any other view.

The board remembers each dispatcher's choices in their browser: the selected views, time scale, zoom and time zone, Hide non-working hours, whether the filter row is open, the height of the requirement list, and **Also filter requirements**.

Territories, preferred resources and crews show on the board by themselves once they are set up: the **Territory** filter in the filter row, a ♥ for a customer's or job's preferred technicians in Find availability (from the *Preferred Resources* lists on the account and work order forms), and crews as rows that expand to their members. Who is on which crew is planned in **Resources › Crew Planner**.

The board's time zone list says when the board shows a different time zone from the user's own Dataverse time zone (**Settings**, **Personal app settings**). Booking forms use the user's own time zone, so it's best to keep the two the same.

## 7. Agreements

Agreements generate work orders for recurring work, such as a monthly inspection (D41). A dispatcher creates an agreement in **Service › Agreements**, adds booking setups (how often, and what each work order contains) and sets it to **Active**. Booking dates appear at once, and each becomes a work order a set number of days before the visit, booked to a preferred technician if the setup says so.

**The clock** is a scheduled cloud flow, *Open Field Service - Process agreements*, which runs every hour and only calls Open Field Service's *Process Agreements* action. The install switches it on, and it runs every hour from the first (tested 9 December 2026, also after an upgrade). It shares one connection reference, *Open Field Service - Dataverse*, with the setup flow (section 2). An import in Power Apps gives it a connection made with your sign-in, so both flows run as you, and you own them.

After the first install:
1. In the flow's details, add the Open Field Service app under **Associated apps**. Microsoft's licensing covers a scheduled flow with Power Apps Premium when it is associated with the app and its owner has Power Apps Premium. [Microsoft: Power Automate licensing FAQ](https://learn.microsoft.com/power-platform/admin/power-automate-licensing/faqs)
2. If your account may be removed one day, for example a consultant's, give the flows a service account. In Power Apps, open **Solutions**, then **Open Field Service**, then **Connection references**. Open *Open Field Service - Dataverse* and choose a Dataverse connection of a service account, or of a long-lived administrator, with the Open Field Service - Administrator role, creating the connection if needed. Do this on the connection reference, not in the flow designer: connecting the flow in the designer makes a second connection reference, and changes the managed flow in an unmanaged layer. You must own the connection, or have it shared with you as *Can use*.

With the package, the connection reference stays empty: a connection is a sign-in that belongs to a user in one environment, so it never travels in a solution. The flows still ran in a test install that way, but Microsoft doesn't document which account a flow uses then, so set a connection as in step 2.

Who is who:
- **The flows' owner** is the person who installed the solution. Microsoft's licensing counts the clock as theirs, so they need Power Apps Premium.
- **The connection's account** is the one the flows use to call Dataverse: the installer's, or the service account you choose. If that account is disabled, the clock stops.

**Updates** keep all of this. Importing a new version doesn't switch the clock on or off, as Microsoft documents and the upgrade test confirmed, and keeps the connection, because the solution never carries one. Microsoft doesn't say whether an import keeps the flow's association with the app, so check **Associated apps** after an update. [Microsoft: Import a solution that contains flows](https://learn.microsoft.com/power-automate/import-flow-solution) · [Microsoft: Connection references](https://learn.microsoft.com/power-apps/maker/data-platform/create-connection-reference)

**Automated deployments** with Power Platform Build Tools can fill in the connection reference during the import with a deployment settings file. [Microsoft: Pre-populate connection references and environment variables](https://learn.microsoft.com/power-platform/alm/conn-ref-env-variables-build-tools)

**Settings** are in **Settings › Agreements › Field Service Settings**: how many months of booking dates are kept ahead (12), how many days before a visit its work order is generated (7), the time of day (02:00, in each agreement owner's time zone), and whether new booking setups generate work orders automatically. An agreement can have its own time, and a booking setup its own number of days.

**When work orders don't appear:** the view *Missed booking dates* (Service › Agreements › Booking Dates) lists dates that should already have a work order. The clock may be off or its connection broken, or a date's background job failed: failed jobs show with their error under **System Jobs** (Advanced settings). A dispatcher can generate any date at once with **Generate Work Order** on the booking date's form.

## 8. Inspections

Inspections are checklists that technicians fill in on a work order service task, such as a lift safety check (D42). The answers are saved as the technician goes, also offline, and completing the inspection saves a PDF on the work order's timeline.

**Build a template** in **Settings › Inspections › Inspection Templates**:
1. Create a template and give it a name. The designer below the details has three tabs: **Questions** (pages on the left, questions in the middle, the selected question's settings on the right), **Preview** (the checklist as technicians see it, with its rules working) and **JSON** (the template as text).
2. Add pages and questions. A question's **Shown when** setting shows it only after a certain answer, for example "Describe the fault" only when "Do the doors close properly?" is No. A **Repeating table** lets technicians add a row per item, such as one per machine.
3. Save, then select **Publish** and save again. Publishing locks the template as version 1. To change it later, select **Revise**, change it, and publish again: work orders that already have it keep the version they got.

Templates can also be **imported** from a .json file, for example one written by an AI tool or exported from Dynamics 365 Field Service, and **exported** to one. The format, with an example and a prompt for AI tools, is in [Inspection templates: the format](inspection-templates.md).

**Use a template** by picking it as **Inspection Template** on a service task type (**Settings › Work Orders › Service Task Types**). Work order service tasks of that type get it, also through incident types and agreements, at the template's latest published version. A template can also be picked on an incident type's or agreement's service task, or on a single work order service task.

**Filling in:** the work order service task opens on its **Inspection** tab. Photos are made smaller before they're stored (at most 1,600 pixels) and kept as notes. **Complete inspection** checks the required answers, sets the task's % Complete to 100, saves the PDF and makes the checklist read-only; the technician then sets the task's **Result** and saves. **Edit answers** corrects a completed inspection and saves a new PDF.

**Where to find them:** **Settings › Inspections** has **Inspections**, the work order service tasks that have an inspection, with their Result, and **Inspection Templates**.

**Reports are up to you.** Open Field Service doesn't present the inspection data, but it has what you need to: every answer is a row in the *Inspection Question Response* table, with the question, the answer, a number value for numbers and ratings, and the work order, customer, asset, technician and date. The rows are made by a background job a few seconds after an inspection is completed or corrected. Use them with:
- **charts**: *Inspection Results* on the tasks, which shows with **Show chart** above the Inspections list, and *Answers by Response*, *Answers by Question and Response* and *Average Number Value by Question* on the answers, for a dashboard of your own or Advanced find;
- **a dashboard of your own**: in Power Apps, open your own solution, select **New › Dashboard**, place the charts and the view *Inspection Answers Last 30 Days* on it, and add it to the Open Field Service app's navigation in the app designer. Keep it in your own solution, so updates of Open Field Service don't touch it (section 11);
- **Excel and Power BI**: export the views, or connect Power BI to the table.

**Licences and third-party code:** the inspection controls include the SurveyJS Form Library and pdf-lib, both MIT licensed and free to use and redistribute ([third-party notices](../THIRD-PARTY-NOTICES.md)). Nothing extra needs to be bought.

## 9. The technician app and offline

Technicians use **Power Apps mobile** on their phone or tablet:
1. Install Power Apps from the App Store or Google Play and sign in with the work account.
2. Open **Open Field Service Mobile**. The first sync downloads the offline data.

The app's lists show the technician's own bookings (*My Bookings*) and the work orders they are booked on (*My Booked Work Orders*).

The offline profile *Open Field Service Mobile - Offline Profile* downloads:
- the technician's own bookings that start or end today or in the next 7 days;
- the work orders of those bookings, with their incidents, products, services, service tasks and notes;
- the inspections of those service tasks, with their photos, and the inspection templates;
- the customers, locations and assets of those work orders;
- the technician's time off;
- the settings tables that lookups need.

**Tasks, products and services:** on the booking's *Tasks, Products and Services* tab and the technician's work order form, they show as a list (the *Work Order Lines* component). Technicians tick a task done or a product or service Used, change a product's quantity or a service's duration with − and + (a service shows its estimated duration until it is Used, then the actual duration), add several at once with **+ Add** (added as Used, with the product's unit and price), and tap a row to open it. A task with a checklist shows a small checklist icon; the checklist ticks it when completed. Each task row also shows one column technicians can write in, Description by default. To choose another, open the form in Power Apps, select the *Service Tasks* subgrid, and under **Components** set **Editable column** to the column's logical name, such as `ofs_actualduration`. Text, number, choice and yes/no columns work. The office's main work order form keeps the standard lists.

**Barcode scanning:** on phones and tablets, Asset Tag and Product ID have Microsoft's barcode scanner, and **Scan** in a work order's product list adds a product by its barcode. Searching by scanning in the app's search needs a connection and Dataverse search switched on for the environment (on by default).

It syncs every 5 minutes, as Microsoft's Field Service profile does. To change tables, filters or sync intervals, edit the profile in Power Apps: open the technician app in the app designer and go to **Settings**, then **General**. Microsoft's limits apply: at most 15 tables of related rows only, fewer than 100 tables, and no more than 3,000,000 records. [Microsoft: Set up mobile offline](https://learn.microsoft.com/power-apps/mobile/setup-mobile-offline)

## 10. Updating

1. Check the release notes. They name every change to a table, column, form, view, role or the board, so you can compare them with your own changes.
2. Make sure *Allow publishing of canvas apps with code components* is still on, and that the agreements clock flow is on (section 7).
3. Import the new `OpenFieldService_managed.zip` in Power Apps as in section 2, or install the new package. Power Apps shows the version installed and the version in the update, and **Upgrade** is chosen under **Advanced settings**. Under **Connections** nothing needs filling in: leave *Review and adjust all connections* off to keep the connection you have.

The update keeps your data and settings. In a test on 9 December 2026 (1.0.2.0 to 1.0.3.0, about 7 minutes) a renamed booking status and a changed agreement setting were kept, the starting data was not touched, the setup flow stayed off and the clock stayed on.

What happens to your changes ([solution layers](https://learn.microsoft.com/power-platform/alm/solution-layers-alm)):
- **Forms, apps and the site map** merge, so you get our changes around your own.
- **Other components,** such as a view or a column's settings: your version stays active. You won't see our change to that same component until you remove your own.
- **Components we remove** are deleted by the upgrade. We announce removals one release ahead.

## 11. Making changes the safe way

- **Use your own solution and publisher.** Make your changes in a solution of your own, with your own publisher prefix, never directly in ours. Open Field Service is managed, but every component allows customization.
- **Security roles:** copy ours and change the copy, so our updates don't overwrite your role. A copy keeps its privileges through an update (tested 9 December 2026), but it doesn't get privileges for tables a new version adds: the release notes name those, so add them to your copy.
- **Rules:** add checks on bookings and work orders as plugins in your own solution, so they apply to every way a record is saved, including the board. Our rules are separate plugin steps, so you can switch one off and replace it with your own.
- **The schedule board:** change it through its views, the booking status and priority colours, and the standard forms. For more, copy the board's code under your own name from GitHub, on your own page. Our updates then leave your copy alone.
- **No flows for save-time rules:** the app's own logic uses plugins, form scripts and business rules, so its behaviour doesn't depend on flow timing. The one flow, the agreements clock, only calls an action every hour; you can turn it off and call *Process Agreements* (`ofs_ProcessAgreements`) on your own timetable instead.

## 12. Removing Open Field Service

Deleting the managed solution deletes its tables **and all their data**: work orders, bookings, time entries, resources and settings. Export what you need first. The standard tables Account, Contact and User stay, with their data.

## Good to know

- **Overlaps and availability guide, they don't block** (D09). The board shows overlaps and time outside working hours; dispatchers decide.
- **Maps, routing and optimization** are not part of Open Field Service.
- **Copilot:** Open Field Service doesn't use Copilot. Copilot features in the environment, such as form fill assistance, are Microsoft settings you control in the admin center.
