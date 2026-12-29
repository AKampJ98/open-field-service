# Open Field Service

**[openfieldservice.org](https://openfieldservice.org/)** · [Download the latest release](https://github.com/AKampJ98/open-field-service/releases/latest) · [Administrator guide](docs/administrator-guide.md)

Open-source field service management for Power Apps and Dataverse. Dispatchers plan and book work orders on a schedule board, technicians do the work from a phone app that works offline, and coordinators keep the service history.

Open Field Service follows Dynamics 365 Field Service: the same tables, names, statuses and behaviour wherever it can. It runs on Power Apps Premium alone, with no Dynamics 365 licence, and your data can move to Dynamics 365 Field Service later.

![The schedule board: resources on a timeline, with the work orders still to schedule below](docs/images/schedule-board.webp)

## What it does

- **Work orders:** incident types fill in service tasks, products and services. They move through Field Service's statuses, from Unscheduled to Posted.
- **Schedule board:** a timeline of people, equipment and crews in hours or days. Drag to book, move or reassign, and use Find availability to see who has the right skills and free time. Territories filter the board, and preferred resources come first.
- **Flexible planning** (optional): give a technician a job with a due date, or leave it open for pickup, and they pick the time themselves. The board and the technician app can count travel between visits, as an estimate or as real drive times with your own Azure Maps key.
- **Work hours:** templates for each resource's working week, closure calendars for public holidays, and time off requests, all shown on one calendar per resource.
- **Technician app:** a model-driven app for phones that works offline. Technicians see their bookings, tick off tasks, record the products and services they used, scan barcodes and enter their time. A job with several assets shows a card for each, and one tap opens directions in Google Maps or Apple Maps.
- **Agreements:** recurring visits create their work orders ahead of time and can book them on a preferred resource.
- **Inspections:** checklist templates that technicians fill in on the job, saved as a PDF on the work order's timeline.
- **Invoice basis:** a posted work order produces an invoice record that you export to your ERP, for example Business Central or Finance and Operations.
- **Cases:** customer calls and emails become cases, which turn into work orders with their assets as incidents. Email to a shared mailbox makes a case and replies find it again. A shared inbox shows the newest email of each case, checked every minute. Knowledge articles show for the job's incident type, also offline.
- **Security:** four roles, Administrator, Dispatcher, Resource and Customer Service. Technicians work from their own bookings; cases are only for those with the Customer Service role.

<p>
  <img src="docs/images/work-hour-template.webp" alt="A work hour template: Monday to Friday 07:00 to 15:00, with Danish holidays" width="49%">
  <img src="docs/images/work-hours-calendar.webp" alt="A resource's work hours for December, with the Christmas closure" width="49%">
</p>

*Work hours: a template for the working week, and the month it gives one technician, with the Christmas closure.*

<p align="center">
  <img src="docs/images/mobile-booking.webp" alt="A booking in the technician app: service tasks, products and services" width="300">
</p>

*The technician app on a phone: a booking's service tasks, products and services.*

## Install

Each release has three files:

| File | Use it for |
| --- | --- |
| [`OpenFieldService_managed.zip`](https://github.com/AKampJ98/open-field-service/releases/latest/download/OpenFieldService_managed.zip) | **Installing Open Field Service.** Import it in Power Apps under Solutions. Use it in every environment where people work. |
| [`OpenFieldService.zip`](https://github.com/AKampJ98/open-field-service/releases/latest/download/OpenFieldService.zip) | **Development only:** the unmanaged solution, for exploring the app or contributing to it. Don't install it where you want to receive updates. |
| `OpenFieldService.Package.<version>.pdpkg.zip` | Installing with Package Deployer or `pac package deploy`, on Windows or in a pipeline. |

All three are on the [releases page](https://github.com/AKampJ98/open-field-service/releases). The links above always point to the latest release. To hear about new versions, select **Watch**, then **Custom** and **Releases**, at the top of this page.

Before you install, you need:
- a Dataverse environment (Production or Sandbox), with no Dynamics 365 apps needed;
- the environment setting *Allow publishing of canvas apps with code components* switched on, because the schedule board needs it.

The [administrator guide](docs/administrator-guide.md) covers the install step by step, plus access, offline, agreements, inspections and updates.

## Updates and your own changes

Open Field Service is one managed solution. Make your own changes in a solution of your own, with your own publisher, and import new versions of Open Field Service as an upgrade: your changes stay on top. The [build plan](architecture/08-build-plan/README.md#how-updates-reach-companies) explains how this works.

## Documentation

| Topic | Start here |
| --- | --- |
| An overview, with features, screenshots and videos | [openfieldservice.org](https://openfieldservice.org/) |
| Installing and running it | [Administrator guide](docs/administrator-guide.md) |
| Writing inspection templates | [Inspection templates](docs/inspection-templates.md) |
| Principles and decisions | [Project scope](architecture/00-project-scope/README.md) and the [decision log](architecture/00-project-scope/decision-log.md) |
| What is included and what isn't | [Feature analysis](architecture/01-feature-analysis/README.md) |
| Tables and columns | [Table inventory](architecture/02-data-model/table-inventory.md) |
| Business rules | [Business logic](architecture/03-business-logic/README.md) |
| Apps, forms and screens | [Components](architecture/04-components/README.md) |
| Schedule board, work hours, agreements, inspections and crews | [Custom architecture](architecture/05-custom-architecture/schedule-board.md) |
| Moving to Dynamics 365 Field Service | [Migration](architecture/06-migration/README.md) |
| Licensing and platform | [Technical and licensing](architecture/07-technical-and-licensing/README.md) |
| How it is built, released and tested | [Build plan](architecture/08-build-plan/README.md) and [test results](architecture/08-build-plan/test-results.md) |

## What isn't in version 1

A map on the board (D47), automatic scheduling and route optimisation, inventory and stock, price lists, and VAT. The [feature analysis](architecture/01-feature-analysis/README.md) shows what is left out, area by area.

## Contributing

Bug reports, questions and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up a development environment and build from source. To report a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). The inspection controls include third-party code under their own licences, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Trademarks

Open Field Service is an independent open-source project. It is not affiliated with, endorsed by or sponsored by Microsoft. Microsoft, Dynamics 365, Power Apps, Power Platform and Dataverse are trademarks of the Microsoft group of companies.
