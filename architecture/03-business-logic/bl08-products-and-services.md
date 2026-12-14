# BL08 · Work order products and services

**Purpose.** The job records which parts and services were planned and which were actually used, with optional prices for the invoice basis (D35).

**Accepted by the project owner on 25 November 2026.** No check when a line is set to Used, lines stay editable after the job is completed, and BL08.7 was dropped. BL08.12, scanning a product, was accepted and built on 4 December 2026 (D43). BL08.13, the technician's list of lines, was accepted and built on 10 December 2026 (D49), and Scan moved into it.

## Field Service behavior

- A new work order product or service has Line Status Estimated. When the technician actually uses it, they change it to Used. [Products and services](https://learn.microsoft.com/en-us/dynamics365/field-service/create-product-or-service)
- A product needs a Field Service Product Type before it can be added to a work order. Only Service products can be added as services. Product bundles are not supported. (Products and services)
- For a used service the technician enters the duration and the duration to bill. (Products and services)
- In the mobile app, a technician can scan a barcode to add a product to the work order, through Field Service's own subgrid control. Field Service also has a separate UPC Code column on the product. [Barcode scanning](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/scan-barcode)
- Settings cover allocating estimated products, converting used products to customer assets on completion, pricing and invoicing. [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings) · [Assets](https://learn.microsoft.com/en-us/dynamics365/field-service/assets)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL08.1 | Product chosen on a Work Order Product | The product must be active with Field Service Product Type Inventory or Non-Inventory. | **Lookup view:** a product view with that filter, set as the lookup's only view. Imports are not checked. |
| BL08.2 | Service chosen on a Work Order Service | The product must be active with Field Service Product Type Service. | **Lookup view:** the same, filtered on Service. |
| BL08.3 | Product or service chosen | Unit defaults to the product's default unit and must belong to the product's unit group. **Accepted 24 November 2026.** | **Form script** on the work order product and service forms, main and quick create (quick create since 10 December 2026): sets the unit and filters the unit lookup to the product's unit group. "Filter by related rows" can't reach a table two steps away. Works offline. |
| BL08.4 | Quantity entered | Decimal places are limited by the product's Decimals Supported. | **Form script** (same script), and the Work Order Lines control's quantity (D49). |
| BL08.5 | New line | Line Status = Estimated, except for lines added through the Work Order Lines control, which are Used (BL08.13). Customer Asset defaults from the line's incident. | **Config:** default value on Line Status. **Form script** (same script) copies the incident's asset when the incident is chosen. A column default can only be a fixed value, so it can't copy the asset. Lines copied from an incident type get it from the template copy (BL03.5). |
| BL08.6 | Line created from the booking form | Booking is filled with that visit. **Changed 25 November 2026:** no quantity or duration check when a line is set to Used. | Platform: creating a row from a subgrid fills in the parent lookup. Nothing to build. |
| BL08.8 | Always | No price lists and no cost, tax, allocation or inventory calculation (D13, D35). No customer asset is created from a product. | Nothing to build. |
| BL08.9 | Product or service chosen | Unit Amount = the product's List Price, or empty when it has none. It can be changed, for example for an agreed price. **Added 27 November 2026 (D35).** | **Form script** (same script). Works offline. Price lists, if added later, change only where this default comes from. |
| BL08.10 | Unit Amount, quantity or Discount % changes | Total Amount = Unit Amount × quantity to bill × (1 − Discount % / 100). For services the quantity is Duration To Bill (or Duration) in hours. **Added 27 November 2026.** Empty when there is no Unit Amount. | **Config:** Power Fx formula column of type Decimal (formula columns can't return currency). Offline it updates when the device syncs. |
| BL08.11 | Quantity To Bill or Duration To Bill left empty | Billed as Quantity or Duration. 0 bills nothing, for example under warranty. **Added 27 November 2026.** | Nothing to build: the invoice plugin reads it ([BL14.3](bl14-invoice-basis.md)). |
| BL08.12 | **Scan** on the work order's products, on phones and tablets | The camera opens. The scanned value is looked up as an active product's Product ID, with the BL08.1 filter. Found: the product is added as a line at once: Used, Quantity 1, with its unit and price (BL08.3, BL08.9), and from the booking form also the booking (BL08.6). Not found: a message gives the scanned value, and nothing is created. **Added 4 December 2026 (D43). Changed 10 December 2026 (D49):** a button in the Work Order Lines control that adds the line, where it was a command that opened a new line to save. | **Code component** (Work Order Lines, BL08.13). Works offline, because products are in the offline profile. |
| BL08.13 | Technician works on the lines of a booking or work order | A list instead of the subgrid: a tick sets Line Status to Used or back to Estimated, products have − / + for Quantity and show their Warehouse (D50), services have − / + for their duration in half hours (or typed): the Estimate Duration while the line is Estimated, the Duration once it is Used, with the estimate shown beside it; a service set to Used without a Duration gets its Estimate Duration (the column's default). One column chosen on the form can be edited on every row, + Add picks several products or services at once and adds them as Used with unit and price, and tapping a line opens it in a dialog. No Complete all / Use all. **Added 10 December 2026 (D49); service durations added the same day.** | **Code component** Work Order Lines on the booking's Tasks, Products and Services tab and the Technician work order form ([design](../05-custom-architecture/work-order-lines.md)). Works offline. |
| BL08.14 | A work order product is created with a Booking and no Warehouse | It gets the booked resource's default Warehouse. A warehouse chosen on the line is kept, and a resource without one leaves it empty. Only on create: changing the resource's warehouse or the line's booking later changes nothing. **Added 13 December 2026 (D50), approved by the project owner:** Field Service documents no such default. | **Plugin** WorkOrderProductWarehouse, before create, so every writer gets it: the Work Order Lines control, Scan, forms and imports. Offline, the line gets it when the device syncs. |

BL08.7, which made lines read-only after the job was completed or canceled, was dropped on 25 November 2026. The number is not reused.

## Differences from Field Service

No price lists, allocation, inventory or conversion to customer asset. A line added on a booking gets the booked resource's default warehouse (BL08.14), which Microsoft doesn't document; Open Field Service keeps no stock in the warehouse (D50). Prices are optional and come only from the product's List Price or are typed in (D35). Scanning matches Product ID only: no UPC Code column (D43).

## Open questions

None.
