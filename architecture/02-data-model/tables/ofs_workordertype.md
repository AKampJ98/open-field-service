# Work Order Type

**Approved · project owner · 23 November 2026.**

## A. General information

Schema name `ofs_WorkOrderType`, logical name `ofs_workordertype`. Dispatchers classify each order with an administrator-maintained type. One type can support jobs both with and without an account. The core app uses its own configuration table. The migration destination is `msdyn_workordertype`. [Microsoft configuration guide](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order-types)

The dispatcher selects the customer on the individual [Work Order](ofs_workorder.md) through its service account lookup to standard Account. The only account-related field on this configuration table is a Yes/No setting.

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Work order type ID | ofs_workordertypeid | GUID, primary key | Yes | Generated | — | msdyn_workordertypeid | Cross-reference | Match configuration once per source environment. |
| Name | ofs_name | Text, 100 characters | Yes | None | — | msdyn_name | Map | A rename preserves existing order links. |
| Require service account | ofs_requireserviceaccount | Yes/No | Yes | Yes (D14) | — | Work Order Type setting, target logical name unverified | Verify or configure manually | Administrator chooses the rule for this type. No permits either a populated or blank account. |
| Incident Required | ofs_incidentrequired | Yes/No | Yes | No | — | msdyn_incidentrequired | Map | Yes makes Primary Incident Type required on new work orders of this type and when the type changes (BL03.15). Added by the project owner on 1 December 2026. |
| State / status reason | statecode / statuscode | Standard State / Status Reason | Yes | Active | — | statecode / statuscode | Map | Retired types stay visible on historical orders. |

Organization ownership for shared reference data, accepted by the project owner on 23 November 2026 as a deliberate difference from Microsoft's user/team ownership. Dispatchers read active types, designated configuration administrators create or change them. Microsoft's target is user/team owned, so assigning a valid target owner is part of migration. [Microsoft entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workordertype)

## C. Relationships

One type classifies zero to many work orders. Every order has exactly one type through `ofs_workordertypeid` on Work Order. The destination uses `msdyn_workordertype` on Work Order. Restrict deletion while any order references the type. Retiring a type removes it from new selections and preserves the existing references.

## D. Choices and status values

Require service account has two values. Yes makes a populated account mandatory at intake. No permits a genuine account-free job and also permits selecting an account. Active and Inactive govern selection of the type. Neither a work order's status nor the type's label determines its account policy.

## E. Business logic dependencies

Built in [BL01](../../03-business-logic/bl01-work-order-intake.md). The work order form requires the account when the type requires one (BL01.2). Tightening a type doesn't affect existing orders: they keep their blank account and can still be saved (BL01.5). The check runs in the apps only, so imports and integrations must send a valid type and account themselves (BL01.3 was dropped on 25 November 2026). Deactivating a type lets existing orders finish.

Incident Required is built in [BL03](../../03-business-logic/bl03-incidents-and-templates.md): the work order form requires Primary Incident Type for such types, on new work orders and when the type changes (BL03.15), as Require Service Account does. An incident type's Default Work Order Type fills an empty Work Order Type (BL03.14), and that type's settings then apply.

## F. Design and migration decisions

Work Order Type is separate from an incident template. The MVP needs classification and account policy. Incident Required was added by the project owner on 1 December 2026 and maps directly to `msdyn_incidentrequired`. Price lists and taxation require separate feature decisions. Microsoft's maker guide documents the account switch. Its public table reference reviewed on 22 November 2026 lists other type settings but does not identify that switch's logical column name. Match or create each type in the destination, confirm its setting in the installed version, and record the mapping before importing jobs. If the destination lacks the setting, flag affected rows for review. Preserve blank accounts. [Configuration behavior](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-service-account-requirements-work-orders) · [Published metadata](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workordertype)

## G. Open questions

None. New types start at Yes (D14). **Closed 27 November 2026:** tightening a type doesn't affect open orders. They keep their blank account and can still be saved (BL01.5). [Decision D05](../../00-project-scope/decision-log.md)
