# Contact

**Approved · project owner · 23 November 2026.**

**Standard Dataverse table · logical name `contact` · built-in table reuse accepted (D06).**

Use a standard contact to identify an individual, including a household customer without an associated company. The work order references a person through its reported-by contact, as in Field Service (D12). [Microsoft contact reference](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/contact)

| Standard field | Type and use | Proposed behavior |
| --- | --- | --- |
| contactid | GUID, identity | Reuse the record. Preserve the source identity during cross-environment migration. |
| firstname / lastname / fullname | Name components and displayed full name | Respect the environment's name display settings. Show additional identifying detail when two people share a name. |
| parentcustomerid | Optional Customer lookup to account or contact | Preserve target type and ID. Permit a standalone household contact. |
| telephone1 / mobilephone / emailaddress1 | Optional contact channels | Show the job-relevant details to the assigned technician. A shared number or email address is insufficient to merge people. |
| address1_line1 through address1_line3, address1_city, address1_stateorprovince, address1_postalcode, address1_country | Optional contact address | For the reported-by contact it is the last address fallback (D12). Confirm it before dispatch, because a mailing address may not be where the visit takes place. |
| ownerid / statecode | Owner and active/inactive state | Retain historical references when a person leaves. Limit new selections to eligible active contacts. |

**Relationships and mapping.** The account's primary contact, a contact's parent customer and a job's reported-by contact have different meanings. The standard Field Service Work Order lookup for the reporter is `msdyn_reportedbycontact`. [Microsoft Work Order reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workorder)

**Migration and review.** Reuse contacts in place. Across environments, match identifiers and import parent references once both ends have been resolved. Preserve empty parent lookups. Validate that a householder with no parent account can be the reported-by contact and supply the service address. Confirm whether technicians can update shared contact details or submit corrections for a dispatcher. [Customer feature assessment](../../01-feature-analysis/customers-and-contacts.md)
