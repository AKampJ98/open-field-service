# BL12 · Customer asset hierarchy

**Purpose.** Keep the Top-Level Asset field right, as Field Service does. Everything else about assets and locations uses standard configuration or is not built (project owner, 24 November 2026).

## Field Service behavior

- The Parent Asset field is set by hand to the asset's direct parent. [Assets](https://learn.microsoft.com/en-us/dynamics365/field-service/assets)
- Field Service sets Top-Level Asset automatically to the top parent of the hierarchy. [Customer asset hierarchies, Microsoft training](https://learn.microsoft.com/en-us/training/modules/customer-assets/4-hierarchy)
- By default, the work order's asset lookup shows only assets of the work order's service account. The "Disable Customer Asset Validation" setting relaxes this. [Incident types](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-incident-types) · [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL12.1 | Parent Asset set or changed | Set Top-Level Asset to the root of the parent chain, for the asset and all its descendants, as Field Service does. If the chain loops back on itself, stop and leave Top-Level Asset as it is. **Accepted 24 November 2026.** | **Plugin** on the customer asset, when Parent Asset changes: sets Top-Level Asset and walks down the tree to update every descendant. |

No standard column type can do BL12.1. A rollup column only counts, sums, averages or takes the minimum or maximum of numbers and dates from child rows. Calculated and formula columns cannot return a lookup either. So BL12.1 is built as a plugin, like all other server logic (25 November 2026). When Parent Asset changes, it copies the parent's Top-Level Asset, or the parent itself if it has none, then walks down the tree and updates every descendant. [Rollup columns](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/define-rollup-fields) · [Calculated columns](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/define-calculated-fields) · [Formula columns](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/formula-columns)

## Standard configuration instead of logic

**Asset lookup on the work order.** On the work order form, the Primary Incident Customer Asset lookup uses the standard "Filter by related rows" setting: work order Service Account to customer asset Account. It needs no plugin, business rule or script. [Lookup properties](https://learn.microsoft.com/en-us/power-apps/maker/model-driven-apps/form-designer-add-configure-lookup)

- Work order incidents, products, services and service tasks have no account column of their own, so this setting cannot reach the work order's account from them. Their asset lists are not filtered.
- Accepted as it is (project owner, 25 November 2026). With no service account, the list is expected to show all active assets. Offline, the device holds only the assets of the technician's own jobs, so the list stays short either way.

## Not built

- Loop checks on assets and functional locations. A loop can be saved, and nothing prevents it.
- Filtering functional locations by service account.
- A warning when an asset with open work orders moves.
- Blocking the retirement of an asset or location that still has children.

## Differences from Field Service

No asset check on incidents and lines, and no "Disable Customer Asset Validation" setting. Account eligibility across a location hierarchy is deferred (D15).

## Open questions

None.
