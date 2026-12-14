# Build plan

**Accepted (D40) · project owner · 28 November 2026.** How Open Field Service is built, shipped and updated, and in what order. The project owner's aim is the same as with Field Service: companies can change any part of the app in their own environment and still install official updates without losing their changes. The publisher prefix is `ofs` (D38) and the licence is Apache 2.0 (D39).

## Publisher and names

- **Publisher:** Open Field Service, with the customization prefix `ofs`. Every table and column is `ofs_` plus Microsoft's logical name without `msdyn_` (D22).
- **Choice values:** the publisher's option-value prefix is a five-digit number chosen when the publisher is created, and recorded in the decision log then. All our own choice values use it (D20). It must not be Field Service's 69097.
- **Chosen once:** the prefix and the option-value prefix can't be changed after the first release without recreating every component.

## Environments

| Environment | When | What it is for |
| --- | --- | --- |
| Development | Now | The one place the app is built. It holds the editable (unmanaged) solution, and its source is kept in the GitHub repository. No Dynamics 365 apps are installed. It starts as a **Trial** environment, because a trial licence can only create trial environments: Open Field Service - Dev, in Europe, English (United States), created 28 November 2026. It moves to a Developer environment when a Power Apps Premium licence is bought, by importing the solution from GitHub. |
| Test | From the first managed release | Installing the package as a customer would, and testing each update as an upgrade over a sample customer solution. With no Dynamics 365 apps, it is also the clean-environment test for D01. A sandbox in the tenant, or a second account's developer environment. |

A second environment is needed for testing because Microsoft says a managed solution "can't" be imported where its originating unmanaged solution exists. [Solution concepts](https://learn.microsoft.com/en-us/power-platform/alm/solution-concepts-alm)

Since 15 November 2026, each user can create only one developer environment. [Power Apps Developer Plan](https://learn.microsoft.com/en-us/power-platform/developer/plan)

## Tools

The app is built from a Mac, without Visual Studio.

- **Power Platform CLI (`pac`), version 2.16 or later:** signing in, exporting and unpacking the solution, importing, the PCF controls, and creating and pushing plugin packages. It needs the .NET 10 SDK. Package deployment (`pac package deploy`) is Windows-only, so it runs in GitHub Actions on a Windows runner.
- **Web API scripts, kept in the repository:** create the tables and columns through Dataverse's metadata API, with exact schema names, choice values and relationships. They also register the plugin steps, which `pac` can't. Microsoft's Plugin Registration Tool is Windows-only.
- **Azure CLI:** gives the scripts a sign-in token for the Web API.
- **Node.js:** for the PCF controls.
- **Plugins** are shipped as a plugin package, which needs no strong-name signing. They target .NET Framework 4.6.2. A small test plugin proves first that they build on a Mac.

The tools and their sign-ins live outside the repository. A `CONTRIBUTING.md` will list the tools and versions a contributor needs.

## One solution

Everything ships in one solution, as Microsoft recommends for small and medium projects unlikely to be split up later: "keep the number of solutions as small as possible". [Organize your solutions](https://learn.microsoft.com/en-us/power-platform/alm/organize-solutions)

**What's in it:**
- the tables, columns, relationships, choices, views and forms;
- the plugin assembly and its steps;
- the three PCF controls: the schedule board, the work hours editor and the resource work hours calendar, with the shared availability code;
- the board's custom page;
- the back-office and technician apps, with the sitemap;
- the security roles;
- the offline profile;
- auditing turned on for Time Entry.

**Allow customizations:** every component's managed properties are set to allow customization, so companies can change any table, column, form or view. [Managed properties](https://learn.microsoft.com/en-us/power-platform/alm/managed-properties-alm)

## Package and starting data

Releases ship the managed solution, which a company imports in Power Apps (D48), and a Package Deployer package holding the same solution and the minimum starting data, for Windows and pipelines. [Package Deployer](https://learn.microsoft.com/en-us/power-platform/alm/package-deployer-tool)

- **Starting data:**
  - the five booking statuses (D10);
  - the three requirement statuses;
  - the Booking Setup Metadata row (D31);
  - the Standard week work hour template with its calendar rule (D03);
  - the Field Service Settings row for agreements (D41).
- **First install only:** the data is added on first install only. An update never overwrites a company's own statuses or settings. Microsoft doesn't describe this for packages, so the package's own code decides it.
- **Without the package (D48):** the setup flow in the solution, *Open Field Service - Add starting data after install*, runs right after an import in Power Apps. It calls the Set Up Open Field Service action, which adds the same records with the same ids unless Booking Setup Metadata exists, and then switches itself off where the solution is managed. The records are defined once, in `scripts/data/starting-data.mjs`; `scripts/package/starting-data.mjs` writes them for both the package and the plugins.

## Repository and releases

- **One GitHub repository** holds it all:
  - the solution source;
  - the plugin code (C#);
  - the PCF controls (TypeScript);
  - the package;
  - this documentation;
  - `LICENSE` and `NOTICE` (D39).
- **Development:** the development environment syncs to the repository with Dataverse Git integration, which Microsoft recommends for development environments. [Git integration](https://learn.microsoft.com/en-us/power-platform/alm/git-integration/overview)
- **Releases:**
  - GitHub Actions build the plugins, the controls, the managed solution and the package from source.
  - Each release gets a version number and release notes.
  - The notes name every change to a table, column, form, view, role or the board, so companies can check it against their own changes.

## Public repository

Decided by the project owner on 28 November 2026, and settled for the first public version on 14 December 2026.

- **First public version:** 1.0.8.0. The public repository starts from one commit that holds only the files chosen for publication, with no earlier history. The private repository that came before it is archived as a read-only record.
- **Commits** use the GitHub no-reply email address, so no personal address is published.
- **Not published:** the original brief, the scope review and the build notes. The decision log is published whole, reasons included.
- **Private notes:** maintainers keep internal material in an `internal/` folder, which Git ignores, so it never reaches the repository.
- **Changes:** each change is made on a branch and merged into `main` through a pull request. Contributors work the same way, from their own fork. `main` holds finished work, and companies install releases, not `main`.
- **Security reports** come in privately through GitHub's private vulnerability reporting ([SECURITY.md](../../SECURITY.md)).

## How updates reach companies

- **Install:** a company installs the package, so the solution is managed, as Field Service is.
- **Their changes:** a company makes changes in its own solution, with its own publisher and prefix, never directly in ours. To change a security role, it copies ours.
- **Updates:** updates are imported as an Upgrade. The company's changes stay on top. [Solution layers](https://learn.microsoft.com/en-us/power-platform/alm/solution-layers-alm)
  - Forms, apps and the sitemap merge, so a company still gets our form changes around its own.
  - For other components, such as a view or a column's settings, its version stays active. It won't see our change to that same component until it removes its own.
  - Components we remove are deleted by the upgrade.
- **Plugins:** a company adds its own plugins in its own solution, running before or after ours. Our rules sit in separate plugin steps, so one can be switched off and replaced by the company's own.
- **The board's code:** a company that needs more than configuration copies the board under its own name and merges our board releases from GitHub. The first version has no extension points ([board design](../05-custom-architecture/schedule-board.md#how-companies-change-the-board), D37).

**Our rules for safe updates:**
- **No silent removals:** never delete or rename a released table, column or choice value without a deprecation release first.
- **Booking rules stay in plugins,** so every writer, including a changed board, follows them (D04).
- **Form elements keep their ids.** A company's change to one of our forms is stored against the ids of our tabs, sections and fields, so an element that comes back under another id loses it in the upgrade (found 10 December 2026). `ui/deploy-forms.mjs` keeps every element's id from the form as it is and gives a new element an id made from its name, never a random one; forms are never edited by hand. Before every release, after `pac solution sync`, `node tests/form-ids.mjs <last release>` checks every form against the last release and fails on any changed id.
- **Custom pages carry the controls we built.** A custom page keeps its own copy of a code component from when it was last saved in Power Apps Studio, so a new board version does nothing on the Schedule Board and Crew Planner pages until each is updated in Studio and published (scripts README). 1.0.7.0 shipped the Book dialog fix in Schedule Board 1.0.27 while both pages still ran 1.0.26 (found 12 December 2026). Before every release, after `pac solution sync`, `node tests/page-controls.mjs` fails when a page carries another version of one of our controls than `src/controls` builds.
- **Upgrade test:** before every release, upgrade the test environment over a sample customer solution with:
  - a changed form;
  - an extra column;
  - a changed view;
  - a copied role;
  - a plugin of its own.

  `scripts/tests/customer-solution.mjs` creates this sample, checks it after the upgrade and removes it again (scripts README). The sample changes one form; `tests/form-ids.mjs` covers the others.

## Build order

1. **Setup:**
   - the development environment and the `ofs` publisher;
   - the solution;
   - the GitHub repository with `LICENSE` and `NOTICE`;
   - Git integration and the build pipeline.
2. **Tables**, in dependency order. Before Work Order Type is created, read the real name of Field Service's account-requirement column from a Field Service environment and name ours to match (D22).
   1. configuration;
   2. customers, locations and assets;
   3. work orders and their lines;
   4. resources and scheduling;
   5. work hours;
   6. time entries;
   7. invoices.

   The [table inventory](../02-data-model/table-inventory.md) lists them all.
3. **Plugins**, following the [business logic](../03-business-logic/README.md):
   1. work order intake (BL01);
   2. incidents and templates (BL03);
   3. requirements (BL04);
   4. bookings (BL05);
   5. work order status (BL06);
   6. cancel and close (BL07);
   7. products and services (BL08);
   8. the remaining rules, ending with the invoice basis (BL14).
4. **Forms, views and apps** from the [screen rules](../04-components/screen-rules.md) (D30).
5. **Security and offline:** the security roles and the technician app's offline profile (D26, D29).
6. **Work hours:** the availability code (BL13), then the work hours editor and the resource calendar (D03).
7. **Schedule board** (D37, [BL15](../03-business-logic/bl15-schedule-board.md)).
8. **Package and tests:**
   - the package with its starting data;
   - in the test environment: first install, the upgrade test, and a board performance test. Its target number of resources and bookings is set then, with a real customer's numbers if there is one.
9. **Documentation for administrators:** installing, switching on auditing for the environment, updating, and making changes the safe way.
10. **Agreements** (D41, added 1 December 2026): the agreement tables and columns, the BL16 plugins and Custom APIs, forms, views, roles, the recurrence editor, the clock flow, scenario tests, and the administrator guide's steps for the clock.
11. **Inspections** (D42, added 3 December 2026, before the test environment): the six inspection tables and the task columns, the BL17 plugins, the designer and checklist controls with the PDF, forms, views, charts, roles, the offline profile, scenario tests, and the administrator guide and template format guide.
12. **Barcodes, territories, preferred resources and crews** (D43–D46, documented and built 4 December 2026): the scanner configuration and the Scan product button (BL08.12); the territory tables and columns and the BL18 plugin; the preference table (BL19); the crew membership table, the booking's Crew column, the Book Crew Custom API and the crew planner, the board's code on a page of its own since 8 December 2026 (BL20); the board additions; forms, views, roles, migration notes and scenario tests.
13. **Warehouses** (D50, added 13 December 2026): the Warehouse table, the Warehouse lookups on Bookable Resource and Work Order Product, forms, views, the site map, roles and the offline profile; the BL08.14 plugin (a product line added on a booking gets the booked resource's default warehouse, approved by the project owner) and the warehouse on Work Order Lines' product rows. No inventory.

## Build status, 30 November 2026

Steps 1–9 are built in the development environment, except the GitHub parts of step 1, which wait for the project owner (no commits yet).

- **Setup:** the environment, the `ofs` publisher with option-value prefix 58312 (values from 583120000), and the OpenFieldService solution.
- **Tables, plugins, forms, views and apps, security and offline, work hours and the schedule board:** built and tested in the development environment. The build scripts and their run order are in [scripts/README.md](../../scripts/README.md).
- **Package:** the managed solution was installed in the test environment on 9 December 2026 and upgraded from 1.0.0.0 to 1.0.1.0, with a board performance test. Then it was installed again from Power Apps alone (D48), with the setup flow adding the starting data, and updated from Power Apps to 1.0.3.0, then to 1.0.4.0 over a sample customer solution ([test results](test-results.md)). Still to do: `pac package deploy`, which needs Windows.
- **Upgrade to 1.0.5.0 in the test environment (10 December 2026):** imported in Power Apps over 1.0.4.0 in 7 minutes, and the scenario tests passed, but a sample customer's field was dropped from the Work Order form, because the forms script gave form elements new ids on every run. Fixed in 1.0.6.0 the same day: the script keeps the ids, `tests/form-ids.mjs` checks them before every release, and the upgrade to 1.0.6.0 kept the sample's field ([test results](test-results.md)).
- **Warehouses (step 13, D50, 13 December 2026):** built in the development environment: the Warehouse table, the two lookups, forms, views, Warehouses under Settings › Products, the roles, the technician app's offline profile, the BL08.14 plugin with scenario tests and the warehouse on Work Order Lines' product rows, checked in the technician app in the browser. Not yet in a release or the test environment.
- **Work order lines (D49, 10 December 2026):** the Work Order Lines control on the booking's Tasks, Products and Services tab and the Technician work order form, built and tested in the development environment at phone size and on the office booking form; the Scan product command was removed. Not yet on a real phone or offline.
- **Roles (9 December 2026):** tested in the test environment with a user that had only the Resource role, then only the Dispatcher role. Both worked as intended.
- **Tests in development (7 December 2026):** release build, dependency check, Solution Checker, roles and offline profile against the documents, the automated tests, business flows in the browser and an indicative board performance test. Results, findings and what is left are in [test results](test-results.md).
- **Documentation for administrators:** the [administrator guide](../../docs/administrator-guide.md).
- **Barcodes, territories, preferred resources and crews (step 12, 4 December 2026):** built and tested in the development environment: the four tables and the new columns (also Service Territory on Account), the BL18 plugin and the Book Crew Custom API with scenario tests, forms and the new tabs on the account and territory forms, views, the site map, roles, the Scan product button in the technician app, and the board's territory filter, preferred hearts, crew rows and crew planner, tested in the browser. Not tested yet: the barcode scanner and Scan product on a phone, which need the Power Apps mobile app and a camera.
- **Inspections (step 11, 3 December 2026):** built and tested in the development environment: tables, plugins, the designer and checklist controls (SurveyJS Form Library and pdf-lib, both MIT), forms, views, charts, roles, the offline profile and scenario tests. Tested in the browser at desktop and phone size, online; the native mobile app and offline use are not tested yet.
- **Agreements (step 10, 1 December 2026):** built and tested in the development environment: tables, plugins and Custom APIs, forms, views, roles, the recurrence editor, the Generate Work Order button, the BL16.1 business rule and scenario tests. The clock flow is in the solution; in the test environment the install switched it on and it ran every hour with no setup (administrator guide, section 7).

**Repository layout:**
- `scripts/`: the Web API scripts that build the app in an environment, and the scenario tests.
- `src/plugins`, `src/webresources`, `src/controls`: plugin, form script and PCF control source.
- `src/solution`: the solution, unpacked (`OpenFieldService.cdsproj`). Until Git integration is connected, `pac solution sync` brings changes from the development environment. Its build compiles the PCF controls from `src/controls` in production mode. It takes the plugin package as uploaded to the development environment, because a solution project can't build a plugin package itself.
- `src/package`: the Package Deployer project. `dotnet publish -c Release` builds the package with the managed solution and the starting data (`StartingData`, generated from `scripts/data/starting-data.mjs`). The package imports the starting data only when the solution isn't installed yet.

## Open questions

None. **Closed 28 November 2026:** companies change the board through configuration and their own plugins, or copy it under their own name. There are no extension points in the first version ([board design](../05-custom-architecture/schedule-board.md#how-companies-change-the-board)).
