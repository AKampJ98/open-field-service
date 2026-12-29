# BL02 · Service address and coordinates

**Purpose.** A technician gets one coherent destination: a street address, coordinates, or both.

**Accepted by the project owner on 25 November 2026.** The new source's address replaces the old one without asking, and BL02.4 and BL02.6 were dropped.

## Field Service behavior

- The work order's location comes first from a manually entered service address, then the functional location's address, then the service account's address. [Create a work order](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order)
- Without a functional location the work order uses the service address, and failing that the reporting contact's address. [Functional locations](https://learn.microsoft.com/en-us/dynamics365/field-service/functional-locations)
- Field Service can geocode addresses automatically through a map service ("Auto Geo Code Addresses"). [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings)
- In the offline mobile app, functional locations cannot be filtered by service account. (Functional locations)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL02.1 | Address needed | Use the first source that has a usable address or coordinates: the functional location, then the service account, then the reported-by contact (D12). An address typed on the work order stays until one of these lookups changes. | **Form script** on the work order form (BL02.3). |
| BL02.2 | Copying from a source | Copy street 1 to 3, city, state or province, postal code, country, latitude and longitude together from one source. Never mix parts from two sources. | **Form script** (same script). |
| BL02.3 | Functional location, service account or reported-by contact changes on the form | Fill the address from BL02.1, replacing what was there, without asking. **Changed 25 November 2026.** | **Form script:** reads the sources in order and copies the address. A business rule can't read another table, so it needs a script. Works offline, because all three tables are in the offline profile. |
| BL02.5 | Source has an address but no coordinates | Leave the coordinates empty. Since D52 (17 December 2026), Auto Geo Code Addresses can look them up through the company's own Azure Maps account, in the background after the save, or copy them from that source once it has them ([BL21.10](bl21-flexible-planning.md)). | Nothing to build here; the geocoding plugin is part of BL21.10. |
| BL02.7 | Location or account address edited later | Existing work orders keep the address they already hold. | Nothing to build: the copy only runs when a lookup changes on the form. |

BL02.4 (imports never overwrite an address) and BL02.6 (warning on a booking without an address) were dropped on 25 November 2026. The numbers are not reused. Imports and integrations send their own address.

## Differences from Field Service

Geocoding uses the company's own Azure Maps key, entered in Field Service Settings, rather than Field Service's built-in map service ([BL21.10](bl21-flexible-planning.md)).

## Open questions

None. Geocoding was added with D52 (BL21.10); each company brings its own Azure Maps account.
