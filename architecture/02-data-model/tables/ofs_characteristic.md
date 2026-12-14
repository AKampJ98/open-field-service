# Characteristic

**Design accepted (D36) · project owner · 27 November 2026.**

## A. General information

A skill or certification a resource can have and a job can need, such as Heat pump servicing or Gas safety certificate. Microsoft describes characteristics as "skills or attributes that resources possess". Schema name `ofs_Characteristic`, logical name `ofs_characteristic`, user/team owned as in Microsoft's table, mirroring `characteristic` (D22). Configuration, maintained by administrators. [Base reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/characteristic) · [Set up characteristics](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-characteristics)

A characteristic is not a [resource category](ofs_bookableresourcecategory.md). A category is a role or job title, such as Electrician, and groups resources. A characteristic is a skill or certification, and incident types say which ones a job needs (D36).

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Characteristic | ofs_characteristicid | GUID | Yes | Generated | — | characteristicid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | name | Map | For example Heat pump servicing. |
| Characteristic Type | ofs_characteristictype | Choice | Yes | Skill | — | characteristictype | Map by label | Skill or Certification. |
| Description | ofs_description | Text, 100 | Optional | None | — | description | Map | |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Retire a characteristic by deactivating it. |

Field Service columns not included: transactioncurrencyid. Ratings are not included (D36), so there is no Rating Model or Rating Value. Field Service's supporting information for certifications, such as an ID and expiry date, is not included.

## C. Relationships

- A characteristic can be given to many resources through [Bookable Resource Characteristic](ofs_bookableresourcecharacteristic.md).
- Many incident types can need it through [Incident Type Characteristic](ofs_incidenttypecharacteristic.md).
- Many requirements can need it through [Requirement Characteristic](ofs_requirementcharacteristic.md).
- Deletion is restricted while it is in use, as for a requirement characteristic in Field Service. Deactivate it instead.

## D. Choices and status values

Characteristic Type labels follow Field Service: Skill and Certification. Numeric values come from the project publisher's prefix (D20). Migration maps by label to Microsoft's 1 and 2. Both types behave the same here. The type only describes the characteristic.

No seeded records: each organization creates its own.

## E. Business logic dependencies

- Copied from incident types to requirements when an incident is added ([BL03](../../03-business-logic/bl03-incidents-and-templates.md), BL03.5).
- The schedule board's Find availability and characteristic filter use it ([BL15](../../03-business-logic/bl15-schedule-board.md), BL15.11–BL15.12).

## F. Design decisions

Follows Field Service (D17, D22). Ratings are optional in Field Service, and with no rating "all rating levels are acceptable if the resource has the matching characteristic", so leaving them out keeps Field Service's behaviour for unrated characteristics. They can be added later. **Migration:** match characteristics by name and type before importing resource, incident type and requirement characteristics.

## G. Open questions

None.
