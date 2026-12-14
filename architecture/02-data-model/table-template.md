# [Table display name]

## A. General information

Record display name, proposed schema and logical names, purpose, feature area, standard/custom origin, corresponding Field Service table, priority, reviewer and approval date.

## B. Field definitions

| Display name | Logical name | Data type | Required | Default value | Lookup target | Microsoft FS equivalent | Migration requirement | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Label] | [Logical name] | [Type and precision/length] | [When required] | [Default or none] | [Target or none] | [Verified column or gap] | [Transfer, transform, omit or recreate] | [Behavior and source] |

Include the primary key, primary name, ownership and relevant system columns. For date/time columns document behavior and time zone semantics. Distinguish schema name from logical name where they differ.

## C. Relationships

Record both ends, cardinality, lookup, optionality, delete/reassignment behavior, purpose and destination equivalent.

## D. Choices and status values

Record labels, stable codes, meanings, valid transitions and mapped destination values.

## E. Business logic dependencies

Link the rule for each validation, calculation, default or side effect and identify which writers it applies to.

## F. Design decisions

Explain inclusions, exclusions, simplifications, ownership, access and migration impact. Link the decision and dated Microsoft evidence.

## G. Open questions

List unresolved questions, decision owners and evidence needed before approval.
