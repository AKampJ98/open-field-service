# Account

**Approved · project owner · 23 November 2026. Service Territory and preferred resources accepted and built with D44–D45 · 4 December 2026.**

**Standard Dataverse table · logical name `account` · built-in table reuse accepted (D06).**

An account can receive service on many work orders. Each work order's type determines whether the lookup is required. Reuse existing organization records, including records created by other applications. The core design needs no custom Account columns for intake. [Microsoft account reference](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/account)

| Standard field | Type and use | Proposed behavior |
| --- | --- | --- |
| accountid | GUID, identity | Preserve in place. Across environments, maintain a source-to-destination cross-reference. |
| name / accountnumber | Text, organization name and optional customer reference | Search or display either. A name or an unverified account number is insufficient for an automatic cross-environment match. |
| primarycontactid | Optional lookup to contact | Offer a contact suggestion. Record the reported-by contact on the job when known (D12). |
| parentaccountid | Optional lookup to account | Keep the organization hierarchy. Billing responsibility requires its own relationship if commercial features enter scope. |
| address1_line1, address1_line2, address1_line3, address1_city, address1_stateorprovince, address1_postalcode, address1_country | Primary address components | Use as the proposed account service-address source when the order and site supply no address. Verify this use with customers whose primary address is a head office. |
| ofs_serviceterritory (added, D44) | Optional lookup to [territory](territory.md), Service Territory, mirroring Field Service's msdyn_serviceterritory on the account | The customer's region. New work orders take it when their postal code names no territory ([BL18.2](../../03-business-logic/bl18-territories.md)). |
| ownerid / statecode | Owner and active/inactive state | Scope access by role. Offer active accounts for new associations and retain inactive historical references. |

**Relationships.** A job has zero or one service account. A customer can have several sites, and a site can support internal work without an account. Primary contact and parent account express separate roles. An account can have [preferred resources](ofs_requirementresourcepreference.md), its preferred technicians, shown as a subgrid ([BL19](../../03-business-logic/bl19-preferred-resources.md), D45). A person's association with an account does not decide which job contacts a technician can access.

**Microsoft differences.** Field Service can use account-level billing, territory, travel and instruction defaults. Of those, the service territory (D44) and preferred resources (D45) are included; the rest are outside the operational Account subset. Field Service's single Preferred Resource lookup on the account is marked deprecated by Microsoft and is not added: preferences are rows. Keep commercial settings for separate review if billing enters scope. [Microsoft Field Service accounts](https://learn.microsoft.com/en-us/dynamics365/field-service/accounts)

**Migration and acceptance.** In the same environment, reference the existing account ID. Across environments, match established identifiers first and queue ambiguous matches. Preserve inactive customer references for history, including after an account merge. A destination that contains two companies of the same name must produce a review item. An optional-type order with no account must still appear in the service history.

**Review question.** Which roles may update the shared account address? Updating it should affect future address suggestions and preserve confirmed addresses on existing work orders. [Customer feature assessment](../../01-feature-analysis/customers-and-contacts.md)
