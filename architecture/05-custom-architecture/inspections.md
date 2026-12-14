# Inspections: format, designer, checklist, PDF and analysis

The rules are in [BL17](../03-business-logic/bl17-inspections.md) and the decision in D42. This page describes the parts that are built as code: the template format, the designer, the checklist, the PDF and the analysis rows.

## The template format

Templates are **SurveyJS JSON**, the format Field Service stores in its inspection tables (confirmed by the project owner, 3 December 2026). The same JSON is stored in the template's Survey Definition, copied to each version's JSON Content, read by the checklist and exported and imported as files.

```json
{
  "title": "Lift safety check",
  "pages": [
    {
      "name": "doors",
      "title": "Doors",
      "elements": [
        { "type": "radiogroup", "name": "doors_close", "title": "Do the doors close properly?", "isRequired": true, "choices": ["Yes", "No"] },
        { "type": "comment", "name": "doors_fault", "title": "Describe the fault", "visibleIf": "{doors_close} = 'No'" },
        { "type": "text", "inputType": "number", "name": "door_force", "title": "Closing force (N)", "min": 0, "max": 500 }
      ]
    }
  ]
}
```

- The top level has `title`, `description` and `pages`. Each page has a `name`, a `title`, an optional `description` and `visibleIf`, and its questions in `elements`.
- Each question has a `type` and a `name`, unique in the template, which the answers use as their key, and usually a `title`, `description`, `isRequired` and rules (`visibleIf`, `requiredIf`, `enableIf`).
- Properties the designer doesn't edit are kept as they are. Field Service adds a few properties of its own at the top level, such as whether question numbers are shown and the language as a Windows language code. They stay in the JSON, so a template can go back to Field Service.

### Question types

| SurveyJS type | In the designer | Question Type (analysis) | Answer in the JSON | Edited in the designer |
| --- | --- | --- | --- | --- |
| `text` | Text | Text | `"OK"` | Placeholder |
| `text` with `"inputType": "number"` | Number | Number | `4.2` | Minimum, Maximum |
| `text` with `"inputType": "date"` | Date | Date | `"2026-12-03"` | |
| `text` with `"inputType": "datetime-local"` | Date and time | Date and time | `"2026-12-03T14:30"` | |
| `text` with `"inputType": "time"` | Time | Time | `"14:30"` | |
| `comment` | Multiline text | Multiline Text | `"Text\nover lines"` | Rows |
| `radiogroup` | Choice | Choice | `"No"` | Choices |
| `dropdown` | Drop-down | Drop-down | `"Fryer"` | Choices |
| `checkbox` | Multiple choice | Multiple Choice | `["Oil", "Filter"]` | Choices |
| `file` | Photo or file | File Upload | `[{ "name": "door.jpg", "type": "image/jpeg", "content": "<attachment id>" }]` | Several files, Photos only |
| `matrixdynamic` | Repeating table | Its columns' types | `[{ "machine": "Fryer", "ok": ["OK"] }, …]` | Columns, Minimum and Maximum rows, Rows to start with, Add row text, Remove row text, Layout (table or list) |

- Choices are written as texts (`"Yes"`) or as value and text (`{ "value": "1", "text": "1 – New" }`). The answer stores the value; the PDF and the analysis rows show the text.
- A repeating table (`matrixdynamic`) has `columns`, each with a `name`, a `title`, a `cellType` (`text` with an optional `inputType`, `comment`, `radiogroup`, `dropdown` or `checkbox`), `isRequired`, `choices` and rules. The technician adds a row for each item, for example one per machine. `"displayMode": "list"` shows each row as a block of fields instead of a wide table, which suits phones.
- Other SurveyJS types (for example `boolean`, `rating`, `ranking`, `panel`, `paneldynamic`, `matrix`, `matrixdropdown`, `html`, `signaturepad`, `expression`) and Field Service's lookup question are not supported. Import and Publish refuse them and name the question.

### Rules

Rules are SurveyJS expressions on questions, pages and table columns: `visibleIf` shows the element only when the expression is true, `requiredIf` makes it required, `enableIf` makes it editable. Examples: `{doors_close} = 'No'`, `{pressure} > 6`, `{parts} contains 'Filter'`, `{notes} notempty`, `{a} = 'Yes' and {b} = 'No'`. In a table column, `{row.column}` is the same row's cell. The designer builds one condition for "Shown when" and takes any expression as text. An answer to a question that a rule hides is cleared as soon as the rule hides it, so hidden answers never reach the PDF or the analysis rows.

### Answers

The response's JSON is SurveyJS's data: question name → answer, as in the table above. A file answer refers to an [Inspection Attachment](../02-data-model/tables/ofs_inspectionattachment.md) row whose note holds the file. Field Service doesn't document how it stores file answers, so check a few file answers after migrating.

## The designer

A PCF control on the inspection template form, bound to Survey Definition and Status (and reading Name and Version), for administrators in the back office.

```
Questions | Preview | JSON                         Draft · version 2 is published     [Import] [Export] [Publish]
┌ Pages ───────────────┐ ┌ 1. Doors ─────────────────────────────────────┐ ┌ Question ───────────────────────┐
│ 1. Doors      ↑ ↓ ⧉ 🗑 │ │ 1  Do the doors close properly?  Choice   *    │ │ Type      [ Choice ▾ ]          │
│ 2. Machine room       │ │ 2  Describe the fault       Multiline text  ⚑  │ │ Question  [ Do the doors close… ]│
│ [+ Page]             │ │ 3  Closing force (N)            Number         │ │ Name      [ doors_close ]        │
└──────────────────────┘ │ [+ Question ▾]                                 │ │ Help text [ … ]                  │
                         └────────────────────────────────────────────────┘ │ [x] Required                     │
                                                                            │ Choices   Yes ×  No ×  [+]        │
                                                                            │ Shown when [ always ▾ ]          │
                                                                            └──────────────────────────────────┘
```

- **Questions** lists the pages on the left, with *Template title and description* above them, and the selected page's questions in the middle; the selected page's or question's properties are on the right. Pages and questions are added, moved up and down, copied and deleted. A new question gets a name made from its text, which can be changed; the designer keeps names unique. ⚑ marks a question with a rule.
- **Properties:** type, question, name, help text, required, and what the type needs (choices, minimum and maximum, rows, several files and photos only, the columns of a repeating table, each edited like a question). **Shown when** builds one condition: another question, *is*, *is not*, *contains*, *is answered* or *is empty*, and a value from that question's choices. Any other expression is shown as text and can be edited as text.
- **Preview** shows the checklist as technicians see it, with its rules working. Nothing in the preview is saved.
- **JSON** shows the template's JSON. Editing it and selecting Apply replaces the template after the checks (BL17.11).
- **Import** and **Export** read and write .json files (BL17.11).
- **Publish** runs the checks of BL17.2 and the rules' expressions, then sets Status to Published; saving the form publishes. **Revise** sets it back to Draft. While Published, everything is read-only, and Export and Preview still work.
- The designer writes the JSON to the form as you edit, so the form's Save and unsaved-changes warning work as usual.

## The checklist

A PCF control on the work order service task form's **Inspection** tab, bound to Inspection Response, built on the **SurveyJS Form Library**. The tab, with the task's Result, is shown when the task has an inspection, and the form opens on it (BL17.4). It works in both apps, on phones and offline.

```
Lift safety check · version 2                                In progress · saved 14:02
┌──────────────────────────────────────────────────────────────────────────┐
│ Doors                                                                    │
│ 1. Do the doors close properly? *        (•) Yes   ( ) No                │
│ 2. Closing force (N)                     [ 180            ]              │
│                                                        [Previous] [Next] │
└──────────────────────────────────────────────────────────────────────────┘
[Complete inspection]                                         [Download PDF]
```

- **Loading:** the control reads the task, its version's JSON and its response's JSON through the PCF web API, which also works offline. A task without a version (created offline, not synced yet) uses the template's default version and saves it on the task.
- **Saving:** the first answer creates the Inspection Response and links it to the task through the web API, so the task form doesn't become unsaved. Answers are saved 1.5 seconds after a change and when the form is left.
- **Files:** a file question opens the phone's camera or files. A photo larger than 1,600 pixels is scaled down to that, as JPEG, before it is stored. Each file becomes an Inspection Attachment with the file as its note; the answer refers to the attachment.
- **Language:** the checklist's own words (Next, Previous, Add row, Required) follow the user's Dataverse language when SurveyJS has it; the questions are as the template writes them.
- **Complete inspection** checks every page (BL17.7), then sets the response to Submitted, puts 100 in the task's % Complete (bound to the control, so the form shows it at once and saves it with the Result; a plugin sets it on the server too), saves the PDF on the work order and turns read-only. **Edit answers** and **Save corrections** follow BL17.8. Edits after completion are saved only with Save corrections, never as you type, so the analysis rows aren't rewritten for every key press.
- Read-only when the form is read-only for the user or the task is inactive.

## The PDF

Made in the checklist with **pdf-lib**, so it needs no server, flow or licence and works offline (BL17.9).

- A4 pages with a header block (template and version, work order, service account, address, asset, task, technician, date, Result when set), then each page's title and each question shown to the technician with its answer, or "Not answered". A page's title is never left alone at the bottom of a page. A repeating table shows its number of rows and each row as a numbered block of its filled columns. Photos are drawn at up to the page width and 300 points high; other files are listed by name.
- Text uses the PDF standard font Helvetica, which covers Western European languages, including æ, ø and å. Characters it lacks are shown as "?".
- Saved as a note on the work order, with the file name *work order number - task name.pdf*, so it shows on the timeline in both apps and travels with the work order.

## Analysis and reporting

The plugin of BL17.10 turns each submitted response into [Inspection Question Responses](../02-data-model/tables/ofs_questionresponse.md): ordinary rows with the question, the answer as text, number and date, and the work order, task, asset, service account, resource and date. The app ships the building blocks, not a report: the project owner decided on 3 December 2026 that the data isn't presented by default, but each company can set up what it wants.

- In the back office, **Settings › Inspections** has **Inspections** (the work order service tasks that have an inspection, with their Result: view *Inspections*) and **Inspection Templates**. The site map can't name a view for a table, so the Inspections item links to the list with that view.
- Views on the answer rows: *Active Inspection Question Responses* and *Inspection Answers Last 30 Days*. The answer rows have no item in the navigation; they open from a response's Answers tab, Advanced find, Excel or Power BI.
- Charts: *Answers by Response*, *Answers by Question and Response* (a stacked bar per question) and *Average Number Value by Question* on the answers, and *Inspection Results* (Pass, Fail, Partial Success, NA) on work order service tasks. They show beside the lists (Show chart), and an administrator can put them on a dashboard of the company's own and add it to the app ([administrator guide](../../docs/administrator-guide.md), section 8).
- Examples of KPIs: the share of "No" per question and per customer, a reading such as pressure over time per asset (Number Value by Submitted On), inspections completed per week, and pass rate per template (Result on the tasks).

## Third-party code

The two controls are the first to contain third-party code, under MIT and similar permissive licences that are compatible with Apache 2.0 (D39). The versions are pinned in each control's `package.json`, and their notices are in [THIRD-PARTY-NOTICES.md](../../THIRD-PARTY-NOTICES.md), which `NOTICE` refers to.

| Package | Version | Licence | Used for |
| --- | --- | --- | --- |
| survey-core | 3.3.0 | MIT (contains Signature Pad, MIT) | The checklist's model, rules and checks, and the designer's preview and checks |
| survey-js-ui | 3.3.0 | MIT (contains Preact, MIT) | Drawing the checklist |
| pdf-lib | 1.17.1 | MIT (with pako, MIT and Zlib; @pdf-lib/standard-fonts, MIT; @pdf-lib/upng, MIT; tslib, 0BSD) | The PDF |

The bundles are 2.85 MB (checklist) and 2.32 MB (designer), well within Dataverse's web resource limit. SurveyJS's designer (Survey Creator), PDF generator and dashboard are commercial products and are not used.

## How it's built

- Designer: `src/controls/InspectionDesigner`. Checklist and PDF: `src/controls/Inspection`. Shared, tested code (checks, question list, answer texts): `src/controls/shared/inspection.ts`.
- Plugins: `src/plugins/OpenFieldService.Plugins` (Logic/Inspections.cs, Logic/InspectionTemplate.cs with the same checks as the designer, and Common/Json.cs), registered by `scripts/plugins`. Scenario tests: `inspections` in `scripts/tests/scenarios.mjs`.
- Views, charts and the Settings › Inspections group: `scripts/ui` (`views.mjs`, `deploy-charts.mjs`, `apps.mjs`).
- The administrator's guide to the format, for people and AI tools: [docs/inspection-templates.md](../../docs/inspection-templates.md).
