# Test results

What has been tested, how, and what is left. Each run is one section, newest first. The test plan's remaining steps need the test environment, test users, a phone and Windows or a pipeline, which the project owner sets up (build plan step 8).

## Test environment: upgrade to 1.0.12.0, 29 December 2026

Version 1.0.12.0 adds the lines by asset (D55, the section below) to everything of 1.0.11.0: Work Order Lines 1.0.9 (test had 1.0.6), Asset List 1.0.3, and the Technician work order form and the *Booking - Tasks, Products and Services* form. No table, column, role or plugin changed. Released on GitHub the same day, the first release since 1.0.8.0. Before the import: `tests/form-ids.mjs` against 1.0.8.0 passed for all 205 forms, `tests/page-controls.mjs` passed, `schema/verify.mjs` found no problems in 4,118 checks, `schema/check-specs.mjs` passed, the shared code of the controls passed 127 of 127, and the zip held the newest builds of all 15 controls and plugins 1.0.28, no test data and no key.

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks on 1.0.11.0, before the upgrade | 10 of 10 passed |
| 2 | Upgrade in Power Apps, 1.0.11.0 to 1.0.12.0 | Passed: 6 minutes (import job 18:37:54 to 18:43:58 UTC) |
| 3 | All records before and after the upgrade | 702 of 722 unchanged, in 68 tables. The other 20 belong to demo job WO-004991, which was worked on in the app ten minutes after the import, for the demo video. The clock stayed on, the two other flows stayed off |
| 4 | The sample's checks after the upgrade | 10 of 10 passed |
| 5 | Scenario tests, with the sample still installed, in three groups at once | 273 of 273 passed. `drivetimes` was not run, since test has no Azure Maps key |
| 6 | Booking with five incidents, technician app at phone size | Six cards, every line under its own incident. Opening a card moved nothing on the screen. Task done, quantity, product used, + Add on an incident and Mark as resolved are stored, with the incident, asset and booking |
| 7 | Booking with one incident | The three lists as before, without cards |
| 8 | A demo job with four assets, only looked at | *4 assets, 4 of 4 resolved*, a green card for each with its tag and location |
| 9 | Technician work order form | Summary, Tasks, Products and Services, and Incidents. Resolved on a card shows on the Incidents tab |
| 10 | Office: booking form, work order form, Schedule Board, 1280 wide | The cards on the booking; the standard tabs and lists on the work order; the board opens as before |
| 11 | Failed background jobs since the upgrade | None. Three were canceled by Dataverse because a test had already deleted their record, as on earlier runs |
| 12 | Removing the sample and the test records | Done; only the settings row's Modified On differs from before the tests, and the demo data is untouched |

**For the release notes:** on the Technician work order form, the tabs *Service Tasks* and *Products and Services* are gone and *Tasks, Products and Services* is new. A company that added its own columns to one of the two old tabs should check them after the update. What an upgrade does with such a column wasn't tested.

Not tested: a real phone, Scan on a card, working offline, signing in as a technician or with a copied role, a first install of 1.0.12.0, and an hourly run of the clock after this upgrade.

## Development environment: lines by asset (D55), 29 December 2026

Work Order Lines 1.0.9 and Asset List 1.0.3 in dev, tested in the browser as a system administrator, at phone size (375 × 812) unless noted, with three work orders and their bookings made for this and deleted afterwards: one incident; five incidents on three assets, one of them with two incidents and one without an asset, plus loose lines; and two incidents without assets. No table, column, plugin or role changed. In the test environment as 1.0.12.0 the same day (the section above).

| # | Test | Result |
| --- | --- | --- |
| 1 | Work order with one incident | The three lists as before, without cards |
| 2 | Work order with five incidents | Every line under its own incident and asset; a task with only an asset on that asset's card; the rest under *Without an asset* |
| 3 | Two incidents without assets | A card for each, named after its incident type; the last card is called *Other lines* |
| 4 | Folding and opening | One card open at a time; the tapped card stays exactly where it was on the screen |
| 5 | Ticking tasks, using a product, quantity, Mark as resolved | Stored; the card, its bar and the line above the cards follow at once |
| 6 | + Add on an incident, on an asset without an incident and on *Without an asset* | The new lines got the right incident, asset or neither, and the booking |
| 7 | Opening a row and coming back; a task with a checklist | The same card is open at the same place; the tick opens the checklist |
| 8 | Typing a description and tapping another card at once | Stored, also when the cursor stays in the field, as on an iPhone |
| 9 | Resolved refused by the server (simulated in the page) | The button and the counts go back, and the reason shows under the lists |
| 10 | Technician work order form | One tab, Tasks, Products and Services. Resolved on a card shows on the Incidents tab and the other way round. After Add assets the new card came at once and its lines by themselves within 10 seconds |
| 11 | Deactivated work order | Everything shows, nothing can be changed or added |
| 12 | The office's booking form, 1280 wide | The same cards |
| 13 | Scenario tests of incidents, assets, bookings, inspections and cases, in two groups at once | 123 of 123 passed |
| 14 | Shared code of the controls; form ids against 1.0.8.0; page controls; definitions | 127 of 127 passed; all 205 forms keep their ids; they match; `schema/verify.mjs` found no problems in 4,118 checks |

Not tested: a real phone, the camera with Scan on a card (it adds lines the same way as + Add), working offline, and signing in as a technician.

## Test environment: upgrade to 1.0.11.0, release candidate, 28 December 2026

Version 1.0.11.0 adds the asset lists on cases and work orders and the maps buttons (D54, the section below) to everything of 1.0.10.0: the new controls Asset List 1.0.1 and Directions 1.0.2, and My work 1.0.13. No table, column or plugin changed. Not released. Before the import: `tests/form-ids.mjs` against 1.0.8.0 passed for all 205 forms, `tests/page-controls.mjs` passed, `schema/verify.mjs` found no problems in 4,118 checks, `schema/check-specs.mjs` passed, the shared code of the controls passed 118 of 118, and the zip held the newest builds of all 15 controls and plugins 1.0.28, no test data and no key.

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks on 1.0.10.0, before the upgrade | 10 of 10 passed |
| 2 | Upgrade in Power Apps, 1.0.10.0 to 1.0.11.0 | Passed: 6 minutes (import job 21:30:11 to 21:36:06 UTC), no warnings |
| 3 | All records before and after the upgrade | 608 of 608 unchanged, in 68 tables; the clock stayed on, the two other flows stayed off |
| 4 | The sample's checks after the upgrade | 10 of 10 passed. The sample's own column is still on the Work Order form, whose Incidents tab has the new list |
| 5 | Scenario tests, with the sample still installed, in three groups at once | 273 of 273 passed. `drivetimes` was not run, since test has no Azure Maps key |
| 6 | Case, Assets tab | Three assets added in one go with an incident type; after Convert to Work Order each shows the work order's number and *Not resolved* |
| 7 | Work order, Incidents tab | The first asset went on the primary incident, the second got its own. The window said *adds 4 h 15 min*, services included, and the requirement went from 255 to 510 minutes. Resolved is stored |
| 8 | Technician app at phone size, in the browser | The Incidents tab; the maps buttons in My work, as Android and as iPhone, and on the booking form; no button on a work order without an address |
| 9 | Schedule Board | Opens as before |
| 10 | Failed background jobs since the upgrade | None |
| 11 | Removing the sample and the test records | Done; only the settings row's Modified On differs from before, and the demo data is untouched |

Found: the first time the technician app was opened after the upgrade, the browser still ran the previous My work, without the maps buttons. Opening it once more brought the new one. The administrator guide, section 11, says so.

Not tested: a real phone, working offline, signing in as a technician or with a copied role, a first install of 1.0.11.0, and an hourly run of the clock after this upgrade.

## Development environment: assets on cases and work orders, and directions (D54), 28 December 2026

Asset List 1.0.1, Directions 1.0.1 and My work 1.0.13 in dev, tested in the browser as a system administrator, with a customer, seven assets, three cases, two work orders and a booking made for this and deleted afterwards. Directions 1.0.2 changes only the text shown when there is no address.

| # | Test | Result |
| --- | --- | --- |
| 1 | Case, Add assets | Search by name and tag, ticks kept across searches, several added in one go with type and description; All assets with their accounts; an asset already on the case is marked and can't be ticked; New asset opens with the customer filled in and comes back ticked |
| 2 | Case, the list | Type, description and Add to work order change in the list and are stored; the cross asks and removes; the name opens the asset; the work order's number and *Not resolved* show after converting, and only the assets set to Yes went along |
| 3 | Case without a customer, closed case, case not saved yet | Starts on All assets; read-only; the list appears right after the first save, as other lists on a form do |
| 4 | Work order, Add assets | The first asset goes on the primary incident, the others get their own; the time the window announced (3 h, then 2 h 30 min) is what the requirement's duration became, 240 and 390 minutes |
| 5 | Work order, the list | Resolved, Make primary (the work order's asset follows), Open, Delete, New incident |
| 6 | One asset refused while adding (simulated in the page) | *Added 2 of 3*, with the reason; the refused one stays ticked |
| 7 | A technician's rights (simulated in the page) | Resolved and Make primary; no New incident, Add assets or Delete |
| 8 | Phone size, 375 × 812 | The list, the window and the menu fit |
| 9 | Directions in My work and on the booking form | Android and computer: Google Maps. iPhone: Apple Maps and Google Maps, side by side. Coordinates first, the address when there are none, no buttons without either. Pressing one doesn't open or change the booking |
| 10 | The links themselves, in a computer's browser | Google Maps and Apple Maps both showed the way to the test address |
| 11 | Scenario tests of incidents, assets, completing, follow-up and cases | 86 of 86 passed |
| 12 | Shared code of the controls; form ids against 1.0.8.0; definitions against the specifications | 118 of 118 passed; all 205 forms keep their ids; they match |

Not tested: a real Android phone or iPhone. How the Power Apps mobile app hands a maps link to the phone isn't documented, so try both before a release. Also not tested: working offline, and signing in as a technician.

## Test environment: upgrade to 1.0.10.0, release candidate, 28 December 2026

Version 1.0.10.0 corrects the free hours on the Schedule Board (1.0.44) and holds everything of 1.0.9.0, the section below. Not released. Before the import: `tests/form-ids.mjs` against 1.0.8.0 passed for all 205 forms, `tests/page-controls.mjs` passed, `schema/verify.mjs` found no problems in 4,118 checks, `schema/check-specs.mjs` passed, the shared code of the controls passed 110 of 110, and the zip held the newest builds of all 13 controls and plugins 1.0.28, no test data and no key.

Corrected (BL21.7):

- With Calculate Travel and Assigned Jobs and Pickup both off, which is the default, time that had already passed counted as free. A technician whose workday was over showed *8 h free*; it is *Full* now.
- On the Weeks scale the same went for a crew's current week.
- On the Weeks scale a booking outside working hours was missing from the week's booked hours, while the hours by the name had it. Both have it now.

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks on 1.0.9.0, before the upgrade | 10 of 10 passed |
| 2 | Upgrade in Power Apps, 1.0.9.0 to 1.0.10.0 | Passed: 6 minutes (import job 16:27:44 to 16:33:35 UTC) |
| 3 | All records before and after the upgrade | 499 of 560 unchanged. The other 61 were changed by the script that loads the data for the demo videos, which ran during the import; they differ only in what that script writes |
| 4 | The sample's checks after the upgrade | 10 of 10 passed |
| 5 | Scenario tests, with the sample still installed, in three groups at once | 273 of 273 passed. *Traveling* is there this time, added for the demo videos. `drivetimes` was not run, since test has no Azure Maps key |
| 6 | The board after the workday, travel and assigned jobs off | Dev, with both settings off: *Full* for a day that is over, 16 h free of 24 over three days. Test: 0 of 8 h booked is *Full*. In test Assigned Jobs and Pickup was on for the demo videos, so there the board was given the answer No in the tester's browser only |
| 7 | The board after the workday, assigned jobs on | The same hours, with the jobs chips |
| 8 | Weeks | Passed time is hatched and not counted, for people and crews; a booking after working hours is in the week's hours |
| 9 | Failed background jobs since the upgrade | None from the tests. Three from work orders the demo script created while the import ran: copying the incident type's lines reached Dataverse's 2-minute limit. The work orders still got all their lines. The administrator guide, section 11, now says to update when nobody is working |
| 10 | Removing the sample and the test records | Done; the sample and all test records are gone, and the demo data is untouched |

Found on the way: turning Assigned Jobs and Pickup off gives every assigned and pickup job back to the office at once (BL21.14), also when it is only off for a check. In dev that cleared five jobs; they were put back from values read earlier the same day. Check the default setup in an environment without assigned jobs.

Not tested: the same as for 1.0.9.0 below, and the hourly run of the clock after this upgrade.

## Test environment: upgrade to 1.0.9.0, release candidate, 28 December 2026

Version 1.0.9.0 brings warehouses (D50), flexible planning with travel, geocoding and drive times (D52) and cases (D53) over 1.0.8.0: six new tables, one new role, one column security profile and five new controls. Not released. Before the import: `tests/form-ids.mjs` against 1.0.8.0 passed for all 205 forms, `tests/page-controls.mjs` passed (both pages carry Schedule Board 1.0.42), `schema/verify.mjs` found no problems in 4,118 checks, the zip held the newest builds of all 13 controls and plugins 1.0.28, no test data and no key, and dev and test were on the same platform version (9.2.26113). No table or column was removed since 1.0.8.0.

| # | Test | Result |
| --- | --- | --- |
| 1 | The sample's checks on 1.0.8.0, before the upgrade | 10 of 10 passed |
| 2 | Upgrade in Power Apps, 1.0.8.0 to 1.0.9.0 | Passed: 10 minutes (import job 15:18:38 to 15:28:26 UTC). The setup flow stayed off, the clock stayed on, the new flow for email to cases is off. Power Apps shows a yellow message that a flow may not have turned on; that is this flow, as intended (administrator guide, section 11) |
| 3 | All records before and after the upgrade | 560 of 560 unchanged, in 62 tables |
| 4 | The sample's checks after the upgrade | 10 of 10 passed |
| 5 | Scenario tests, with the sample still installed, in three groups at once | 272 passed, 1 failed as expected: the starting data has no *Traveling* status, which an upgrade doesn't add (administrator guide, section 11). `drivetimes` was not run, since test has no Azure Maps key |
| 6 | The new screens in the app, as a system administrator | Schedule Board, Crew Planner, Case Inbox, My work and Field Service Settings open. The settings form can be saved with the new settings empty |
| 7 | The new features off, as after an upgrade | No Travel, Assign, At risk or jobs on the board, no Jobs tab in My work. Start now without a Traveling status sets In Progress |
| 8 | Calculate Travel and Assigned Jobs and Pickup turned on, then emptied again | Travel, Assign, At risk, the jobs chips and the Jobs tab appear |
| 9 | Failed background jobs since the upgrade | None |
| 10 | Removing the sample and the test records | Done; only the settings row's Modified On differs from before |

Found: with Calculate Travel and Assigned Jobs and Pickup both off, which is the default, the free hours by each name on the board counted time that had already passed (*8 h free* after the workday was over). Fixed in 1.0.10.0, the section above.

Not tested: users with only our roles or with a copied role, a real phone and working offline, email to cases with a real mailbox in this environment, a first install of 1.0.9.0, and an hourly run of the clock after the upgrade.

## Development environment: the Case Inbox checks every minute (D53, BL22.18), 28 December 2026

Case Inbox 1.0.5 in dev, after the owner's test of 1.0.1. Tested with 65 cases and their emails made for this and deleted afterwards; nothing was sent. Tests 1, 4 and a new email on the open case ran on 1.0.5, the others on 1.0.3 and 1.0.4, which differ only in Show more and deleted cases. Every change the page made was recorded.

| # | Test | Result |
| --- | --- | --- |
| 1 | A minute in which nothing happened | One question to Dataverse about changed cases and one about the emails of the listed cases; nothing on the page changed |
| 2 | A new email while another case's email is being read, waiting for the clock | At the next minute one line appeared at the top, bold and complete. The other 65 lines, the scrolling and the email being read were not touched |
| 3 | A newer email on the case being read | Its line turned bold and moved up; the open email stayed. Choosing the line showed the newer one and marked it read |
| 4 | A new case, and a case someone deletes | Appears and disappears at the next round |
| 5 | Filter Unread, after reading a case; filter Unassigned, after Assign to Me | The case stays until another one is chosen |
| 6 | 66 cases, after Show more | All 66 stay; before the fix the list went back to the first 50 |
| 7 | No connection for one round | The list and the email stay, and the next round shows what came in the meantime |
| 8 | Shared code of the controls | 109 of 109 passed |

Changed on the way: version 1.0.1 already read everything every minute, but it built the whole list again, replaced the email being read by a newer one, and made Dynamics draw its commands above the list again. Right after an import the browser can still run the version before it; reloading the page once more loads the new one.

Not tested: many people with the inbox open at the same time, and a user with only the Customer Service role.

## Development environment: drive times from Azure Maps (D52, BL21.19), 28 December 2026

Plugins 1.0.28.0, Schedule Board 1.0.42 on both pages and My work 1.0.11 in dev, with the project owner's Azure Maps key. *Azure Maps Drive Times* was on during the tests and is off again. The test visits were deleted.

| # | Test | Result |
| --- | --- | --- |
| 1 | Scenario tests, `--only=drivetimes`, real answers from Azure Maps | All passed: the drive to a new visit, to the visit after it, after a move, and after a visit went to someone else; a longer visit asks for nothing; no drive for a visit whose place isn't known, or with the setting off |
| 2 | Scenario tests of bookings, follow-up, cancelling, completing, agreements, crews and flexible planning, together with 1 | 90 of 90 passed |
| 3 | Shared code of the controls | 109 of 109 passed |
| 4 | Traffic, Vejle to Aarhus, 67 km | 44 min at 03:00, 50 min to arrive at 08:15 on a Tuesday |
| 5 | Field Service Settings in the app | Choosing Yes shows the differences and the price; Cancel sets it back to No; Turn on and Save work |
| 6 | Schedule board | The travel shows Azure's minutes and kilometres. A visit dragged to later the same day shows the estimate at first (after 3 seconds) and Azure's drive at the next look (after 16 seconds); the drive to the other visit is renewed too |
| 7 | Technician app in the browser, and the booking form | The same drives, without "~"; both fields read-only |
| 8 | A visit no road leads to (a position in the Atlantic) | The estimate shows, the other visits keep their drive, no failed background job; the drive is back once the position is right |

Found and fixed: Field Service Settings could not be saved after the new setting was added, because it was required and empty on the existing record. The four planning settings are optional now; empty means No.

Not tested: a real phone, a used-up or wrong key while drive times are on, and the cost on a real month's bookings.

## Development environment: Emails tab, Case Inbox and Unassigned Cases (D53), 28 December 2026

Plugins 1.0.26.0, Case Emails 1.0.1, Case Inbox 1.0.1 and Attachment Viewer 1.0.3 in dev, on test emails and test records. Reply, Reply All, Forward and New Email were opened as drafts; nothing was sent, and every draft the test made was deleted.

| # | Test | Result |
| --- | --- | --- |
| 1 | Scenario tests, `--only=cases`, with the flow off | 57 of 57 passed, 6 of them new: Last Email Received and Unread Email on a new case and a further email; an older email linked later changes neither; an email that moves to a new case leaves the old one read; email from the queue's own mailbox makes no case, reopens none and marks none unread; an email that was sent doesn't either |
| 2 | Shared code of the controls | 109 of 109 passed, 9 of them new for the emails |
| 3 | Case Inbox, 1500 × 950 | Order and unread marks; choosing a case marks it read, Mark as Unread undoes it; All, Unread, Mine, Unassigned and the queue filter, kept after leaving and coming back; a change made outside the app showed by itself at the next minute's refresh, which waits while the page is hidden; Assign to Me; Open Case; a photo in the text, earlier messages, a file's preview |
| 4 | Emails tab, 1500 × 950 | 8 real emails with photos and quoted threads, and 4 made ones; a saved draft shows as Draft with Edit |
| 5 | Reply, Reply All, Forward and New Email | From the queue, to the right people, the case number once in the subject, the quoted text with its pictures; Forward has the three files. Closing without a change deletes the draft and leaves the original's files; a saved draft stays |
| 6 | Opening a case | Marks it read without making the form unsaved |
| 7 | Timeline | Opens with notes and without emails; ticking Email in its filter brings them back |
| 8 | Unassigned Cases | The cases the team owns, and not one that was just taken |
| 9 | Phone width, 390 × 844 | The list and one email take turns, in both controls |
| 10 | Attachment Viewer after its preview moved to shared code | 6 files, 5 copies hidden; preview with both places the photo came from; Escape closes it |

Found and fixed on the way:

- **Unassigned Cases was empty at first:** a condition on an empty Owning User finds nothing, although a team owns the case. The view joins the owning team instead.
- **A draft could be deleted while open:** the editor's *Open in New Window* closes the dialog too, and the clean-up of unchanged drafts then removed the draft. It now only runs while the page it came from is still there and has the focus, and a draft with an added file counts as changed.
- **Pictures in the quoted text** were missing in the editor until the text named the draft's own attachments, as Dynamics 365's own replies do.

Not tested: a user with only the Customer Service role, a real phone, sending from the new buttons, an insert of a user's own signature, more cases than one page. The scenario tests of cases were repeated on plugins 1.0.28 later the same day: 57 of 57 passed.

## Development environment: cases after the owner's test (D53), 28 December 2026

The project owner tested cases by hand, with a real mailbox, and asked for four changes. Plugins from 1.0.23.0, the *Cases in My Queues* view and the new Attachment Viewer control 1.0.2 in dev. Reply drafts made in the test were deleted, nothing was sent.

| # | Test | Result |
| --- | --- | --- |
| 1 | Real mailbox (owner) | A received email became a case, the automatic reply arrived at the customer, the customer's answer joined the case and an email from the case was sent |
| 2 | Scenario tests, `--only=cases` | 51 of 51 passed. New: a second work order gets the case assets too and the row links to its last incident; a case created with a queue goes to the queue's owner; the view lists cases taken from a queue; a reply to all and a reply to the queue's own email leave the queue out |
| 3 | Shared code of the controls | 100 of 100 passed, 10 of them new for the attachments |
| 4 | *Cases in My Queues* in the app | Shows a case that someone took from the queue, with its owner |
| 5 | Reply and Reply All from the timeline, on a customer's email and on the queue's automatic reply | To holds only the customer |
| 6 | Attachment Viewer | 11 stored files shown as 6, 5 copies hidden, also copies with another name and one that is also on a note; all 11 with *Show each file once* off. Preview of a photo (2.7 MB), a PDF and a CSV file, previous and next, Escape, opening the email, the file offered for download. A web page named .pdf is not opened: "This file is not a readable PDF". Phone width, 390 × 844 |

Found: the mailbox's own test messages from Dataverse ("Your mailbox is now connected…"), which it sends to itself, became two cases. Dataverse adds the sending queue to a reply by itself; a reply sent to the queue came back as a second email on the case, which is what the owner saw.

Not tested: a user with only the Customer Service role, offline.

## Development environment: schedule board and technician app (D52), 28 December 2026

Schedule Board 1.0.40, My work 1.0.9 and plugins 1.0.22.0 in dev, on the demo data. Everything the test booked or assigned was put back afterwards.

| # | Test | Result |
| --- | --- | --- |
| 1 | Scenario tests without cases, geocoding, agreements, inspections, assets and invoices | 90 of 90 passed |
| 2 | Shared code of the controls | 89 of 89 passed; 90 of 90 with the test added for the fix below |
| 3 | Schedule board in the browser, 1500 × 950 | Passed: Assign and its ranking; dropping a job on a name and on a week (assigns) and on a time (books); the jobs chip and pane, booking and reassigning from the pane; a booking dropped on a name does nothing; a job dropped on a crew does nothing; moving a booking to another person and Undo; Find availability (the preview under the pointer, one click to Book, the Duration following what is left, closing when fully booked). One fault in the At risk list, see below |
| 4 | Technician app at phone size, 375 × 812 | Passed: Start now, Arrived, Take, Give back, Book from the Calendar, the Calendar, opening the visit, My Assigned Work Orders. Two faults in Book and Start now, see below |
| 5 | Crew Planner | Opens and shows the crew's week |

Found, fixed and deployed to dev the same day (Schedule Board 1.0.41 on both pages, My work 1.0.10), each checked again in the app:

- **At risk list:** a job assigned to someone or open for pickup showed 0 h booked even with a visit, and Find availability was greyed out for it.
- **Book in the technician app:** for a user with a 12-hour clock the suggested start was twelve hours off in the afternoon (01:15 for 13:15); with a format that writes a dot between hours and minutes it would have been empty.
- **Start now in the technician app:** with a visit finished before its End Time, the drive was estimated from the technician's start location instead of from that visit.

Not tested: a real phone and working offline, a technician without administrator rights, and turning Assigned Jobs and Pickup off in the app.

## Development environment: cases by email, automatic reply and replies to closed cases (D53), 22 December 2026

Plugins 1.0.22.0 and the Email Template control 1.0.1 in dev. No email left the environment: every address was @example.com, the test queues' mailboxes were never approved, and the flow was on only during its own test. All test records were removed afterwards; the flow is off again.

| # | Test | Result |
| --- | --- | --- |
| 1 | Scenario tests, `--only=cases` | 45 of 45 passed. Besides the 25 from 21 December: Send Automatic Response = No; no template, a deleted template and a template name instead of an id (the standard text, and the outcome says why); Contact, Account and User templates; a template without a subject; an unknown sender; a sender who is an account; replies to a canceled case; a reply after Resolved Since; Create New Case without an automatic reply; processing an email twice; old and new case numbers in one subject; automatic replies; replies to a person or to a queue without Create Cases; Keep on Closed Case after Resolved Since |
| 2 | The real flow, turned on for the test | 6 of 6 behaved right: a new email became a case and its automatic reply was handed to Dataverse to send (*Pending Send*); a reply reopened a resolved case; Create New Case made a new case with its own reply; an out-of-office made no case; Send Automatic Response = No made a case without a reply. Dataverse added its tracking token to the reply's subject (*… [CASE-001059] CRM:0100002*), as it does when the environment's tracking token is on |
| 3 | The queue form in the app | The sections Cases, Automatic Reply and Replies to Closed Cases; each field's description shows when pointing at its label; Resolved Since offers 1 minute to 1 day and more; the template picker searches, says when nothing matches, is chosen with the keyboard and saves the template's id. Fixed: near the bottom of the window the template list ran off the screen; it now opens upward (control 1.0.1) |
| 4 | A case from email, in the app | The case had the customer's email and the draft reply on its timeline; resolved with Resolve Case; a thank-you within the 1-day Resolved Since left it resolved; a reply two days later reopened it (In Progress, Resolution kept); with Create New Case chosen on the form, a later reply made a new case with its own reply, and the old one stayed resolved |

Found: a template's user fields, such as a signature with the sender's name, are filled in for the system (*SYSTEM*), because Dataverse fills a template in for whoever runs it. The administrator guide now says to write the company's name as text instead.

Not tested: a real mailbox receiving and sending, which needs an approved mailbox (before release).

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

Version 1.0.5.0 brings the Work Order Lines component (D49), the booking's tab order, quick create forms that run their scripts, and the Scan product command's removal. It was imported in Power Apps over 1.0.4.0, as a company takes an update (administrator guide, section 11), with the sample customer solution on top (`scripts/tests/customer-solution.mjs`, as on 9 December).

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
