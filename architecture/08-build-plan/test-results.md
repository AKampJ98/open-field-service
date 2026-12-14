# Test results

What has been tested, how, and what is left. Each run is one section, newest first. The test plan's remaining steps need the test environment, test users, a phone and Windows or a pipeline, which the project owner sets up (build plan step 8).

## Test environment: upgrade to 1.0.8.0, Book dialog fix on the board pages, 12 December 2026

The Book dialog still spilled over in test after 1.0.7.0. Reproduced with the reported case (Mads Kjær, WO-004825, 16/12/2026 07.00–08.45): the work order number broke over two lines, and the End field and the note reached past the dialog's edge. Measured: 31 px past the dialog's padding at every window width from 420 to 1920 px. Cause: the date and time inputs have a built-in minimum width (about 155 px), so four columns needed 650 px in a 620 px dialog body, and the body and everything in it grew with them. The fix in Schedule Board 1.0.27 never reached users: the Schedule Board and Crew Planner custom pages run their own copy of the board, and both still held 1.0.26. My check of 1.0.7.0 passed only because the browser was narrow, where the old layout also fits.

1.0.8.0: Schedule Board 1.0.28 also lets a field's content shrink, so a long requirement row no longer widens the dialog. Both pages updated in Power Apps Studio and published in dev. A new release check, `tests/page-controls.mjs`, fails when a page carries another version of one of our controls than `src/controls` builds; before the update it failed on both pages, after it both passed. `tests/form-ids.mjs` against 1.0.7.0 passed for all 205 forms.

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks on 1.0.7.0, before the upgrade | 10 of 10 passed |
| 2 | Upgrade in Power Apps, 1.0.7.0 to 1.0.8.0 | Passed: 7 minutes (import job 19:03:58 to 19:10:58 UTC), no warnings, the same screens as before. Both pages republished by the import (19:04 UTC) and served Schedule Board 1.0.28 |
| 3 | The sample's checks after the upgrade | 10 of 10 passed |
| 4 | The reported case on the Schedule Board page | At window widths 1920, 1280, 1024 and 768 (four columns), 600 (three) and 420 (two): nothing past the dialog's padding, the work order number on one line |
| 5 | The Crew Planner page | Runs Schedule Board 1.0.28 |
| 6 | Scenario tests, with the sample still installed | 182 of 182 passed (19:11 to 19:18 UTC) |
| 7 | Removing the sample | Done |

## Test environment: upgrade to 1.0.7.0, 12 December 2026

Version 1.0.7.0 brings the service duration in the Work Order Lines list (Work Order Lines 1.0.5, D49) and keeps the schedule board's Book dialog inside its frame in a narrow window (Schedule Board 1.0.27). Before the release: `tests/form-ids.mjs` against 1.0.6.0 passed for all 205 forms, the zip's own version matched the solution's, and dev and test were on the same platform version (9.2.26112).

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks on 1.0.6.0, before the upgrade | 10 of 10 passed |
| 2 | Upgrade in Power Apps, 1.0.6.0 to 1.0.7.0 | Passed: 5 minutes (import job 11:13:25 to 11:18:17 UTC), no warnings, the same screens as before. Work Order Lines 1.0.5 and Schedule Board 1.0.27 installed. The setup flow stayed off and the clock stayed on |
| 3 | The sample's checks after the upgrade | 10 of 10 passed, the customer's column still on the Work Order form |
| 4 | The Book dialog | Opened on the board in a narrow window, with the requirement list and the fields: nothing past the dialog's edge (measured in the page) |
| 5 | A service's duration | On a booking of the test data: "Used · est. 1 h", with the actual 1 h in the stepper |
| 6 | Scenario tests, with the sample still installed | 182 of 182 passed (11:18 to 11:22 UTC) |
| 7 | Removing the sample | Done |

## Test environment: upgrade to 1.0.6.0, form ids kept, 10 December 2026

Version 1.0.6.0 fixes what the 1.0.5.0 test found: `ui/deploy-forms.mjs` now keeps every form element's id (`scripts/lib/form-ids.mjs`). It reads the form as it is in the environment and reuses the ids of its tabs, sections, cells, controls, header, script libraries and handlers, found by keys that don't depend on the ids (a tab's or section's name, a control's id, a library's name, a handler's event and function). A new element gets an id made from its form and key, so it is the same however often the script runs. The release also brings one form change left over from 1.0.5.0: the incident type service task's quick create form runs its main form's script, as the other quick create forms do since that release.

| # | Test | Result |
| --- | --- | --- |
| 1 | `tests/form-ids.mjs` against 1.0.4.0 | Fails, as it should: 22 of 205 forms changed ids in 1.0.5.0, the Work Order form among them |
| 2 | Every form rebuilt in dev with the fixed script (60 tables), then `pac solution sync` | No form file changed, apart from the quick create form above, whose two new elements got ids made from their keys. `tests/form-ids.mjs` against 1.0.5.0: 205 forms keep their ids |
| 3 | The sample's checks on 1.0.5.0, before the upgrade | 10 of 10 passed |
| 4 | Upgrade in Power Apps, 1.0.5.0 to 1.0.6.0 | Passed: 5 minutes (import job 12:01:24 to 12:06:45 UTC), no warnings, the same screens as before. The setup flow stayed off and the clock stayed on |
| 5 | **The sample's checks after the upgrade** | **10 of 10 passed:** the customer's column is still on the Work Order form, in the same section (*Work Order Details*), with the customer's layer on top of ours |
| 6 | The quick create change | Arrived: the incident type service task's quick create form runs the task type script |
| 7 | Scenario tests, with the sample still installed | 182 of 182 passed (12:07 to 12:11 UTC) |
| 8 | Removing the sample | Done |

To stop it coming back: forms are only built by `ui/deploy-forms.mjs`, and before every release `tests/form-ids.mjs` compares every form with the last release and fails on a changed id ([build plan](README.md), rules for safe updates). The sample customer's form test stays as well, for the merge itself.

## Test environment: upgrade to 1.0.5.0, 10 December 2026

Version 1.0.5.0 brings the Work Order Lines component (D49), the booking's tab order, quick create forms that run their scripts, and the Scan product command's removal. It was imported in Power Apps over 1.0.4.0, as a company takes an update (administrator guide, section 10), with the sample customer solution on top (`scripts/tests/customer-solution.mjs`, as on 9 December).

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks before the upgrade | 10 of 10 passed |
| 2 | Upgrade in Power Apps, 1.0.4.0 to 1.0.5.0 | Passed: 7 minutes (import job 08:32:27 to 08:39:42 UTC), no warnings. Power Apps showed the two versions, **Upgrade** and *Enable Plugin steps and flows* by default, and *0 updates needed* under Connections. No upgrade holding solution was left |
| 3 | What the release adds and removes | Work Order Lines 1.0.3 is installed; the Scan product command is gone |
| 4 | The flows | The setup flow stayed off and the clock stayed on, watched every 15 seconds through the upgrade |
| 5 | **The sample's checks after the upgrade** | **9 of 10. Failed: the customer's column was gone from the Work Order form,** and from the form's customer layer too, so the company would have to add it again. The column itself, the view change, the copied role (279 of 279 privileges) and the customer's plugin were kept |
| 6 | Work Order Lines in the browser | At phone size in the technician app, on a booking of the test data: the tasks and products panels, the checklist icon and dashed tick on an inspection task, the descriptions and the prices in euros |
| 7 | Scenario tests, with the sample still installed | 182 of 182 passed (08:41 to 08:46 UTC) |
| 8 | Removing the sample | Done |

**Why the form lost the customer's change.** `scripts/ui/deploy-forms.mjs` gives every tab, section, cell and control on a form a new random id each time it runs, and it ran for 1.0.5.0. The Work Order form's content is the same as in 1.0.4.0: only the ids changed. Dataverse keeps a company's change to a managed form as changes to our elements by id, such as "a row added to section X". When the update brings section X back under another id, the change has nothing to attach to and is dropped. Views, apps and the site map don't have this, as their scripts make no random ids, and 1.0.4.0 didn't run the forms script, so the 9 December test didn't show it. Fixed the same day in 1.0.6.0 (next section).

## Test environment: upgrade over a sample customer solution, 9 December 2026

Version 1.0.4.0 renames the setup flow to *Open Field Service - Add starting data after install*, which the project owner asked for; nothing else changed. It was imported in Power Apps over 1.0.3.0 with a sample customer solution on top, as the [build plan](README.md) asks before every release. `scripts/tests/customer-solution.mjs` creates the sample, checks it and removes it again, so the test can be repeated.

The sample, *Sample Customer*, is an unmanaged solution with its own publisher (prefix `smc`):
- **an extra column:** *Customer Reference* on the work order;
- **a changed form:** the column at the top of *Work Order Details* on the Work Order form;
- **a changed view:** the column in *Active Work Orders*;
- **a copied role:** *Sample Customer - Dispatcher*, with all 274 privileges of *Open Field Service - Dispatcher*, plus 5 read privileges that Dataverse gives every new role;
- **a plugin of its own,** in a plugin package: it fills *Customer Reference* on a new work order, before the save.

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks before the upgrade | 10 of 10 passed, once the script counted the copied role's own privileges (279) instead of the original's (274) |
| 2 | Upgrade in Power Apps, 1.0.3.0 to 1.0.4.0 | Passed: 6 minutes (14:58 to 15:03 UTC), no warnings. The screens were as for 1.0.3.0: the two versions, **Upgrade** by default, and *0 updates needed* under Connections |
| 3 | The sample's checks after the upgrade | 10 of 10 passed: the column, the form and the view kept the customer's changes, with the customer's layer on top of Open Field Service's; the copied role kept its 279 privileges; on a new work order the customer's plugin filled its column and Open Field Service's plugins made the requirement |
| 4 | The renamed flow and the clock | The setup flow arrived with its new name and stayed off, with no new run. The clock stayed on and ran on the hour (15:05 UTC). The starting data wasn't touched |
| 5 | The form in the browser | A new work order shows *Customer Reference* at the top of *Work Order Details*, with Open Field Service's fields below it |
| 6 | Scenario tests, with the sample still installed | 181 of 182 passed. The failure was a collision with the real clock: its hourly run at 15:05:46 UTC handed over the test agreement's due date just before the test's own call. Run again away from the hour, the agreements scenario passed 27 of 27. The check now counts dates the clock hands over first |
| 7 | Removing the sample | Done: the form and the view have Open Field Service's layer only, and the column, role, plugin, solution and publisher are gone |

What it doesn't show yet: 1.0.4.0 didn't change the form, the view or the Dispatcher role, so this proves the customer's changes survive an upgrade that imports every component again, but not a merge where both sides changed the same form. The first release that changes a form or a role will show that, since the script runs before every release.

## Test environment: install from Power Apps, 9 December 2026

Version 1.0.2.0 (plugins 1.0.14, package 1.0.2) adds the setup flow and the Set Up Open Field Service action (D48), so the solution can be installed in Power Apps without the package. Tested in dev first, then with a clean first install in the test environment. Every record the tests made was removed afterwards.

### Summary

| # | Test | Result |
| --- | --- | --- |
| 1 | The action in dev | Passed: where the starting data exists it adds nothing and reports it; dev's solution is unmanaged, so it reports *Managed: no* |
| 2 | A flow switching itself off | Passed: a throwaway flow outside the solution ran when switched on and switched itself off through its own Dataverse record, then was deleted |
| 3 | The setup flow in dev | Passed: it ran straight after being switched on, added nothing and stayed on, so the solution is exported with it on |
| 4 | Removing Open Field Service from test | Done with `pac solution delete`, to start clean. It took about 30 minutes; `pac` stopped waiting after 20 and its retry was refused while the first removal was still running, which then finished |
| 5 | Import in Power Apps | Passed: see below. 15 minutes, no warnings |
| 6 | The setup flow at the first install | Passed: the starting data was added in the same second the import finished, and the flow was off 3 seconds later, with one successful run |
| 7 | Scenario tests | All 182 passed, including two new ones: the action adds nothing where Booking Setup Metadata exists, and the environment's starting data matches `data/starting-data.mjs` |
| 8 | Schedule board | Opens |
| 9 | An update in Power Apps, 1.0.2.0 to 1.0.3.0 | Passed: see below. 7 minutes, no warnings; nothing changed but the version |

### The import in Power Apps

As the [administrator guide](../../docs/administrator-guide.md) now describes it (section 2):
1. **Solutions › Import solution**, **Browse** and the managed zip. The project owner chose the file, because the browser pane can't be given a file from outside, and Power Apps' content security policy blocks fetching one from this computer.
2. Power Apps showed *OpenFieldService*, *Managed*, *1.0.2.0*. Under **Advanced settings**, *Enable Plugin steps and flows included in the solution* was ticked by default.
3. **Connections** listed one connection reference, *Open Field Service - Dataverse*. It got a green check by itself: Power Apps made a Dataverse connection with the installer's sign-in, and set it on the connection reference.
4. **Import**. The import ran from 14:40 to 14:55.

After the import, both flows were on as the solution stores them. The setup flow then switched itself off, and the clock stayed on. The starting data belongs to the installer, as with the package, because the action creates it as the person the flow runs as.

### An update in Power Apps

Version 1.0.3.0 is 1.0.2.0 with a new version number, built to test how a company takes an update. Before the update, one booking status was renamed (*Follow-up required* to *Follow-up needed (own name)*) and *Generate booking dates months in advance* was changed from 12 to 6, as a company might. A script recorded the solution, the flows, the setup flow's runs, the connection and all 12 starting-data records every 10 seconds, from the import until 6 minutes after it.

1. **Solutions › Import solution**, and the project owner chose the file. Power Apps showed *Current version installed 1.0.2.0* and *Version contained in the update 1.0.3.0*. Under **Advanced settings**, **Upgrade** was chosen and *Enable Plugin steps and flows* was ticked, by default.
2. **Connections** said *0 updates needed. 1 updates optional*, with *Review and adjust all connections* off. Nothing was changed there.
3. **Import**. The upgrade ran from 14:17 to 14:23 UTC (15:17 to 15:23 in Denmark).

Afterwards:
- The renamed status and the changed setting were kept.
- None of the 12 starting-data records was changed: the same records, with the same *Modified On*, and no new ones.
- The setup flow stayed off with no new run, and the clock stayed on. Neither flow's record was changed by the update. This matches Microsoft's documentation, which says an update keeps a flow's on or off state.
- The connection reference kept its connection.
- All 182 scenario tests passed, once the two edits were undone. A run before that failed 5 checks, all because of the edits: the starting-data check found the renamed status, and 4 agreement checks expect 12 months of dates, not 6.

### Still to test

- **`pac package deploy` on Windows**, as listed below.

## Test environment, 9 December 2026

Run in the test environment, *Open Field Service Test*, as System Administrator, on build/dev-environment at 79ede82: solution 1.0.0.0 with plugins 1.0.10 and schedule board 1.0.26, then upgraded to solution 1.0.1.0 with plugins 1.0.11 (the T1 fix). The environment is new, in Europe, English (United States), with euro as its currency and no Dynamics 365 apps, and *Allow publishing of canvas apps with code components* was switched on before the install. Every record the tests made was removed afterwards.

`pac package deploy` needs Windows, so the install was done from macOS in the package's two steps: the managed solution with `pac solution import --activate-plugins` (the package also switches on plugin steps and workflows), then the starting data with `node data/seed.mjs`, which adds the same records with the same ids.

### Summary

| # | Test | Result |
| --- | --- | --- |
| 1 | Install the managed solution | Passed: 710 components imported, none with a warning, in 18 minutes |
| 2 | Solution dependencies (D01) | Passed: the five platform solutions it needs were already in the new environment, and no Field Service or Universal Resource Scheduling solution is there |
| 3 | Starting data | Passed: five booking statuses, three requirement statuses, Booking Setup Metadata, the *Standard week* template and Field Service Settings |
| 4 | State after the install | Passed: all 50 plugin steps and both business rules on; both apps, both custom pages with their app elements and the three commands in place; the same as dev |
| 5 | Administrator guide, sections 1–3 | Passed: the guide's checks hold, and with auditing switched on (section 3), a corrected time entry shows its old and new duration in the audit history |
| 6 | Pages and controls in the browser | Passed: schedule board, crew planner, work hours editor (*Standard week* shows Monday to Friday, 08:00–16:00), inspection designer, and the technician app at phone size |
| 7 | Scenario tests | 178 of 179 passed on 1.0.0.0; the one failure is finding T1. After the upgrade, all 180 passed, including a new one for T1 |
| 8 | Board performance | Faster than dev: see below |
| 9 | Agreements clock | The flow was on straight after the install and ran every hour: finding T2 |
| 10 | Upgrade to 1.0.1.0 (D40) | Passed: see below |

### Board performance

The same volume as the dev run, made with [perf-data.mjs](../../scripts/tests/perf-data.mjs) and removed afterwards: 50 resources, 1,800 work orders, 1,500 bookings (three a day per resource on the ten weekdays 9–22 December) and 300 requirements to schedule, the work orders in the board's *To schedule* list. A clean install has no customer or work order type, so the script now makes a tagged one of each when there is none, and removes them with the rest. Measured as in dev, in a desktop Chromium browser at 1600 × 1000, from the click until the board's last request has answered.

| Action | Dev, 7 December (board 1.0.24) | Test (board 1.0.26) |
| --- | --- | --- |
| Open the board | Data shown in 3.8–4.1 s | Data shown in 2.3–4.0 s; the 4.0 s was the first opening on fresh data |
| Refresh, Hours | 3.6 s, 24 requests | 1.5–2.2 s, 21 requests |
| Refresh, Days (2 weeks) | 6.8 s, 24 requests | 1.5–2.4 s, 21 requests |
| Switch between Hours and Days | 0.5 s | 0.4 s to Days, 1.2 s back to Hours |
| Find availability for one work order, over all resources and two weeks | 2.7 s, 19 requests (60 resources) | 1.2 s, 12 requests (50 resources) |

The refreshes gain most from the F5 fix (booked time read four requests at a time). Dev's 34.9 s first opening after the bulk insert did not happen here. No target numbers are set yet: they come with a real customer's numbers (build plan step 8).

### Findings

| # | Finding | Fix |
| --- | --- | --- |
| T1 | **Inspection answers written twice (BL17.10).** A response's analysis rows are written by a background job after the response is created and again after it is submitted. In test the first job waited 17 seconds in the queue, so it ran after the submission too; when the two jobs run at the same time, each deletes the old rows and both write new ones, so every answer appears twice (22 rows instead of 11). Dev's queue is quick enough to hide it. It can also happen to a technician whose app syncs the creation and the submission close together, and charts would then count answers twice. | Give each analysis row a fixed id made from the response, the question and the table row, so two jobs write the same rows. **Fixed** in plugins 1.0.11 the same day: each row has a fixed id, a rewrite updates rows in place and deletes only those whose answer is gone, and a job that finishes after a newer save writes again from the latest answers. A new scenario saves a response twice in quick succession and checks for one row per answer, with the latest answer. |
| T2 | **The agreements clock is on straight after the install.** The guide (section 7) says the flow stays off until someone connects its connection reference. In test, the import (with workflows switched on, as the package does) turned the flow on, owned by the installer, and it ran at once and succeeded, although the connection reference has no connection and the environment has no connections at all. | Kept on by default (project owner, 9 December 2026). It ran again every hour, also after the upgrade. The [administrator guide](../../docs/administrator-guide.md) (section 7) now says so: after the install, associate the flow with the app, and set a service account's connection on the connection reference if the installer's account may be removed. |

### Upgrade to 1.0.1.0

Version 1.0.1.0 is the first version with the T1 fix: plugins 1.0.11 and the package at 1.0.1, built as in the [scripts guide](../../scripts/README.md). Its managed solution, taken from the package, was imported over 1.0.0.0, with no changes of a company's own on top, with `pac solution import --stage-and-upgrade --activate-plugins`, which is how Package Deployer upgrades a solution that is already installed.

- **The import** took 8 minutes, with no warnings, and left no holding solution behind.
- **State:** the same as before the upgrade. All 50 plugin steps, both business rules, the agreements clock, both apps, both pages with their app elements and the three commands are unchanged. The plugin package has the new build. The only difference is bookkeeping: the plugin assembly is no longer listed as a component of its own, only through the plugin package, which is how Dataverse imports a package.
- **Data made before the upgrade:** a customer, a work order and a submitted inspection response, whose three analysis rows the old plugins wrote, were all still there. A correction made after the upgrade replaced the three rows with two rows, the answers as corrected.
- **Scenario tests:** all 180 passed.

### Still to test

- **The upgrade over a sample customer solution:** a changed form, an extra column, a changed view, a copied role and a plugin of its own, as the [build plan](README.md) asks before every release. Today's upgrade had only data on top of the solution.
- **Windows or a pipeline:** `pac package deploy`, including its first-install check that adds the starting data only once.
- **Test users, a phone, other browsers and a tablet, and a pilot,** as listed under the dev run below.

### Good to know

The new environment shows Microsoft's *Fill forms faster with AI* toolbar on forms. It comes with the environment, not with Open Field Service.

## Development environment, 7 December 2026

Run in the development environment as the administrator, on build/dev-environment at a6fe492 (plugins 1.0.10, schedule board 1.0.24). Every record the tests made was tagged and deleted afterwards; the demo data and WO-001122 were not changed.

### Summary

| # | Test | Result |
| --- | --- | --- |
| 1 | Release build from source | Passed |
| 2 | Solution dependencies (D01) | Passed: only platform solutions present in every Dataverse environment |
| 3 | Microsoft Solution Checker | 0 critical, 0 high, 1 medium, 0 low; nothing after the fix on 8 December (F4) |
| 4 | Security roles and offline profile against the documents | Passed |
| 5 | Automated tests | Passed: 63 control tests, spec check, 179 of 179 scenario checks |
| 6 | Business flows in the browser | Passed, with three small findings (F1–F3) |
| 7 | Board performance, indicative | Opens in about 4 s and refreshes in 3.6–6.8 s with 1,500 bookings and 304 requirements to schedule (finding F5) |

### 1. Release build

- Plugins (`dotnet build -c Release`): 0 warnings.
- Solution, managed and unmanaged (`dotnet build -c Release` in src/solution): built; one known SDK version warning.
- Package (`dotnet publish -c Release` in src/package): OpenFieldService.Package.1.0.0.pdpkg.zip built.

### 2. Solution dependencies (D01)

The managed solution needs only these solutions besides itself:

- **AppModuleWebResources:** the app icon.
- **BaseCustomControlsCore:** the card list, barcode scanner and form controls.
- **msdyn_AppFrameworkInfraExtensions:** the app channel.
- **msdynce_AppCommon and msdynce_AppCommonPatch201904:** the standard Territory table and its form fields (D44).

They are platform solutions: dev had them from the day it was created, with no Dynamics 365 app installed. The first install in the clean test environment confirms it.

### 3. Solution Checker

`pac solution check` on the managed solution: one medium finding, *app-include-readable-screen-name* on the schedule board's custom page: its screen should have a descriptive name. It changes nothing for users; it is fixed in Power Apps Studio (finding F4).

### 4. Security roles and offline profile

- **Roles:** the privileges deployed for Administrator, Dispatcher and Resource are exactly those [roles.mjs](../../scripts/security/roles.mjs) defines (490, 274 and 134). The only extras are four SharePoint privileges Dataverse adds to every role. roles.mjs matches the matrix in [security and access](../07-technical-and-licensing/security-and-access.md) row by row; four rows are in a different order.
- **Offline profile:** the deployed profile has the 32 tables and 17 relationships of [deploy-offline-profile.mjs](../../scripts/ui/deploy-offline-profile.mjs), with nothing missing or extra, all published, and the same in the solution's source. It matches the [offline profile document](../04-components/mobile-offline-profile.md).

### 5. Automated tests

- Shared control tests: 63 passed.
- Spec check: the definitions match the specifications.
- Scenario tests against dev: 179 passed, 0 failed, in 5½ minutes, test records removed.

### 6. Business flows in the browser

**Repair job, from intake to invoice:**

1. **Intake:** a new work order on the form for Nordic Pumps A/S, type Repair, incident Pump leaking.
   - The address and postal code 8000 came from the account, and Service Territory became Aarhus (BL18.2).
   - The incident's description and duration were copied. Its product, service and two service tasks were added (BL03.5).
   - The requirement got 150 minutes and territory Aarhus (BL04, BL18.3).
2. **Booking, keyboard only:** on the board, search, Tab to the requirement, Space, Book, then the booking form filled with Tab and typing (finding F1).
   - Booking Status left empty was set to Scheduled (BL05.1), and the work order became Scheduled.
3. **Technician app at phone size** (375 × 812, the signed-in user's own resource):
   - My Bookings listed the job.
   - Setting In Progress made the work order In Progress, with no times stamped (BL05.8).
   - A task was set to 100 % (finding F2).
   - A time entry was added from the menu: the resource was filled in, and End was worked out from Start and Duration.
   - Completed made the work order Completed (D34).
4. **Invoice:** the service line set to Used, then the work order Posted.
   - Invoice INV-001013 was created for the service account, dated the completion day.
   - Its one line is the used service: 1.5 h × €795 = €1,192.50. The estimated product was left out (BL14).

**Agreement:** a test agreement with a weekly booking setup was activated, and **Generate Work Order** was clicked on a booking date's form.

- The new work order opened at once, with the setup's type, summary and incident, the agreement, and territory Aarhus.
- It was booked to the preferred resource at 09:00 for 60 minutes, and the booking date became Processed with the work order and resource (BL16.9–BL16.11).

**Crews:** booking a crew, moving and resizing the crew bar, Delete crew job, the expanded member rows and the crew planner were tested in the browser while the BL20 changes were made on 4–7 December. The 11 crew scenario checks passed in this run.

**Deleting:** deleting a work order that has incidents, lines or a requirement is refused, because they are kept with restrict relationships as the [work order table](../02-data-model/tables/ofs_workorder.md) says (history is kept). The test records were removed child rows first.

### 7. Board performance (indicative)

Indicative only: one administrator in a desktop Chromium browser, against dev, with no target numbers set yet. The data was made with [perf-data.mjs](../../scripts/tests/perf-data.mjs) and removed afterwards:

- 50 resources plus the 10 demo resources;
- 1,800 work orders;
- 1,500 bookings, three a day per test resource on the ten weekdays 7–18 December;
- 304 requirements to schedule.

Times run from the click until the board's last request has answered. The board keeps what it shows while it reloads, so nothing goes blank in between (BL15.15).

| Action | Demo data only | With the test data |
| --- | --- | --- |
| Open the board | Ready in 1.9 s | Frame in 1.4–1.6 s, data shown in 3.8–4.1 s (three runs) |
| Refresh, Hours | 0.5 s, 12 requests | 3.6 s, 24 requests |
| Refresh, Days (2 weeks) | 0.5 s, 12 requests | 6.8 s, 24 requests |
| Switch between Hours and Days | 0.35 s | 0.5 s |
| Find availability over all 60 resources | | 2.7 s, 19 requests |

Where the time goes in a Days refresh:

- **The requirement list:** 2.2 s for the 304 requirements (0.9 s in the Hours run).
- **Booked time:** 2.9 s, the booked time of those requirements read in 13 requests, one after another (finding F5).
- **Rows:** 0.9 s for the visible rows' bookings, work hours and time off. Only the rows on screen are drawn and loaded, so more resources cost little here.

The first opening right after the 5,300 records were created took 34.9 s. It didn't happen again, so it was probably Dataverse catching up after the bulk insert, but the test environment's performance test should open the board once on fresh data to check.

### Findings

| # | Finding | Fix |
| --- | --- | --- |
| F1 | Board, keyboard: after Space selects a requirement, the list is drawn again and focus leaves the row. The next Tab comes back to it, so the job can still be done, but a screen reader announces nothing. Book comes before the list, so a keyboard user goes back with Shift+Tab. Separately, the booking form's time boxes appear only once a date is typed and Tab skips them; that is Dynamics' own date control. | **Fixed 7 December 2026** (board 1.0.25): the keyboard stays on the row when the list is drawn again, after Space and on a refresh. Checked: Space keeps the row focused and selected, Tab goes on to the next row, and a refresh keeps the focus. The date control is Dynamics' own and stays as it is. |
| F2 | The work order's service tasks are listed by name, not by Line Order: the technician saw "Check pressure and flow" before "Replace seal" (Line Order 1). All standard views sort by their first column. | **Fixed 7 December 2026:** the views of the nine tables with Line Order (work order, incident type and agreement booking setup products, services and service tasks) sort by Line Order first, as Field Service does ([SR06](../04-components/screen-rules.md)). Checked: WO-001017 lists Replace seal before Check pressure and flow. |
| F3 | The booking lookup on the time entry shows the work order number twice, so two bookings for the same work order can't be told apart. | **Fixed 7 December 2026:** a booking's name is its work order number, and the lookup showed Resource under it and Work Order again when expanded. Start Time is now the booking views' second column, so the lookup shows it under the number. Checked on the time entry form. The browser kept showing the old layout from the app's saved state until that was cleared, so a user who has used the lookup may see the change later. |
| F4 | Solution Checker: the board's custom page screen has no descriptive name. | **Fixed 8 December 2026:** the screen is now *Schedule Board Screen*. Solution Checker run again on the managed solution: 0 critical, 0 high, 0 medium, 0 low. |
| F5 | Board performance: with 304 requirements to schedule, a refresh spends 2.9 s reading their booked time in 13 requests one after another. | **Fixed 7 December 2026** (board 1.0.25): the board sends them four at a time. Checked with 304 requirements to schedule: the reads start together and take 0.3 s. |

### Still to test

These need what the project owner sets up first:

- **Test environment:** clean install of the managed solution and the package, the dependency check above in a clean environment, the starting data, and the upgrade test from this version to the next (D40).
- **Windows or a pipeline:** `pac package deploy`.
- **Test users:** sign-in as a Dispatcher and as a Resource. Check what each can see and change (D29), including a technician seeing only their own bookings.
- **A phone:** the Power Apps mobile app with the offline profile, working offline and syncing, the barcode scanner, Scan product and inspection photos.
- **Other browsers and a tablet:** Edge, Safari and Firefox; touch drag on the board.
- **The board performance test** in the test environment, with the target numbers set then (build plan step 8).
- **The agreement clock flow,** which needs a Dataverse connection made by a person (administrator guide, section 7).
- **A pilot** with real users and data.
