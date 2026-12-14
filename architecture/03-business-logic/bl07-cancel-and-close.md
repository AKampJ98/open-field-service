# BL07 · Completing, canceling and reopening a work order

**Purpose.** How a work order reaches Completed or Canceled, and how it opens again. Decided by the project owner on 24 November 2026 (D34).

## Field Service behavior

- "The related work order system status changes to Completed when all related bookings are completed or canceled." A booking status can be set not to complete the work order. [Status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status)
- "Work orders and bookings have independent lifecycles. A booking's state influences the work order's status." (Status)
- Closed By and Closed On are set when a work order is posted or canceled. Posting can generate invoices and actuals. (Status)
- Deactivating a work order does not deactivate its child records. (Status)
- Microsoft does not document what happens to bookings when someone sets the work order's System Status by hand.

## Through the bookings

[BL06](bl06-work-order-status.md) already does this, as in Field Service:

- A work order becomes Completed when all its bookings are completed or canceled. A Follow-up required booking does not complete it (D10).
- If a booking on a Completed work order is set back to Scheduled or In Progress, or a new booking is added, the work order reopens to In Progress or Scheduled.

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL07.1 | Dispatcher or administrator sets System Status to Canceled | Blocked while any booking is in progress. Otherwise its Scheduled bookings get the Default Booking Canceled Status from [Booking Setup Metadata](../02-data-model/tables/ofs_bookingsetupmetadata.md) (D31). **Accepted 24 November 2026.** | **Plugin** on the work order, before the save: blocks the change with a message while a booking is in progress, then cancels the Scheduled bookings. |
| BL07.2 | Work order canceled | Set Closed By and Closed On. Optionally add the reason as a timeline note (D24). The requirement becomes Canceled (BL04.6). | **Plugin** on the work order. The reason is a note the user adds on the timeline: nothing to build. |
| BL07.3 | Booking changes on a canceled work order | The work order stays Canceled. | **Plugin** on the booking: the BL06 step skips canceled work orders. |
| BL07.4 | Dispatcher or administrator sets System Status to Completed by hand, for example for a job resolved by phone | Every booking that is not yet completed or canceled gets the Default Booking Completed Status (D31). That column is not in Field Service. The project owner approved it (D21). Actual times are not filled in (D16). Completed On is set to now. The requirement becomes Completed (BL04.10). As all bookings are now completed or canceled, BL06 keeps the work order Completed. **Accepted 24 November 2026.** | **Plugin** on the work order. |
| BL07.5 | Dispatcher or administrator reopens a Completed or Canceled work order | Set System Status to Unscheduled and clear Closed By and Closed On. The requirement goes back to Active (BL04.7), so the job is back on the board. The status is recalculated at the next booking change (BL06). **Accepted 24 November 2026.** Changed the same day so that a job whose bookings are all completed does not complete again straight away. | **Plugin** on the work order. |
| BL07.6 | Posting | A dispatcher or administrator posts a Completed work order, which creates its invoice basis and stays Posted. **Changed 27 November 2026 (D35).** | **Plugin** on the work order ([BL14](bl14-invoice-basis.md)). |
| BL07.7 | Work order deactivated | Child records are not deactivated, as in Field Service. | Nothing to build: deactivation doesn't cascade by default. |

## Differences from Field Service

BL07.4 completes the open bookings when a work order is completed by hand. Microsoft does not document this, and the project owner chose it (D34). Posted creates an invoice basis for the ERP, not an invoice ([BL14](bl14-invoice-basis.md), D35).

## Open questions

None.
