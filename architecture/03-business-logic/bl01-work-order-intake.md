# BL01 · Work order intake and validation

**Purpose.** Every work order has a type and the right customer context from the moment it is saved.

**Accepted by the project owner on 25 November 2026.** Required checks run in the apps only, Work Order Summary is optional as in Field Service, and BL01.3 was dropped.

## Field Service behavior

- Required on a work order: service account (unless the type allows none), work order type, system status, price list, and taxable when taxes are on. [Create a work order](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order)
- The work order type decides whether a service account is required. [Service account requirement](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-service-account-requirements-work-orders)
- The service account supplies defaults: service address, billing account, price list, tax settings, territory and instructions. (Create a work order)
- Work order numbers come from auto-numbering with a prefix and a sequence, for example WO- plus six digits. [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings)
- A new work order starts as Unscheduled, and saving it creates its resource requirement. [Status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status) · [Architecture](https://learn.microsoft.com/en-us/dynamics365/field-service/field-service-architecture)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL01.1 | Work order created | Work Order Type is required. Work Order Summary is optional, as in Field Service. System Status starts as Unscheduled. Work Order Number comes from an autonumber column whose prefix the administrator can change. | **Config:** Business required on Work Order Type, a default value on System Status, and an autonumber column. |
| BL01.2 | Type requires a service account | Service Account is required. With an account-optional type it may be blank or filled (D05). | **Form script** on the work order form: on a new work order and whenever the type changes, it reads the type's Require Service Account setting and makes Service Account required or optional. Works offline, because Work Order Type is in the offline profile. |
| BL01.4 | New work order or type changed | Only active types can be chosen. Existing orders keep a retired type. | **Lookup view:** the standard lookup shows active rows only. Nothing to build. |
| BL01.5 | Administrator changes a type to require an account | Existing orders keep their blank account and can still be saved. | **Form script** (BL01.2): it sets the requirement only on new work orders and when the type changes. |
| BL01.6 | Service account or functional location selected | Fill the service address and coordinates ([BL02](bl02-service-address.md)). The Service Territory follows the postal code or the account ([BL18.2](bl18-territories.md), D44). No other account defaults: price list, billing account, tax and instructions are not in the first version (D13). | See BL02 and BL18. |
| BL01.7 | Work order saved for the first time | Create the primary requirement ([BL04](bl04-resource-requirement.md)). If a primary incident type is set, create the primary incident ([BL03](bl03-incidents-and-templates.md)). | **Plugin** on the work order, during the save, so the requirement exists straight away. A work order created offline gets it when the device syncs. |
| BL01.8 | Priority set or changed | Copy it to the primary requirement (BL04.2). | **Plugin** on the work order. |

BL01.3, which checked type and account together on the server, was dropped on 25 November 2026. The number is not reused. Required checks run in the apps only, so imports and integrations must send a valid type and account themselves.

## Differences from Field Service

No price list or taxable (D13). Territory comes from the postal code or the account (BL18, D44). The Billing Account is on the work order for the invoice basis, and empty means the service account (D35). Field Service requires a price list and taxable flag, so migration supplies defaults. Field Service also checks its required columns on the server.

## Open questions

None.
