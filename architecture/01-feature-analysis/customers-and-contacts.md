# Customer and Contact Management

**Feature assessment · MVP, approved 28 November 2026.**

An account identifies the organization receiving service when that role applies. A contact identifies a person. A functional location identifies a place. Each answers a different dispatch question. Microsoft also distinguishes the service account from the account receiving invoices. One organization may play both roles. [Field Service accounts](https://learn.microsoft.com/en-us/dynamics365/field-service/accounts)

| Situation | Fields the dispatcher uses | Expected result |
| --- | --- | --- |
| Company books an office repair | Select a type requiring an account and the office's service account. Optionally select the site and the reported-by contact. | Save once the required account and work description are present. Select a usable address before on-site dispatch. |
| Householder requests a repair | Select an account-optional type and select the householder as the reported-by contact. | Save with a blank account. The householder's address is the last fallback for the service address (D12). |
| Internal maintenance request | Select an account-optional type and identify a functional location or enter the work address directly. | Dispatch against the actual destination. An internal site can have no customer account. |
| Same account-optional type, business customer | Supply the existing account voluntarily. | Use the normal account defaults where applicable. Both kinds of job appear in lists and counts for that type. |
| Parent company pays for several sites | Select the service account for operational records. | The work order's Billing Account says who pays, and is empty when the service account pays (D35). A parent-company link alone is insufficient evidence of who pays. |

**Screen behavior.** Selecting a type shows the correct account requirement. Show the reported-by contact (D12). For dispatch, resolve a complete address from the order's own address, then the functional location, then the service account, then the reported-by contact. Present one coherent address to the technician. Account changes must not mix old address lines with new defaults. [Microsoft work order creation](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order)

**Access.** A dispatcher needs to find eligible customers and contacts and associate them to jobs. A technician needs contact and address details for assigned work. Validate record access for a household contact with no parent account, and re-evaluate access after reassignment. Customer directory editing and bulk exports require separate privileges.

**Migration and reporting.** Count work orders with an outer join to account or an equivalent null-preserving query. Reconcile both populated and blank service-account counts by type. Preserve a household contact as a contact and map it to the reported-by contact. Match master records before resolving references from jobs. [Account reuse](../02-data-model/tables/account.md) · [Contact reuse](../02-data-model/tables/contact.md) · [Migration register](../06-migration/README.md)
