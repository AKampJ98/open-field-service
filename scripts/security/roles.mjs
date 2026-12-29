// The Open Field Service security roles (D27–D29, D53), from the privilege table in
// architecture/07-technical-and-licensing/security-and-access.md.
// Depth: org = organization, user = the user's own and shared records.
// Users also get Microsoft's Basic User role for the platform basics (signing in,
// personal settings, views); these roles hold only Open Field Service's access.
// Append and Append To follow create and write; administrators and dispatchers also
// hold Assign and Share on the tables they write.

const CONFIG = ["ofs_workordertype", "ofs_workordersubstatus", "ofs_incidenttype", "ofs_incidenttypeproduct", "ofs_incidenttypeservice",
  "ofs_incidenttypeservicetask", "ofs_incidenttypecharacteristic", "ofs_servicetasktype", "ofs_bookingstatus", "ofs_bookingsetupmetadata",
  "ofs_requirementstatus", "ofs_priority", "ofs_bookableresourcecategory", "ofs_characteristic", "ofs_product", "ofs_uom", "ofs_uomschedule",
  "ofs_workhourtemplate", "ofs_calendarrule", "ofs_businessclosurecalendar", "ofs_businessclosure", "ofs_inspection", "ofs_inspectiondefinition",
  "territory", "ofs_resourceterritory", "ofs_postalcode", // territories (D44): set up by administrators
  "ofs_warehouse", // warehouses (D50): set up by administrators, read by everyone for the lookups
  "ofs_organizationalunit"]; // depots (D52): where resources start and end the day

// [tables, administrator, dispatcher, resource, customer service]; each access is a string like "org:crwd" or "user:c,org:rw".
// An access left out is none. A table is in one row only.
const MATRIX = [
  [CONFIG, "org:crwd", "org:r", "org:r", "org:r"],
  [["account", "contact", "ofs_functionallocation", "ofs_customerasset"], "org:crwd", "org:crw", "org:r", "org:crw"],
  [["ofs_workorder", "ofs_workorderincident"], "org:crwd", "org:crw", "org:rw", "org:r"],
  [["ofs_workorderproduct", "ofs_workorderservice", "ofs_workorderservicetask"], "org:crwd", "org:crw", "user:c,org:rw"],
  [["annotation"], "org:crwd", "org:crw", "user:c,org:rw", "org:crw"],
  [["ofs_bookableresource", "ofs_bookableresourcecategoryassn", "ofs_bookableresourcecharacteristic"], "org:crwd", "org:r", "org:r"],
  // D52, BL21.17: technicians take open jobs and give them back (requirement write), and start or plan their own (booking create).
  [["ofs_resourcerequirement"], "org:crwd", "org:crw", "org:rw"],
  [["ofs_requirementcharacteristic"], "org:crwd", "org:crw", "org:r"],
  [["ofs_bookableresourcebooking"], "org:crwd", "org:crw", "user:c,org:rw"],
  [["ofs_timeentry"], "org:crwd", "org:crw", "user:crw"],
  [["ofs_invoice", "ofs_invoicedetail"], "org:crwd", "org:crw", ""],
  [["ofs_workhourassignment"], "org:crwd", "org:r", "org:r"],
  [["ofs_timeoffrequest"], "org:crwd", "org:crw", "user:cw,org:r"],
  // Agreements (D41): back office only; generated work orders reach technicians like any other.
  [["ofs_agreement"], "org:crwd", "org:crw", "", "org:r"],
  [["ofs_agreementbookingsetup", "ofs_agreementbookingdate", "ofs_agreementbookingincident", "ofs_agreementbookingproduct",
    "ofs_agreementbookingservice", "ofs_agreementbookingservicetask"], "org:crwd", "org:crw", ""],
  [["ofs_agreementsubstatus", "ofs_fieldservicesetting"], "org:crwd", "org:r", "org:r"],
  // Inspections (D42): answers and photos like service tasks; the analysis rows are written by a
  // plugin with system rights and read in the back office.
  [["ofs_inspectionresponse", "ofs_inspectionattachment"], "org:crwd", "org:crw", "user:c,org:rw"],
  [["ofs_question", "ofs_questionresponse"], "org:crwd", "org:r", ""],
  // Preferred resources (D45): kept by dispatchers, read by technicians so Restricted keeps them off a job (D52);
  // crew membership (D46): planned by dispatchers, read by technicians.
  [["ofs_requirementresourcepreference"], "org:crwd", "org:crw", "org:r"],
  [["ofs_bookableresourcegroup"], "org:crwd", "org:crw", "org:r"],
  // Cases (D53): only the Customer Service role works with them, so a company that doesn't use cases gives it to nobody.
  // Technicians read the case and articles from their work order. Administrators set up queues for email to cases.
  [["ofs_case", "ofs_caseasset", "ofs_knowledgearticle", "ofs_casecategory"], "", "", "org:r", "org:crwd"],
  [["queue"], "org:crwd", "", "", "org:r"],
  [["activitypointer"], "", "", "", "org:crwd"], // email, phone calls and tasks on cases (Microsoft's Activity privileges)
  [["template"], "", "", "", "org:r"], // email templates, to answer customers
  [["mailbox"], "", "", "", "user:r"], // a team that owns a case queue owns its mailbox too
];

// D52, BL21.10: the Azure Maps key is a secured column. Administrators of Open Field Service get this column
// security profile (System Administrators read secured columns anyway); the server reads the key as the system.
export const FIELD_SECURITY_PROFILES = [
  { name: "Open Field Service - Maps Key", description: "Read and change the Azure Maps key in Field Service Settings (D52). Give it only to the administrators who manage the key.",
    columns: [{ table: "ofs_fieldservicesetting", column: "ofs_azuremapskey", read: true, update: true, create: true }] },
];

export const ROLES = [
  { name: "Open Field Service - Administrator", column: 1, assignShare: true, savedViews: true, description: "Full access to all Open Field Service tables and configuration (D28)." },
  { name: "Open Field Service - Dispatcher", column: 2, assignShare: true, savedViews: true, description: "Create and schedule work orders, assign resources, manage customers, locations and assets (D28)." },
  { name: "Open Field Service - Resource", column: 3, assignShare: false, savedViews: false, description: "Technicians: work from their own bookings in the technician app (D28, D29)." },
  { name: "Open Field Service - Customer Service", column: 4, assignShare: true, savedViews: true, description: "Cases, case assets, knowledge articles and email to cases (D53). Give it with Dispatcher to make work orders from cases, and to the teams that own case queues." },
];

// { table: { create, read, write, delete: "org" | "user" | null } } for a role column.
export function accessFor(column) {
  const out = {};
  for (const row of MATRIX) {
    const spec = row[column] ?? "";
    for (const table of row[0]) {
      const a = { create: null, read: null, write: null, delete: null };
      for (const part of spec.split(",").filter(Boolean)) {
        const [depth, rights] = part.split(":");
        for (const ch of rights) {
          const right = { c: "create", r: "read", w: "write", d: "delete" }[ch];
          if (!a[right] || depth === "org") a[right] = depth;
        }
      }
      out[table] = a;
    }
  }
  return out;
}
