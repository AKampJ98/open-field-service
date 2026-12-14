# Incident Type

**Approved · project owner · 23 November 2026.**

## A. General information

Classifies the issue a work order addresses and acts as a template (D11). Adding an incident type to a work order copies its products, services and service tasks to the job, and its characteristics to the requirement, as in Field Service. Schema name `ofs_IncidentType`, logical name `ofs_incidenttype`, mirroring `msdyn_incidenttype` (D22). Configuration priority: types are matched before work orders. [Microsoft incident types](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-incident-types) · [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_incidenttype)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Incident Type | ofs_incidenttypeid | GUID | Yes | Generated | — | msdyn_incidenttypeid | Cross-reference | Match once per source environment. |
| Name | ofs_name | Text, 100 | Yes | None | — | msdyn_name | Map | For example Pump failure or Annual inspection. |
| Description | ofs_description | Multiline text, 8,000 | Optional | None | — | msdyn_description | Map | Default incident description copied to the work order. |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | None | — | msdyn_estimatedduration | Map | Default estimate copied to each work order incident. |
| Default Work Order Type | ofs_defaultworkordertype | Lookup | Optional | None | ofs_workordertype | msdyn_defaultworkordertype | Map after types | Suggested type when the incident type is chosen first. |
| Copy Incident Items to Agreement | ofs_copyincidentitemstoagreement | Yes/No | Yes | No | — | msdyn_copyincidentitemstoagreement | Map | Only for agreements. Yes: when an incident of this type is added to an agreement, its products, services and service tasks are copied onto the agreement, so the agreement's scope doesn't change when the type does. No: each generated work order gets the type's current lines (BL16.4, D41). |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Retired types stay visible on historical incidents. |

Field Service columns not included: msdyn_suggestedduration, msdyn_resolutionrequiredonwocompletion, msdyn_trade, msdyn_lastcalculatedtime. Resolutions are not included. Characteristics are included without ratings (D36).

## C. Relationships

| Child | Purpose | Microsoft table |
| --- | --- | --- |
| [Incident Type Product](ofs_incidenttypeproduct.md) | Products the job normally uses | msdyn_incidenttypeproduct |
| [Incident Type Service](ofs_incidenttypeservice.md) | Services the job normally needs | msdyn_incidenttypeservice |
| [Incident Type Service Task](ofs_incidenttypeservicetask.md) | Tasks the technician must do | msdyn_incidenttypeservicetask |
| [Incident Type Characteristic](ofs_incidenttypecharacteristic.md) | Characteristics a resource needs for the job (D36) | msdyn_incidenttypecharacteristic |
| [Work Order Incident](ofs_workorderincident.md) | Incidents of this type on jobs | msdyn_workorderincident |

The type can also be the primary incident type on many work orders. Restrict deletion while referenced, as in Field Service.

## D. Choices and status values

Active and Inactive govern selection.

## E. Business logic dependencies

When an incident of this type is added to a work order, copy its description and estimated duration to the incident. Create a Work Order Product (Line Status Estimated), Work Order Service (Line Status Estimated) and Work Order Service Task for each template line, linked to the incident and its asset. Copy each characteristic to the incident's requirement (BL03.5). Changing the template later does not change existing work orders.

## F. Design and migration decisions

Follows the Field Service structure (D17, D22). Map types and their template lines before work orders, then the work orders' incidents and lines.

## G. Open questions

None. Removing an incident keeps its lines, as in Field Service ([BL03](../../03-business-logic/bl03-incidents-and-templates.md), BL03.9).
