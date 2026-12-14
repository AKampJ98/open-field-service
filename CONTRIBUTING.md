# Contributing to Open Field Service

Bug reports, questions, documentation fixes and pull requests are welcome. This page explains how the project decides what goes in, and how to build and test a change.

## Before you write code

Open Field Service follows standard Dynamics 365 Field Service by default ([D17](architecture/00-project-scope/decision-log.md)). It adds no table or column that Field Service lacks unless a recorded decision allows it (D21). So:

- **For a bug fix** with a clear cause, open a pull request straight away.
- **For anything that changes behaviour or the data model** (a new table, column, rule or screen), open an issue first. Say what Field Service does and what you'd like Open Field Service to do. Once it is agreed, it goes in the [decision log](architecture/00-project-scope/decision-log.md) and the specifications, and then into the code.

The documents in [`architecture/`](architecture) are the specification. A change in behaviour updates its business logic rule ([`03-business-logic`](architecture/03-business-logic/README.md)), and a change to a table updates its page in [`02-data-model/tables`](architecture/02-data-model/tables), in the same pull request as the code.

## What you need

- **A development environment of your own:** a Dataverse environment where you are System Administrator, with no Dynamics 365 apps. A [Power Apps Developer Plan](https://learn.microsoft.com/en-us/power-platform/developer/plan) environment works.
- **Power Platform CLI (`pac`)** 2.16 or later, with the **.NET 10 SDK** (pinned in [`global.json`](global.json)).
- **Azure CLI:** the build scripts get their sign-in token from it.
- **Node.js** 20 or later, for the build scripts and the PCF controls.

Everything builds on Windows, macOS and Linux. Only deploying the Package Deployer package (`pac package deploy`) needs Windows.

## Set up

1. Fork and clone the repository.
2. Sign in with `az login`.
3. Point the build scripts at your environment in `scripts/env.local.json`, which Git ignores:
   ```json
   { "url": "https://<your-org>.crm4.dynamics.com" }
   ```
   or set the `OFS_ENV_URL` environment variable instead.
4. Switch on *Allow publishing of canvas apps with code components* in your environment, as the [administrator guide](docs/administrator-guide.md) describes.
5. Build the app in your environment in one of two ways:
   - **From the definitions:** run the build scripts in the order in [`scripts/README.md`](scripts/README.md). Each script can be run again, and changes only what differs.
   - **From a release:** import the unmanaged `OpenFieldService.zip` from the [latest release](https://github.com/AKampJ98/open-field-service/releases/latest).

## Make a change

[`scripts/README.md`](scripts/README.md) has the details for each kind of change. In short:

| What you change | Where | Then |
| --- | --- | --- |
| Tables, columns, choices | `scripts/schema/` | `node schema/apply.mjs`, then `node schema/verify.mjs` |
| Forms, views, apps | `scripts/ui/` | the matching `deploy-*.mjs` script |
| Server-side rules | `src/plugins/` | raise `FileVersion` in the `.csproj`, build, then `node plugins/deploy-package.mjs` |
| Schedule board and other controls | `src/controls/` | raise the version in `ControlManifest.Input.xml`, then `pac pcf push --publisher-prefix ofs` |
| Form scripts | `src/webresources/` | `node webresources/deploy.mjs` |

When the change works in your environment, bring the solution source up to date with `pac solution sync --packagetype Both` in `src/solution`, and commit what changed there along with your code.

Form elements keep their ids from one release to the next. A company's own changes to a form are attached to those ids, so a changed id would drop them on upgrade. `node tests/form-ids.mjs <last release tag>` checks this.

## Test

- **Shared control logic**, with no environment needed. From the repository root:
  ```sh
  node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
  ```
- **Server-side logic** in your environment: `node tests/scenarios.mjs` in `scripts`. The scenarios use the examples from the business logic rules, and remove the records they create.

In the pull request, say what you tested and how, in the app as well as with the scripts.

## Pull requests

- Keep each pull request to one topic.
- Name every change to a table, column, form, view, security role or the schedule board in the description. The release notes list these, so companies can check them against their own changes.
- Write documentation in plain English, and use Field Service's names for tables, columns and screens.

## Licence

By contributing, you agree that your contribution is licensed under the [Apache License 2.0](LICENSE), as section 5 of the licence describes. There is no separate contributor agreement.
