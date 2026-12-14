# Project scope and review process

Open Field Service started from a brief that set the objective, the exclusions, the documentation template, the workflow and the criteria for completing each phase. A scope review then picked out the decisions that affect usability, cost and portability. Both stay with the maintainers; the decisions they led to are in the [decision log](decision-log.md).

## Working principles

- Establish the scope of each feature, then review its tables individually.
- Follow standard Dynamics 365 Field Service behavior, terminology and data structure by default (D17). Deviate only where licensing, the brief or a recorded decision requires it, and record the reason.
- Run the core app on Power Apps Premium alone, with no Dynamics 365 Customer Engagement or Field Service licence (D01).
- Prefer a standard form or table when the target environment includes it, the workflow fits, and the intended users have the required rights.
- Give customer history, completed work and recorded labor higher migration priority than presentation settings or reusable calendar rules.
- Keep proposed names, feature priorities and architecture decisions reviewable. Approval requires a named reviewer, date and rationale.

## How to review a feature

1. Select one functional area from the [feature register](../01-feature-analysis/README.md). Record the user, trigger, successful outcome and a failure case.
2. Read the relevant Microsoft feature and entity references. Record the source and distinguish observed product behavior from the proposed design.
3. Draft one table specification at a time. Record related rules, component dependencies and migration implications in that submission. Use the [table template](../02-data-model/table-template.md) for field-level review.
4. Record decisions and open questions. Cross-check ownership, licensing and what happens on a repeated request or reassignment.
5. A reviewer approves, requests changes, defers or excludes the proposal. Update the [decision log](decision-log.md), inventory and affected specifications together.

Phase 1 was signed off against section 7 of the brief on 28 November 2026. See the [decision log](decision-log.md).
