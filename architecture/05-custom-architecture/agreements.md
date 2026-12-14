# Agreements: the clock and the recurrence editor

**Design accepted (D41) · project owner · 1 December 2026.** The rules are in [BL16](../03-business-logic/bl16-agreements.md). This page describes the two parts that aren't ordinary plugins or configuration: the clock that makes generation happen on time, and the recurrence editor.

## The clock

A plugin runs only when something happens: a row is saved, or someone calls it. Nothing in a plugin can wake up by itself at 02:00. So the work splits in two:

| Happens when | Examples | Built with |
| --- | --- | --- |
| Someone does something | Activating, canceling or setting an agreement back to Estimate; changing a recurrence; adding an incident; Generate Work Order on a booking date | Plugins and a Custom API, straight away (BL16.4–BL16.6, BL16.11, BL16.13–BL16.14) |
| Time passes | A booking date comes within its days in advance; booking dates need topping up; an agreement passes its End Date | The clock, every hour (BL16.7–BL16.8) |

**What the clock is.** A scheduled cloud flow, *Open Field Service - Process agreements*, in the solution. It runs every hour and has one step: the Dataverse action Process Agreements (`ofs_ProcessAgreements`), a Custom API whose plugin does all the work. The flow holds no logic, so the rule that logic lives in plugins still holds ([business logic conventions](../03-business-logic/README.md)). Flows were avoided for save-time rules because of their timing; that doesn't matter for a job that runs every hour.

**Why every hour.** Most runs find nothing due and take a few small queries on Microsoft's servers. Running every hour lets each agreement keep its own Record Generation Time, and a run that is missed, for example during an outage, is caught up an hour later rather than a day later.

**What a run does** (BL16.8): expires agreements past their End Date, tops up booking dates, and hands each due booking date to its own background job by setting Process Started On, Field Service's column for the same purpose. The background job generates that date's work order (BL16.9, BL16.12). A plugin's changes succeed or fail together, so generating every work order inside the run would let one failing date undo the whole run, every hour. One job per date keeps a failure to that date, and the platform retries jobs that fail for a passing reason. The run returns how many dates it handed over.

**Licensing.** Microsoft's licensing FAQ says a scheduled flow runs in the context of its owner, and is covered by Power Apps Premium when it is associated with the app and its owner has Power Apps Premium. The administrator guide covers both steps. [Power Automate licensing FAQ](https://learn.microsoft.com/en-us/power-platform/admin/power-automate-licensing/faqs)

**Setup after install.** The install switches the flow on, and it runs with no connection set: tested on 9 December 2026, every hour from the first and after an upgrade (finding T2 in the [test results](../08-build-plan/test-results.md)). The project owner keeps it on by default. After the first install an administrator associates it with the Open Field Service app and, if the installer's account may be removed, sets a service account's Dataverse connection on its connection reference. The flow then runs as that connection's user. Updates keep the connection.

**When the clock stops, or a date fails.** Nothing is lost: due booking dates stay Active. The view Missed booking dates shows them (BL16.18), a failed job shows in System Jobs with its error, and the next run, or Generate Work Order on each date, catches up. A date handed over more than an hour ago that is still Active is handed over again.

**Alternatives considered.** A classic background workflow that waits until a "next run" time and restarts itself: no connection to set up, but Microsoft doesn't document such a loop and recommends flows over classic workflows for new automation. No clock, creating every work order in the window at activation: a year of work orders on the board at once, and long agreements need topping up by hand.

## Generate Agreement Work Order

The command button Generate Work Order on the booking date form calls the Custom API `ofs_GenerateAgreementWorkOrder`, bound to the booking date. It generates that date's work order at once with the same code as the background jobs (BL16.9–BL16.12) and returns the work order, which the form then opens. The button is a modern command made by `scripts/ui/deploy-commands.mjs`. It isn't in lists: commands made this way on a list or subgrid showed only while no row was selected.

## Time zones

- Booking dates are days, with no time.
- **Today** and the **generation time** are in the agreement owner's time zone, as in Field Service. For a team owner, the team administrator's.
- The **preferred start time** is in the preferred resource's time zone, because work hours and the board use resource time zones (BL13.4). Without a resource time zone, the agreement owner's.
- Record Generation Time, Preferred Start Time and Time Window Start and End are stored as time zone independent date and time columns, and only their time is used, so 09:00 stays 09:00 whoever enters it.

## The recurrence format

Recurrence Settings holds Field Service's recurrence XML, so a migration can copy it as it is. Microsoft publishes one example, for importing booking setups: [Manage agreements](https://learn.microsoft.com/en-us/dynamics365/field-service/manage-agreements).

```xml
<root><pattern><period>weekly</period><option>every</option><weeks every='1'><days>1</days><days>2</days><days>3</days></weeks></pattern><range><start>08/01/2020</start><option>endAfter</option><end>10</end></range><datas/></root>
```

Microsoft doesn't describe the other patterns. This is how the project reads and writes the format. The project owner chose not to check it in a Field Service environment (1 December 2026), so check a few booking setups after a migration.

| Part | Values |
| --- | --- |
| `pattern/period` | `daily`, `weekly`, `monthly` or `yearly` |
| Daily | `option` `every` with `<days every='N'/>`: every N days. `option` `weekdays`: Monday to Friday |
| Weekly | `option` `every` with `<weeks every='N'>` and one `<days>` per weekday, 0 = Sunday to 6 = Saturday. Weeks are counted from the week of the range start |
| Monthly | `option` `day` with `<months every='N' day='D'/>`: day D of every N months, or the month's last day when it is shorter. `option` `weekday` with `<months every='N' week='W' day='K'/>`: the W-th weekday K, where W is 1–4 or 5 for the last |
| Yearly | `option` `day` with `<years every='N' month='M' day='D'/>`. `option` `weekday` with `<years every='N' month='M' week='W' day='K'/>` |
| `range/start` | The first day, as MM/dd/yyyy. Empty means the agreement's Start Date |
| `range/option` and `range/end` | `noEnd`: until the agreement's End Date. `endBy` with a date as MM/dd/yyyy. `endAfter` with a number of visits |
| `datas` | Extra dates, one `<data>` each as MM/dd/yyyy. They count only with a pattern, as in Field Service |

Visits never fall before the agreement's Start Date or after its End Date (BL16.17).

## The recurrence editor

A PCF control on the booking setup form, bound to Recurrence Settings, in place of Field Service's Booking Recurrence dialog. It reads and writes the format above, and shows a sentence that says what the pattern means, such as "Every month on day 8, from 1 Jan 2027, until the agreement ends".

```
Repeats   [ Monthly ▾ ]   every [ 1 ] month(s)
          (•) on day [ 8 ]      ( ) on the [ first ▾ ] [ Monday ▾ ]
Starts    [ 01/01/2027 ]  (empty: the agreement's start date)
Ends      (•) when the agreement ends   ( ) on [ date ]   ( ) after [ 12 ] visits
Also on   [ 24/06/2027 × ] [ + Add date ]

Every month on day 8, from 1 Jan 2027, until the agreement ends.
```

The choice that isn't selected is greyed out but still works: using its fields selects it. "Extra visits" has a line underneath saying what they are: one-off visits on top of the pattern. Weekly shows a checkbox for each weekday instead of the day choice. After the setup is saved, its Booking Dates list shows the real dates (BL16.5–BL16.6). The control works offline and on phones like the work hours editor, though agreements are set up in the back office.

## Time-only fields

Field Service stores Preferred Start Time, Time Window Start and End and Record Generation Time as date and time columns, but only the time is used. Dataverse has no time-only column, so the standard control showed a date (1/1/2000) that does nothing. The **Time Only** PCF control shows these columns as a time of day, in the browser's own time field: the time is typed, or picked from the browser's small hour and minute list, in the browser's 12- or 24-hour format, to the minute. It keeps Microsoft's column type, so migration maps them as they are. It writes 1 January 2000 as the date, which is never shown. The columns are time zone independent: the control reads the stored clock time from the value's UTC fields and gives it back in local fields, which is how the platform saves it (tested 2 December 2026).

## How it's built

- Plugins and Custom APIs: `src/plugins/OpenFieldService.Plugins` (Logic/Agreements.cs, Logic/Recurrence.cs), registered by `scripts/plugins`.
- The recurrence editor: `src/controls/AgreementRecurrence`. The time-only fields: `src/controls/TimeOnly`, placed by `FIELD_CONTROLS` in `scripts/ui/forms.mjs`.
- The clock: the cloud flow and its connection reference in the solution.
- Scenario tests call Process Agreements and Generate Agreement Work Order directly, so they don't wait for the clock.
