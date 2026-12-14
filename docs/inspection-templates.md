# Inspection templates: the format

This guide describes the JSON an inspection template is stored in, for administrators who build templates and for tools that write them, such as an AI assistant. A template made outside the app is brought in with **Import** in the designer, or pasted on its **JSON** tab, and checked before anything is replaced ([BL17.11](../architecture/03-business-logic/bl17-inspections.md)). **Export** writes the same format.

- The format is **SurveyJS JSON**, which Dynamics 365 Field Service also uses for its inspection templates. Open Field Service supports the subset below.
- A complete example: [inspection-template.example.json](inspection-template.example.json). A JSON Schema of the subset: [inspection-template.schema.json](inspection-template.schema.json).
- The design behind it: [Inspections](../architecture/05-custom-architecture/inspections.md).

## Shape

```json
{
  "title": "Lift safety check",
  "pages": [
    {
      "name": "doors",
      "title": "Doors",
      "elements": [
        { "type": "radiogroup", "name": "doors_close", "title": "Do the doors close properly?", "isRequired": true, "choices": ["Yes", "No"] }
      ]
    }
  ]
}
```

- `title` and `description` describe the checklist. The checklist's header and the PDF show the inspection template's own name.
- `pages` is a list of pages. Each page has a `name`, a `title`, an optional `description`, an optional `visibleIf` rule, and its questions in `elements`. Technicians move between pages with Next and Previous.
- Every question has a `type` and a `name`. Names use letters, digits, `-` and `_`, and are unique in the template: the answers are stored under them, rules refer to them, and reports group by them. Keep a question's name when you revise a template, so its answers can be compared over time.
- `title` is the question as the technician reads it, `description` a help text under it. `isRequired: true` means the inspection can't be completed without it.
- Any other property is kept as it is, so templates exported from Field Service or written for SurveyJS keep their own settings.

## Question types

| What | JSON | Answer stored as |
| --- | --- | --- |
| Text | `{ "type": "text", "name": "serial", "title": "Serial number" }` | `"SN-1234"` |
| Number | `{ "type": "text", "inputType": "number", "name": "force", "title": "Closing force (N)", "min": 0, "max": 500 }` | `180` |
| Date | `{ "type": "text", "inputType": "date", "name": "next", "title": "Next service" }` | `"2027-01-15"` |
| Date and time | `{ "type": "text", "inputType": "datetime-local", "name": "tested_at", "title": "Tested at" }` | `"2026-12-03T14:30"` |
| Time | `{ "type": "text", "inputType": "time", "name": "start", "title": "Started" }` | `"14:30"` |
| Multiline text | `{ "type": "comment", "name": "notes", "title": "Notes", "rows": 3 }` | `"Text"` |
| Choice (one) | `{ "type": "radiogroup", "name": "ok", "title": "OK?", "choices": ["Yes", "No"] }` | `"No"` |
| Drop-down (one) | `{ "type": "dropdown", "name": "kind", "title": "Machine", "choices": ["Fryer", "Mixer"] }` | `"Fryer"` |
| Multiple choice | `{ "type": "checkbox", "name": "parts", "title": "Parts replaced", "choices": ["Oil", "Filter"] }` | `["Oil", "Filter"]` |
| Photo or file | `{ "type": "file", "name": "photo", "title": "Photo", "acceptedTypes": "image/*", "allowMultiple": true }` | A reference to the stored file |
| Repeating table | See below | `[{ "kind": "Fryer", "ok": ["OK"] }, …]` |

Choices are texts (`"Yes"`) or a value with a text (`{ "value": "3", "text": "3 – Worn" }`). The answer stores the value, the PDF and reports show the text. When every value is a number, such as a rating from 1 to 6, reports also get the number, so averages work.

Not supported: other SurveyJS types such as `boolean`, `rating`, `ranking`, `panel`, `paneldynamic`, `matrix`, `matrixdropdown`, `html`, `image`, `signaturepad`, `expression`, `tagbox` and `multipletext`, and Field Service's lookup question. A template that uses one is refused at import and publish, with the question named. Use `radiogroup` with Yes and No for a yes/no question.

## Repeating tables

A `matrixdynamic` question lets the technician add a row per item, such as one per machine or brake. Each column is a small question of its own.

```json
{
  "type": "matrixdynamic", "name": "brakes", "title": "Brakes",
  "displayMode": "list", "rowCount": 1, "maxRowCount": 4, "addRowText": "Add a brake",
  "columns": [
    { "name": "position", "title": "Position", "cellType": "dropdown", "choices": ["Left", "Right"], "isRequired": true },
    { "name": "ok", "title": "Brake OK", "cellType": "checkbox", "choices": ["OK"] },
    { "name": "gap", "title": "Gap (mm)", "cellType": "text", "inputType": "number" },
    { "name": "note", "title": "Note", "cellType": "comment", "visibleIf": "{row.ok} empty" }
  ]
}
```

- A column's `cellType` is `text` (with an `inputType` as above), `comment`, `radiogroup`, `dropdown` or `checkbox`. A column without one is a `dropdown`, or the table's own `cellType`. Photos can't be a column.
- `"displayMode": "list"` shows each row as a block of fields instead of a wide table, which suits phones. Without it SurveyJS chooses.
- `rowCount` is the number of rows to start with, `minRowCount` and `maxRowCount` the limits, `addRowText` and `removeRowText` the buttons' texts.
- Reports get one row per filled cell, with the table row's number.

## Rules

`visibleIf` shows a page, question or column only when its expression is true; `requiredIf` makes it required; `enableIf` makes it editable. Answers of a hidden question are cleared.

| Expression | Means |
| --- | --- |
| `{doors_close} = 'No'` | The answer is No. |
| `{doors_close} <> 'Yes'` | The answer is not Yes. |
| `{force} > 300` | A number above 300. |
| `{parts} contains 'Filter'` | Filter is one of the chosen parts. |
| `{notes} notempty` / `{notes} empty` | Answered / not answered. |
| `{a} = 'Yes' and ({b} = 'No' or {c} notempty)` | Combined with `and`, `or` and brackets. |
| `{row.ok} empty` | In a table column: another column of the same row. |

Rules refer to names, not titles. The designer edits one condition with lists and any other expression as text, and checks every expression and name at import and publish.

## Building a template with an AI tool

1. Give the tool this guide and the example, and describe the inspection, for example: *"Write an inspection template in this format for the yearly service of a commercial kitchen. One page per area. For every machine, a repeating table row with type, serial number, condition 1 to 6, and an OK checkbox and a note for each of these checks: … Use only the question types listed. Answer with the JSON only."*
2. Save the answer as a `.json` file, open a Draft inspection template, select **Import** and pick the file. Or paste the JSON on the **JSON** tab and select **Apply**.
3. If something is wrong, the designer lists the problems and imports nothing. Ask the tool to fix them, or fix them on the JSON tab.
4. Check the checklist on the **Preview** tab, change what's needed on the **Questions** tab, save, and **Publish**.

## From and to Field Service

Field Service stores templates in the same format and adds a few properties of its own at the top level, such as whether question numbers are shown and the language as a Windows language code. They are kept on import and written back on export. Lookup questions and scoring aren't supported here, so a Field Service template that uses lookup questions is refused at import until they are removed. Translated texts (`{ "default": "…", "da": "…" }`) are kept, and the checklist shows the user's language when the template has it, but the designer edits only the default text.
