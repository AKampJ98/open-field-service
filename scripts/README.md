# Build scripts

Scripts that build Open Field Service in a Dataverse development environment from the
definitions in this repository, following the [build plan](../architecture/08-build-plan/README.md).
They run on Windows, macOS and Linux with Node.js 20 or later, and need no Windows-only tools.

## Setup

1. Sign in with the Azure CLI: `az login`. The scripts use its token for the Dataverse Web API.
2. Tell the scripts which environment to use, in `scripts/env.local.json` (ignored by Git):
   ```json
   { "url": "https://<your-org>.crm4.dynamics.com" }
   ```
   or set the `OFS_ENV_URL` environment variable.

## Order

Every script can be run again: it compares what exists with the definitions and changes only what differs.

| Step | Command | What it does |
| --- | --- | --- |
| 1 | `node setup/01-publisher-solution.mjs` | The `ofs` publisher (option values from 58312) and the OpenFieldService solution (D38, D40). |
| 2 | `node schema/check-specs.mjs` | Checks the schema definitions against the table specifications. |
| 3 | `node schema/apply.mjs` | Creates or updates global choices, tables, columns, lookups and status reasons, the Service Territory lookup on the standard Account table (`EXTENSIONS` in `tables.mjs`, D44), and Dataverse search for Customer Asset and Product, so the technician app's search finds them by scanning (D43). |
| 4 | `node schema/formulas.mjs` | The formula columns for line totals (Total Amount, Extended Amount). |
| 5 | `node schema/mappings.mjs` | Column mappings from a booking to a new time entry (BL10.3). |
| 6 | `node schema/offline.mjs` | Switches on offline and change tracking for the technician app's tables. |
| 7 | `node schema/verify.mjs` | Verifies every table and column property in Dataverse against the definitions. |
| 8 | `node data/seed.mjs` | The minimum starting data (booking and requirement statuses, Booking Setup Metadata, Standard week). |
| 9 | `node data/demo.mjs` | Demo data for trying the apps: customers, assets, products, incident types, resources and work orders, two territories with postal codes, a crew (Install team 1) and a preferred technician. Then `node data/demo-planning.mjs` for flexible planning (D52): two depots, more customers, and visits, assigned jobs, jobs open for pickup and jobs to plan, from the day it runs and following each resource's work hours, with a share for *Me (demo technician)*; it switches on Calculate Travel and Assigned Jobs and Pickup. Both can be run again: they add only what is missing. Development only. |
| 10 | `dotnet build -c Release` in `src/plugins/OpenFieldService.Plugins` | Builds the plugin package. Needs the .NET 10 SDK (pinned in `global.json`). Raise `FileVersion` in the `.csproj` first when the code changed: at an unchanged version the build doesn't repack the `.nupkg`, and step 11 would upload the old assembly. |
| 11 | `node plugins/deploy-package.mjs` | Uploads the plugin package. |
| 12 | `node plugins/register-steps.mjs` | Registers the plugin steps and the Custom APIs (Process Agreements, Generate Agreement Work Order, Set Up Open Field Service, Book Crew, Geocode Missing) in `plugins/steps.mjs`. |
| 13 | `node tests/scenarios.mjs` | Scenario tests of the server-side logic, using the logic specifications' examples. |
| 14 | `node webresources/deploy.mjs --publish` | Uploads and publishes the form scripts in `src/webresources`. |
| 15 | `pac pcf push --publisher-prefix ofs` in each folder of `src/controls` | Builds the PCF controls (production builds, set in each `.pcfproj`) and uploads them. Run `npm install` in the folder first. Raise the version in `ControlManifest.Input.xml` first, so forms and the custom pages pick up the new build. The two inspection controls copy SurveyJS's stylesheet from `node_modules` when they build (`prebuild` in their `package.json`). |
| 16 | `node ui/add-controls.mjs` | Adds the uploaded PCF controls to the solution. Then `node ui/deploy-table-controls.mjs`, which makes My work (D52) the booking list's control on phones and tablets; the web keeps the standard grid. |
| 17 | `node ui/deploy-views.mjs` | System views (SR06), including the export and board views. |
| 18 | `node ui/deploy-charts.mjs` | The inspection charts (BL17.10): answers by response, by question and response, the average number value by question, and inspection results. They show beside the lists, and an administrator can put them on a dashboard of their own. |
| 19 | `node ui/deploy-forms.mjs` | Main and quick create forms (SR01–SR05), with the PCF controls placed. Each table's forms get a form order from their order in `ui/forms.mjs` (the first is the main form). It also puts a Field Service tab (Service Territory, Preferred Resources) on the standard Account form and a Resources and Postal Codes tab on the Territory form, leaving the rest of those forms as they are (`STANDARD_FORM_TABS`). Every tab, section, field, script library and handler keeps the id it has on the form already, and a new one gets an id made from its name (`lib/form-ids.mjs`), so a company's changes to our forms survive updates. |
| 20 | `node security/deploy-roles.mjs` | The four security roles (D27–D29, and Customer Service for cases, D53), and the *Open Field Service - Maps Key* column security profile for the Azure Maps key (D52). |
| 21 | `node ui/deploy-apps.mjs` | The back-office and technician apps (SR07), with the Schedule Board and Crew Planner custom pages in the back-office site map and added to the app. Stops if a custom page doesn't exist yet (see below). |
| 22 | `node ui/deploy-offline-profile.mjs` | The technician app's offline profile (D26): tables, filters and relationships, published and linked to the technician app. |
| 23 | `node ui/deploy-commands.mjs` | Modern commands: the Generate Work Order button on the agreement booking date form in the back-office app (BL16.11) Crew planner on the back-office resources lists (BL20.8), and Geocode Missing on the Field Service Settings form (BL21.10), and Convert to Work Order, Resolve Case and Cancel Case on the case form (BL22.3, BL22.4). It also removes commands no longer used, such as the Scan product command, which moved into the Work Order Lines control (D49). |
| 24 | `node ui/deploy-clock.mjs` | The agreements clock (BL16.7): the cloud flow *Open Field Service - Process agreements* and its Dataverse connection reference, *Open Field Service - Dataverse*, created off. Someone with access sets a connection on the connection reference and turns the flow on; the solution keeps that state, so the import switches the clock on at a company (administrator guide, section 7). |
| 25 | `node ui/deploy-setup-flow.mjs` | The setup flow (D48): the cloud flow *Open Field Service - Add starting data after install*, with a fixed id, sharing the clock's connection reference. It calls Set Up Open Field Service (`ofs_SetUp`), which adds the starting data unless Booking Setup Metadata exists, and switches itself off where the solution is managed. The script leaves it on: in this environment the solution is unmanaged, so the flow never switches itself off, and the solution is exported with it on. |
| 26 | `node ui/deploy-case-email-flow.mjs` | Email to cases (D53, BL22.10–BL22.11): the cloud flow *Open Field Service - Create cases from email*, sharing the clock's connection reference. It runs for every received email, calls Process Case Email (`ofs_ProcessCaseEmail`) and sends the automatic reply the API wrote (BL22.11, BL22.15). Created off, and left off before exporting: a company that uses email to cases turns it on (administrator guide, Cases). It never changes the flow while it is on. |

## Made in Power Apps

A few components can't be created through the Web API, so they were made once in Power Apps in the development environment. They are part of the solution and its source in `src/solution`, so an import brings them along:

- **The Schedule Board custom page** (`ofs_scheduleboard_c9d37`, D37): a custom page with one screen, *Schedule Board Screen* (a descriptive name, read out by screen readers), and the ScheduleBoard code component on it at X 0, Y 0, Width `Parent.Width`, Height `Parent.Height`. It needs the environment setting *Allow publishing of canvas apps with code components* (Power Platform admin center › Features). After pushing a new board version, open the page in Power Apps Studio, accept the code component update, then save and publish it. Studio doesn't count the update as a change, so Save stays greyed out: change any property and change it back (for example the screen's Fill), then save and publish. Leave Studio with **Back**; otherwise the next session opens read-only until you choose **Override**.
- **The Crew Planner custom page** (`ofs_crewplanner_e1bf9`, BL20.8): the same ScheduleBoard code component on its own page, with one screen, *Crew Planner Screen*, the component at X 0, Y 0, Width `Parent.Width`, Height `Parent.Height`, and its View property set to `"crews"`, so it shows only the crew planner. After pushing a new board version, update this page in Studio the same way as the Schedule Board page.
- **The business rule End after Start (BL05.1)** on Bookable Resource Booking: *End Time is less than or equal to Start Time AND Start Time contains data AND End Time contains data* shows "End Time must be after Start Time." on End Time. Without the two "contains data" conditions, the rule fires on empty times.
- **The business rule End Date on or after Start Date (BL16.1)** on Agreement: the BL05.1 rule's definition with Agreement's Start Date and End Date and "less than", created through the Web API because the rule designer opens in a popup. It ships in the solution like BL05.1.
- **The business rule Case only when set (BL22.7)** on Work Order: *Case does not contain data* hides Case on all forms; a form opened with a case shows it. Created through the Web API with the BL05.1 rule's definition as its starting point, and activated, which writes its form script. It ships in the solution like BL05.1.
- **Quick Find columns** (SR06), set in the view designer because the Web API rejects any change to a Quick Find view: Work Order and Functional Location also search City, Customer Asset searches Asset Tag, Product searches Product Number, Invoice searches Invoice Number, and Time Entry searches Description.

## Solution source and package

- **Solution source:** `src/solution` holds the OpenFieldService solution, unpacked (`OpenFieldService.cdsproj`). After changing anything in the development environment, update it with `pac solution sync --packagetype Both` in `src/solution`. `dotnet build -c Release` there builds both zips; it builds the PCF controls from `src/controls` itself (run `npm install` in each control's folder first). The plugin package is taken from the solution as uploaded by steps 10–12, so build and upload the plugins before syncing.
- **A new version:** raise the solution's version in the development environment with `pac solution online-version --solution-name OpenFieldService --solution-version 1.0.1.0` (the next number), sync as above, and set the same version, in three parts, as `<Version>` in `src/package/OpenFieldService.Package.csproj`. An environment upgrades only to a higher version than it has.
- **Starting data:** `node package/starting-data.mjs` writes the starting data from `data/starting-data.mjs` to `src/package/StartingData` in Configuration Migration format, and the same records to `src/plugins/OpenFieldService.Plugins/Logic/StartingData.cs` for the Set up action (D48). Run it after changing the starting data, then build and upload the plugins.
- **Package:** `dotnet publish -c Release` in `src/package` builds `bin/Release/OpenFieldService.Package.<version>.pdpkg.zip`: the managed solution plus the starting data, which the package imports on first install only. Building works on macOS. Deploying a package (`pac package deploy` or Package Deployer) runs on Windows.

The browser code shared by the PCF controls has its own tests, which need no environment. Run them from the repository root:

```
node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
```

## Layout

- `lib/` — the shared Web API helper (sign-in, retries, metadata lookups).
- `schema/` — choices, tables and columns as data (`choices.mjs`, `tables.mjs`), and the scripts that apply and verify them.
- `data/` — starting data.
- `plugins/` — plugin package upload and step registration.
- `ui/` — views, forms and apps.
- `security/` — security roles.
- `tests/` — scenario tests, and four scripts outside the run order: `form-ids.mjs`, run before every release after `pac solution sync` (`node tests/form-ids.mjs <git ref of the last release>`), which fails when an element of a form has another id than in that release, since an upgrade would drop a company's change to it; `page-controls.mjs`, run at the same point (`node tests/page-controls.mjs`), which fails when a custom page carries another version of one of our code components than `src/controls` builds, since the page runs its own copy until it is updated in Studio (see the custom pages below); `perf-data.mjs`, which creates and removes a tagged volume of resources, work orders and bookings for the board performance test, and `customer-solution.mjs`, the sample customer solution for the upgrade test before every release (build plan). In the test environment: build `tests/sample-customer/SampleCustomer.Plugins` (`dotnet build -c Release`), run `node tests/customer-solution.mjs create`, upgrade Open Field Service, then run `check` and `remove`. It adds an extra column, changes the Work Order form and the Active Work Orders view, copies the Dispatcher role and registers a plugin of its own, all in an unmanaged solution, *Sample Customer*, with its own publisher (prefix `smc`).
- `package/` — the package's starting data files.
- `tools/` — one-off generators, such as the time zone table for the availability code.
