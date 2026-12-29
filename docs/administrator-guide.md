# Administrator guide

For the person who installs and runs Open Field Service in a company's Power Platform environment. Open Field Service mirrors Dynamics 365 Field Service, so its tables, labels and roles will look familiar to anyone who knows Field Service ([decision log](../architecture/00-project-scope/decision-log.md), D17).

**What you install:** one managed solution, *Open Field Service* (publisher prefix `ofs`), which you import in Power Apps. Each release also has it in a Package Deployer package, for Windows and pipelines. It contains:
- the tables, forms, views and business logic;
- four security roles;
- two model-driven apps: **Open Field Service** for the back office and **Open Field Service Mobile** for technicians;
- the schedule board;
- agreements, with the clock flow that generates their work orders (on from the install, section 7);
- inspections: checklist templates, the checklist on work order service tasks, its PDF and reports (section 8);
- cases, knowledge articles and email to cases, with a flow that is off until you set up a mailbox (section 9);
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

The import takes about 20 minutes; Power Apps shows its progress at the top of the Solutions page. If it ends with a yellow message that a flow may not have turned on, that is the flow for email to cases, which is meant to be off (section 9). Then the setup flow, *Open Field Service - Add starting data after install*, runs by itself within a few minutes. It adds the starting data and switches itself off:
- six booking statuses: Scheduled, Traveling, In Progress, Completed, Canceled and Follow-up required (D10, D52);
- three requirement statuses: Active, Completed and Canceled;
- the Booking Setup Metadata row that names the default statuses (D31);
- the *Standard week* work hour template: Monday to Friday, 08:00–16:00 (D03);
- the Field Service Settings row (D41, D52), with Assigned Jobs and Pickup off and Start Now Status Traveling.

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
| Open Field Service - Resource | Technicians | Open Field Service Mobile. Works from their own bookings and assigned jobs, takes open jobs, and records time, tasks, products and services. |
| Open Field Service - Customer Service | Office staff who handle cases, and teams that own case queues | Open Field Service. Cases, case assets, knowledge articles and email to cases (section 9). Give it with Dispatcher to make work orders from cases. |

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
| Booking statuses and colours | Settings › Booking Statuses | The colour shows on the schedule board. Keep the starting statuses: the logic relies on their Field Service Status. Traveling is the status of a visit the technician has started and is driving to. |
| Work order types, incident types, priorities | Settings › Work Orders | Incident types bring their products, services, service tasks and characteristics to new work orders. |
| Products, services and units | Settings › Products | Products of type Service are used as services on work orders. A product's Product ID is also its barcode value for scanning. |
| Warehouses (optional) | Settings › Products › Warehouses | Places products are taken from, such as a depot or a van. Give a technician a default warehouse on their resource (General tab): products they add on their bookings get it, and it can be changed on the line. The technician sees it on each product in the list. Nothing is counted: stock stays in the ERP. |
| Territories (optional) | Settings › Territories | Create territories, add each technician's territories on their resource (Territories and Crews tab), and optionally import postal codes for each territory. A new work order gets its territory from its postal code, otherwise from its customer's Service Territory (account form, Field Service tab). |
| Depots (optional) | Resources › Organizational Units | A depot or office with its address. On a technician's resource (General tab, Scheduling), **Start Location** and **End Location** say where their day starts and ends: their own address (Resource Address), their **Organizational Unit**'s, or nowhere (Location Agnostic, the default). Travel is counted from there. |
| Travel (optional) | Settings › Agreements › Field Service Settings, *Geocoding and Travel* tab | **Calculate Travel** turns on the travel estimate on the board and in the technician app. It is a straight-line estimate: the figures (detour factor, start-up minutes, two speeds, the allowance for jobs without a location) use sensible defaults while left empty. Off, no travel shows anywhere. |
| Drive times from Azure Maps (optional) | The same tab | **Azure Maps Drive Times** replaces the estimate with the real drive to each visit: along the roads, with the traffic expected at that day and time. It needs **Calculate Travel** and an **Azure Maps Key** (next row), and is off by default. Each new or moved visit uses one to three routes. Azure Maps includes 1,000 routes a month and then charges about USD 4.50 per 1,000 (list price, December 2026; check Microsoft's price list). The drive is saved on the booking a few seconds after it is made or moved, as **Estimated Travel Duration** (with the start-up minutes) and **Estimated Travel Distance** in km. On the board, point at the travel in front of a visit to see whether it is the real drive or the estimate. Visits already planned when you turn it on, and visits Azure Maps has no answer for, show the estimate. Assign and the suggested order of jobs always use the estimate. |
| Map positions (optional) | The same tab | Travel needs the latitude and longitude of addresses. Typed in, they are used as they are. To look them up automatically, get an Azure Maps account in your own Azure subscription, give yourself the **Open Field Service - Maps Key** field security profile (Power Platform admin center, **Settings**, **Users + permissions**, **Column security profiles**), enter the key in **Azure Maps Key** and switch on **Auto Geo Code Addresses**. From then on, changed addresses of accounts, functional locations, work orders and organizational units are looked up in the background, and those of contacts and users who are resources. A work order at the same address as its location, customer or contact copies their position instead of a new lookup. **Geocode Missing** on the settings form's command bar finds the position of existing addresses: choose which kinds of records, and it shows the most calls it can make first. Only people with that profile, and System Administrators, can see the key; it is never sent to the technicians' or dispatchers' browsers. Azure Maps charges per lookup after its free monthly allowance. |
| Assigned jobs and pickup (optional) | Settings › Agreements › Field Service Settings, *Planning* tab | **Assigned Jobs and Pickup** lets dispatchers give a technician a job with a due window, or leave it open for pickup, and the technician picks the time (section 6). **Start Now Status** is what Start now in the technician app sets, Traveling by default. |
| Crews (optional) | Resources › Crews | A crew is a resource of type Crew with a time zone. Plan who is on it in **Resources › Crew Planner**, or with the **Crew planner** button on the resource lists. |

## 6. The schedule board

Dispatchers open **Schedule Board** at the top of Service › Work Orders in the back-office app. It runs in the browser and is online only.

You configure it with ordinary views:
- **Resource rows:** the views of Bookable Resource. Dispatchers pick one on the board, such as *Active Bookable Resources*.
- **Requirements to schedule:** the Resource Requirement views *Active Requirements*, *Unscheduled Work Orders* and *Overdue Requirements*.
- **Booking cards:** the columns of the Bookable Resource Booking view *Schedule board card*, in order. Change that view to change every card.
- **Saved filters:** a dispatcher's **Save as view** creates a personal view, which they can share like any other view.

The board remembers each dispatcher's choices in their browser: the selected views, time scale, zoom and time zone, Hide non-working hours, whether the filter row is open, the height of the requirement list, and **Also filter requirements**.

**Flexible planning** lets technicians pick the time of their own jobs. Switch it on in **Settings › Agreements › Field Service Settings**, tab **Planning**: **Assigned Jobs and Pickup** = Yes (a new install has it off, and then the board and the technician app work with bookings only). Then, besides booking a time, a dispatcher can **assign** a job: drop it on a technician's name, or on a week in the **Weeks** scale, or select it and press **Assign**, which ranks the people who may do it by when they would be done, like Find availability. Assigning never changes the job's From and To Date; the technician picks the time within them. A job can also be marked **Open for Pickup** on the requirement, for any technician who may do it to take. The requirement views *Assigned Jobs* (assigned, nothing booked yet, by technician) and *Open for Pickup*, also on the board's requirement pane, and *Assigned Jobs* on the resource form, list them; the views you plan from leave them out. Each technician's name on the board shows their booked hours and a chip with their assigned jobs not booked yet (*2 jobs · 7 h*), and **At risk** lists the jobs not fully booked that are due within two days or overdue. A preference row of type **Restricted** on an account or work order keeps a technician off that customer's or job's work.

**Start Now Status**, on the same tab, is the booking status a visit gets when a technician presses **Start now** in the app; it defaults to **Traveling**, and **Arrived** then sets In Progress. An environment installed before this has no Traveling status: add one in **Booking Statuses** with Field Service Status *In Progress* and pick it here, or leave the setting empty for In Progress straight away. Turning **Assigned Jobs and Pickup** off asks first, then gives every assigned or pickup job back to the office within a minute or so; deactivating a technician gives their jobs back too.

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
- **a dashboard of your own**: in Power Apps, open your own solution, select **New › Dashboard**, place the charts and the view *Inspection Answers Last 30 Days* on it, and add it to the Open Field Service app's navigation in the app designer. Keep it in your own solution, so updates of Open Field Service don't touch it (section 12);
- **Excel and Power BI**: export the views, or connect Power BI to the table.

**Licences and third-party code:** the inspection controls include the SurveyJS Form Library and pdf-lib, both MIT licensed and free to use and redistribute ([third-party notices](../THIRD-PARTY-NOTICES.md)). Nothing extra needs to be bought.

## 9. Cases

Cases are customer calls, emails and web requests that the office answers or turns into work orders (D53). They are Open Field Service's own tables, not Dynamics 365 Customer Service's, so they need no Customer Service licence. Only people with the **Open Field Service - Customer Service** role work with cases; technicians read the case and its knowledge articles from their work order. If you don't use cases, give the role to nobody and leave the email flow off: nothing of cases then shows anywhere.

**The basics**, in the Open Field Service app under **Customer Service**:
- **Case Categories** (Settings): your own list of what cases are about, such as Breakdown, Maintenance or Billing question.
- **Knowledge Articles**: short how-tos with an incident type. They show on the case, work order and Technician forms for that incident type, offline too. Put manuals on an article as notes.
- **Case Inbox**: one line per case, the newest email first, unread in bold, with the email beside it. Answer, take the case (**Assign to Me**) or open it from there. Choosing a case marks it read for the whole team; **Mark as Unread** undoes that. While the inbox is on screen it checks every minute for new email and shows it in the list, without disturbing the email you are reading.
- **Cases**: *My Active Cases*, *Unassigned Cases* (nobody has taken them from the team yet), *Cases in My Queues* (on your teams' queues; **Owner** shows whether the team still has the case or someone took it with **Assign**) and *Cases Ready to Resolve* (all their work orders done).

On a case, put the customer's assets on the **Assets** tab with **Add assets** (below), then **Convert to Work Order**: the work order gets the account, contact, priority, incident type, location, agreement and description, and on saving, the assets with **Add to Work Order** = Yes become its incidents. Every work order from the case gets them; set it to No for an asset the next one shouldn't have. **Resolve Case** asks for the Resolution first. Users who convert cases need the Dispatcher role as well. The **Emails** tab shows the case's emails as a mailbox does, with Reply, Reply All, Forward and New Email. The timeline leaves them out until you tick **Email** in its filter; to change that for everyone, edit the timeline's filter on the Case form in your own solution. The **Attachments** tab shows the files from the case's emails and notes, each once however many emails repeat it.

**Assets on cases and work orders.** The case's **Assets** tab shows the assets the case is about. Each has an incident type (empty means the case's own), a description and **Add to work order**, changed right in the list, and shows the work order it went to and whether it is resolved. Choosing an asset's name opens the asset; the cross takes it off the case. The work order's **Incidents** tab shows its incidents under their asset: tick **Resolved**, **Open** an incident with its products, services and tasks, or make it the primary one from its menu.

**Add assets**, on both tabs, opens a list of the customer's assets. Tick as many as you need and add them in one go; the search finds names and asset tags, and **All assets** shows every customer's. **New asset** makes a missing one for this customer. On a work order you choose one incident type for everything you tick, and the window says how much time it adds to the job; for assets that need another type, add them in a second round. If the work order's primary incident has no asset yet and the same type, the first asset you tick goes there. An asset added to a case after its work order was made goes on the next work order, not on that one.

**Email to cases, for each address:**
1. **A shared mailbox** in Exchange Online, such as service@yourcompany.com. Server-side sync must be set up for the environment, as for any Dataverse mailbox.
2. **A team** that will own the cases, such as Service desk, with its members and the **Open Field Service - Customer Service** role. The team needs the role itself: Dataverse requires the owner of a queue, its mailbox and its cases to be able to read them.
3. **A queue**: **Customer Service › Case Queues › New**. Name, **Incoming Email** = the address, **Owner** = the team, **Create Cases** = Yes, **Convert Incoming Email To Activities** = *All email messages*. Each queue decides for itself whether to reply automatically: in the **Automatic Reply** section, **Send Automatic Response** = Yes sends a reply to whoever sent the first email, from the **Response Email Template** (see below); No sends none. The **Replies to Closed Cases** section says what a reply to a resolved or canceled case does (see below). Pointing at a field's label shows what it does.
4. **The mailbox**: saving the queue makes its mailbox. Open it from the queue's **Mailbox** field, choose **Approve Email** (this needs an administrator allowed to approve mailboxes), then **Test & Enable Mailbox**, and wait until incoming email shows *Success*. [Microsoft: Connect to Exchange Online](https://learn.microsoft.com/power-platform/admin/connect-exchange-online)
5. **The flow**, once, for all addresses: in Power Apps, open **Solutions › Open Field Service › Cloud flows**, then *Open Field Service - Create cases from email*, and turn it on. It shares the clock's connection reference (section 7); add the Open Field Service app under **Associated apps** in the same way.
6. **Test**: send an email to the address from outside the company. Within a few minutes a case appears in the *Case Inbox*, with the email on its Emails tab and, if switched on, the automatic reply sent from the queue.

**The automatic reply.** Make an email template under **Settings › Templates › Email Templates** (Advanced Settings), as an organization template with category **Contact**, so it can greet the customer with fields such as First Name. Write `{CaseNumber}` where the case number goes; the subject gets *[CASE-…]* by itself. Then pick it on the queue: the **Response Email Template** field searches the templates like a lookup, and the cross removes it. Account and User templates work too: an Account template is filled in from the case's account. A User template can't name a person, since Dataverse fills it in for the system, but it suits one text for every sender, including senders who aren't contacts yet. A sender who isn't a contact yet, or a case without the record the template needs, gets a short English text instead, and so does a queue without a template; the flow's run history says why. Leave out user fields, such as a signature with the sender's name: Dataverse fills the template in for the system, so they would read *SYSTEM*; write the company's name as text. Template attachments are not sent. Unknown addresses get a reply only when the environment allows email to unresolved recipients (Power Platform admin center › Settings › Email).

**Replies to closed cases.** On the queue, **Reply to Closed Case** decides what an email does when it belongs to a resolved or canceled case: **Reopen Case** (the default) sets the case back to In Progress; **Create New Case** makes a new case from it, with the automatic reply, and leaves the old one closed; **Keep on Closed Case** only puts the email on the closed case. **Resolved Since** is a quiet period after a case is closed, such as 1 hour or 1 day. Customers often answer a closing email with "thanks"; a reply within the quiet period only goes on the closed case, so it neither reopens the case nor makes a new one. Replies after it follow Reply to Closed Case. Left empty, every reply counts. Out-of-office replies never reopen a case. Later replies in the same email thread join the new case instead of making another.

**How email finds its case.** Dataverse puts replies on the case they answer. Otherwise the flow links an email that follows on from one on a case, or whose subject holds a case number such as CASE-000123, and makes a new case from anything else. Automatic replies such as out-of-office never make a case. Email written on a case goes out from its queue with the case number in the subject, so the answer comes back to the case. A reply never goes to the queue itself, also with Reply All.

**When email doesn't become a case:** the view **Emails Not Linked to a Case** (Customer Service › Cases) lists email to a case queue that is on no case 10 minutes after it arrived. The flow may be off, or its connection broken. Each run in the flow's history says what happened to the email; a failed automatic reply shows there as a failed second step, and the reply waits as a draft on the case. Email that arrived while the flow was off isn't processed when you turn it on: open it and set **Regarding** to a case, or make a case from it.

**Your own rules,** such as a category from words in the subject or a priority for certain customers, go in flows of your own in your own solution, for example *when a case is created with Origin Email*. Don't edit the Open Field Service flow: changes to a managed flow make an unmanaged layer, and updates stop reaching it (section 12).

**With Dynamics 365 Customer Service in the same environment:** Open Field Service touches only queues with **Create Cases** = Yes, and leaves alone any email that Dataverse has already linked to another record, such as a Customer Service case. Don't give a queue both Create Cases and a Customer Service record creation rule, or both make a case. Customer Service's cases and Open Field Service's are separate tables: a work order's Case is always an Open Field Service case.

**Turning cases off:** turn the flow off, set Create Cases to No on the queues, and remove the Customer Service role from everyone.

## 10. The technician app and offline

Technicians use **Power Apps mobile** on their phone or tablet:
1. Install Power Apps from the App Store or Google Play and sign in with the work account.
2. Open **Open Field Service Mobile**. The first sync downloads the offline data.

The app opens on **My work**, in three tabs. **Now** shows the visit in progress or the next one, with **Start now** (the visit becomes Traveling and starts when they will be there) or **Arrived** (In Progress from that minute), then the rest of today and the next working day. While a visit is Traveling, **Google Maps** opens the way there in the phone's maps app; on an iPhone there is **Apple Maps** as well. With assigned jobs on, **Jobs** lists their jobs not booked yet in a suggested order, and *Available* the open jobs they may take, nearest first. **Start now** books a job from now, **Book** books it at a time they choose, **Give back** returns it to the office, and **Take** gives them an open job. **Calendar** shows a month (or a week) with each day's booked and free time, and books a job into free time. Take needs a connection; everything else works offline. On a computer the same list shows as an ordinary view. The work orders list opens on *My Booked Work Orders* (still to do), with *My Assigned Work Orders* (assigned, nothing booked yet) and *My Completed Work Orders*.

The offline profile *Open Field Service Mobile - Offline Profile* downloads:
- the technician's own bookings that start or end today or in the next 7 days;
- the jobs assigned to them, with their work orders, and their own work hours;
- the work orders of those bookings, with their incidents, products, services, service tasks and notes;
- the inspections of those service tasks, with their photos, and the inspection templates;
- the customers, locations and assets of those work orders;
- the technician's time off;
- the settings tables that lookups need.

**Tasks, products and services:** on the booking's *Tasks, Products and Services* tab and the technician's work order form, they show as a list (the *Work Order Lines* component). Technicians tick a task done or a product or service Used, change a product's quantity or a service's duration with − and + (a service shows its estimated duration until it is Used, then the actual duration), add several at once with **+ Add** (added as Used, with the product's unit and price), and tap a row to open it. A task with a checklist shows a small checklist icon; the checklist ticks it when completed. Each task row also shows one column technicians can write in, Description by default. To choose another, open the form in Power Apps (*Booking - Tasks, Products and Services* for bookings, *Technician* for work orders), select the *Tasks, Products and Services* subgrid, and under **Components** set **Editable column** to the column's logical name, such as `ofs_actualduration`. Products and services have the same setting, empty by default. Text, number, choice and yes/no columns work. The office's main work order form keeps the standard lists.

**Jobs with several assets:** when a work order has more than one incident, the same tab shows a card for each asset, with its tag, its location and how many of its tasks are done. Tapping a card opens its tasks, products and services and folds the others. What is added on a card belongs to that asset, and **Mark as resolved** marks the incident resolved, as on the work order's Incidents tab. An incident without an asset has its own card, and *Without an asset* at the bottom is for what concerns the whole job.

**Directions:** the maps buttons are on a visit that is Traveling in *My work*, and at the top of the booking form, with the address, whatever the status. They use the work order's latitude and longitude, otherwise its address; a work order without either has no buttons. If the maps app isn't on the phone, the same directions open in the browser. The buttons show offline too, but the maps app itself usually needs a connection to find the way.

**Incidents:** technicians see the work order's incidents under their asset and tick them **Resolved**, on the work order's Incidents tab or with the tasks, products and services. Adding incidents is for the office: the technicians' role can't create them.

**Barcode scanning:** on phones and tablets, Asset Tag and Product ID have Microsoft's barcode scanner, and **Scan** in a work order's product list adds a product by its barcode. Searching by scanning in the app's search needs a connection and Dataverse search switched on for the environment (on by default).

It syncs every 5 minutes, as Microsoft's Field Service profile does. To change tables, filters or sync intervals, edit the profile in Power Apps: open the technician app in the app designer and go to **Settings**, then **General**. Microsoft's limits apply: at most 15 tables of related rows only, fewer than 100 tables, and no more than 3,000,000 records. [Microsoft: Set up mobile offline](https://learn.microsoft.com/power-apps/mobile/setup-mobile-offline)

## 11. Updating

1. Check the release notes. They name every change to a table, column, form, view, role or the board, so you can compare them with your own changes.
2. Make sure *Allow publishing of canvas apps with code components* is still on, and that the agreements clock flow is on (section 7).
3. Pick a time when nobody works in Open Field Service. The update takes 5 to 10 minutes, and background work on records saved meanwhile, such as copying an incident type's lines to a new work order, can time out.
4. Import the new `OpenFieldService_managed.zip` in Power Apps as in section 2, or install the new package. Power Apps shows the version installed and the version in the update, and **Upgrade** is chosen under **Advanced settings**. Under **Connections** nothing needs filling in: leave *Review and adjust all connections* off to keep the connection you have.

**A yellow message afterwards is normal:** *Solution "Open Field Service" imported, but one or more flows may not have turned on … no state change was requested*. It is about *Open Field Service - Create cases from email*, which stays off until you use email to cases (section 9).

The update keeps your data and settings. In a test on 28 December 2026 (1.0.8.0 to 1.0.9.0, 10 minutes) all 560 records were unchanged, the setup flow stayed off and the clock stayed on. In an earlier one (1.0.2.0 to 1.0.3.0) a renamed booking status and a changed agreement setting were kept too.

### After an update

An update brings the new tables, screens and settings, but doesn't switch new features on, and it doesn't add new starting data: that is only added at the first install.

- **The first time someone opens the app** after an update, it can still show the previous version of a list or page. Close the app or the browser tab and open it once more.
- **New features** that are optional stay off until you turn them on: assigned jobs and pickup, geocoding, travel and drive times from Azure Maps (sections 5 and 6), and email to cases (section 9).
- **Starting data new since you installed** you add yourself if you want it. From 1.0.8.0 or earlier, that is the booking status **Traveling**, which you then pick as **Start Now Status** (section 6). Without it, **Start now** in the technician app sets In Progress.
- **Your own copies of our roles** don't get access to new tables. Compare your copy with our role, and add what the release notes name. From 1.0.8.0 or earlier: *Organizational Unit* and *Warehouse* for all roles; for technicians also Read on the case tables and Preferred Resources, Create on Bookable Resource Booking, and Write and Append on Resource Requirement.
- **Cases** need the role *Open Field Service - Customer Service*, which you give to the people who work with them.

### Your changes

What happens to your changes ([solution layers](https://learn.microsoft.com/power-platform/alm/solution-layers-alm)):
- **Forms, apps and the site map** merge, so you get our changes around your own.
- **Other components,** such as a view or a column's settings: your version stays active. You won't see our change to that same component until you remove your own.
- **Components we remove** are deleted by the upgrade. We announce removals one release ahead.

## 12. Making changes the safe way

- **Use your own solution and publisher.** Make your changes in a solution of your own, with your own publisher prefix, never directly in ours. Open Field Service is managed, but every component allows customization.
- **Security roles:** copy ours and change the copy, so our updates don't overwrite your role. A copy keeps its privileges through an update (tested 9 December 2026), but it doesn't get privileges for tables a new version adds: the release notes name those, so add them to your copy.
- **Rules:** add checks on bookings and work orders as plugins in your own solution, so they apply to every way a record is saved, including the board. Our rules are separate plugin steps, so you can switch one off and replace it with your own.
- **The schedule board:** change it through its views, the booking status and priority colours, and the standard forms. For more, copy the board's code under your own name from GitHub, on your own page. Our updates then leave your copy alone.
- **No flows for save-time rules:** the app's own logic uses plugins, form scripts and business rules, so its behaviour doesn't depend on flow timing. The one flow, the agreements clock, only calls an action every hour; you can turn it off and call *Process Agreements* (`ofs_ProcessAgreements`) on your own timetable instead.

## 13. Removing Open Field Service

Deleting the managed solution deletes its tables **and all their data**: work orders, bookings, time entries, resources and settings. Export what you need first. The standard tables Account, Contact and User stay, with their data.

## Good to know

- **Overlaps and availability guide, they don't block** (D09). The board shows overlaps and time outside working hours; dispatchers decide.
- **A map, routing and optimization** are not part of Open Field Service. Directions open in the phone's own maps app (section 10).
- **Copilot:** Open Field Service doesn't use Copilot. Copilot features in the environment, such as form fill assistance, are Microsoft settings you control in the admin center.
