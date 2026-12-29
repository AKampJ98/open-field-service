// Main and quick create form layouts, following the screen rules (SR01–SR10): Field
// Service's tabs and order as far as our columns allow, child records as subgrids (SR05),
// the timeline where notes are on, and form scripts only where a logic rule names one.
// deploy-forms.mjs turns these into FormXml.

// Building blocks
/** A tab; `hideOnPhone` leaves it out on phones (availableforphone), for content phones can't show. */
export const tab = (label, sections, opts = {}) => ({ label, sections, ...opts });
export const section = (label, columns, items) => ({ label, columns, items });
export const grid = (label, table, lookup, extra = {}) => ({ kind: "grid", label, table, lookup, ...extra });
/**
 * D49: a work order's service tasks, products, services or all of them ("all") through the Work Order Lines control, in place of the subgrid.
 * editColumn is the column the technician edits on every row; whoever configures the form can change it.
 */
export const lines = (label, table, kind, editColumn) => grid(label, table, "ofs_workorder", {
  customControl: "ofs_OpenFieldService.WorkOrderLines", dataSet: "lines", rows: 12,
  params: { kind: { type: "Enum", value: kind }, ...(editColumn ? { editColumn: { type: "SingleLine.Text", value: editColumn } } : {}) },
});
/** D55: the three lists in one, which shows them under their asset when the work order has several incidents. */
const allLines = () => lines("Tasks, Products and Services", "ofs_workorderservicetask", "all", "ofs_description");
/** D54: a case's assets or a work order's incidents by asset, through the Asset List control, in place of the subgrid. */
export const assetList = (label, table, lookup, kind) => grid(label, table, lookup, {
  customControl: "ofs_OpenFieldService.AssetList", dataSet: "items", rows: 14, params: { kind: { type: "Enum", value: kind } },
});
/** "startWith": the filter the timeline opens with, as the form designer's Edit filter pane writes it. Users can change it. */
export const timeline = (startWith) => ({ kind: "timeline", startWith });
/** A PCF field control shown full width with its label hidden, bound to a column (which can also appear elsewhere on the form); `more` binds further properties to columns: { property: column }. */
export const fieldControl = (label, column, customControl, property, rows = 10, more = {}) => ({ kind: "fieldControl", label, column, customControl, property, rows, more });
/** A form component (D24): a lookup's related row shown through one of its own main forms, editable, so notes added there are stored on that row. */
export const formComponent = (label, column, table, formName, rows = 12) => ({ kind: "formComponent", label, column, table, formName, rows });
/** D53: a lookup's related row shown read-only through one of its quick view forms (QUICK_VIEWS), such as an incident type's knowledge articles. */
export const quickView = (label, column, table, formName, rows = 6) => ({ kind: "quickView", label, column, table, formName, rows });
const on = (column, fn, lib) => ({ column, fn, lib });

const WO_JS = "ofs_/scripts/workorder.js";
const LINE_JS = "ofs_/scripts/workorderline.js";
const TIME_JS = "ofs_/scripts/timeentry.js";
const TASK_JS = "ofs_/scripts/servicetask.js";
const AGREEMENT_JS = "ofs_/scripts/agreement.js";
const PLANNING_JS = "ofs_/scripts/planning.js";
const CASE_JS = "ofs_/scripts/case.js";
/** Every activity type of the timeline but email. */
const WITHOUT_EMAILS = { activityType: { enabled: true, value: ["appointment", "phonecall", "recurringappointmentmaster", "socialactivity", "task"] } };
const SETTINGS_JS = "ofs_/scripts/fieldservicesetting.js";
/** D53, BL22.14: the incident type's knowledge articles, on every form that has an incident type. */
const articles = (column) => quickView("Knowledge Articles", column, "ofs_incidenttype", "Knowledge Articles");

const ADDRESS = ["ofs_address1", "ofs_address2", "ofs_address3", "ofs_city", "ofs_stateorprovince", "ofs_postalcode", "ofs_country", "ofs_latitude", "ofs_longitude"];

export const MAIN_FORMS = [
  {
    table: "ofs_workorder", name: "Work Order", header: ["ofs_systemstatus", "ofs_priority", "ownerid"], readOnly: ["ofs_agreement"],
    tabs: [
      tab("Summary", [
        // D53: Case is hidden while empty by business rule BL22.7.
        section("Work Order Details", 2, ["ofs_name", "ofs_serviceaccount", "ofs_workordertype", "ofs_billingaccount", "ofs_priority", "ofs_reportedbycontact", "ofs_systemstatus", "ofs_substatus", "ofs_serviceterritory", "ofs_agreement", "ofs_servicerequest", "ofs_workordersummary"]),
        section("Primary Incident", 2, ["ofs_primaryincidenttype", "ofs_customerasset", "ofs_primaryincidentestimatedduration", "ofs_primaryincidentdescription"]),
        section("Knowledge Articles", 1, [articles("ofs_primaryincidenttype")]),
        section("Timeline", 1, [timeline()]),
      ]),
      tab("Address", [section("Location", 2, ["ofs_functionallocation", ...ADDRESS])]),
      // D54, BL03.16, BL03.17: the incidents by asset, with Add assets.
      tab("Incidents", [section("Incidents", 1, [assetList("Work Order Incidents", "ofs_workorderincident", "ofs_workorder", "incidents")])]),
      tab("Products and Services", [section("Products", 1, [grid("Products", "ofs_workorderproduct", "ofs_workorder")]), section("Services", 1, [grid("Services", "ofs_workorderservice", "ofs_workorder")])]),
      tab("Service Tasks", [section("Service Tasks", 1, [grid("Service Tasks", "ofs_workorderservicetask", "ofs_workorder")])]),
      // D52: the requirements grid, where the office assigns a job or opens it for pickup (BL21.2, BL21.4).
      tab("Bookings", [section("Requirements", 1, [grid("Requirements", "ofs_resourcerequirement", "ofs_workorder", { rows: 4 })]),
        section("Bookings", 1, [grid("Bookings", "ofs_bookableresourcebooking", "ofs_workorder")]),
        section("Preferred Resources", 1, [grid("Preferred Resources", "ofs_requirementresourcepreference", "ofs_workorder", { rows: 5 })]), // D45, BL19.1
        section("Invoice", 1, [grid("Invoice", "ofs_invoice", "ofs_workorder")])]),
      tab("Settings", [section("Completion", 2, ["ofs_completedon", "ofs_timeclosed", "ofs_closedby", "ownerid"])]),
    ],
    libraries: [WO_JS],
    onLoad: [{ fn: "OFS.WorkOrder.onLoad", lib: WO_JS }],
    onChange: [on("ofs_workordertype", "OFS.WorkOrder.onWorkOrderTypeChange", WO_JS), on("ofs_primaryincidenttype", "OFS.WorkOrder.onPrimaryIncidentTypeChange", WO_JS),
      ...["ofs_functionallocation", "ofs_serviceaccount", "ofs_reportedbycontact"].map((c) => on(c, "OFS.WorkOrder.onAddressSourceChange", WO_JS))],
  },
  // SR08: the technician app's phone-friendly work order form. System Status is read-only: bookings drive it (BL06) and technicians don't post (BL14.1).
  {
    table: "ofs_workorder", name: "Technician", header: ["ofs_systemstatus", "ofs_priority"], readOnly: ["ofs_systemstatus", "ofs_servicerequest"],
    tabs: [
      tab("Summary", [
        // D53: the technician opens the case read-only from here (hidden while empty, BL22.7), and reads the incident type's articles.
        section("Work Order", 1, ["ofs_name", "ofs_serviceaccount", "ofs_workordertype", "ofs_priority", "ofs_systemstatus", "ofs_substatus", "ofs_servicerequest", "ofs_workordersummary", "ofs_primaryincidenttype", "ofs_customerasset", "ofs_primaryincidentdescription"]),
        section("Knowledge Articles", 1, [articles("ofs_primaryincidenttype")]),
        section("Location", 1, ["ofs_functionallocation", ...ADDRESS]),
        // On the first tab, because the booking form embeds this tab (D24).
        section("Timeline", 1, [timeline()]),
      ]),
      // D55: one tab, as on the booking.
      tab("Tasks, Products and Services", [section("Tasks, Products and Services", 1, [allLines()])]),
      // D54, BL03.16, BL03.17: the incidents by asset, with Add assets.
      tab("Incidents", [section("Incidents", 1, [assetList("Work Order Incidents", "ofs_workorderincident", "ofs_workorder", "incidents")])]),
    ],
    libraries: [WO_JS],
    onLoad: [{ fn: "OFS.WorkOrder.onLoad", lib: WO_JS }],
    onChange: [on("ofs_workordertype", "OFS.WorkOrder.onWorkOrderTypeChange", WO_JS), on("ofs_primaryincidenttype", "OFS.WorkOrder.onPrimaryIncidentTypeChange", WO_JS),
      ...["ofs_functionallocation", "ofs_serviceaccount"].map((c) => on(c, "OFS.WorkOrder.onAddressSourceChange", WO_JS))],
  },
  // SR08: work order forms shown inside the booking forms through form components, one per booking tab,
  // as Field Service's mobile booking form does. A form component shows its form's first tab.
  {
    table: "ofs_workorder", name: "Booking - Work Order", description: "The work order's details on the booking form (form component, SR08).",
    header: ["ofs_systemstatus", "ofs_priority"], readOnly: ["ofs_systemstatus"],
    tabs: [tab("Work Order", [
      section("Work Order", 2, ["ofs_name", "ofs_serviceaccount", "ofs_workordertype", "ofs_priority", "ofs_systemstatus", "ofs_substatus", "ofs_primaryincidenttype", "ofs_customerasset", "ofs_workordersummary", "ofs_primaryincidentdescription"]),
      section("Location", 2, ["ofs_functionallocation", ...ADDRESS]),
    ])],
    libraries: [WO_JS],
    onLoad: [{ fn: "OFS.WorkOrder.onLoad", lib: WO_JS }],
    onChange: [on("ofs_workordertype", "OFS.WorkOrder.onWorkOrderTypeChange", WO_JS), on("ofs_primaryincidenttype", "OFS.WorkOrder.onPrimaryIncidentTypeChange", WO_JS),
      ...["ofs_functionallocation", "ofs_serviceaccount"].map((c) => on(c, "OFS.WorkOrder.onAddressSourceChange", WO_JS))],
  },
  {
    table: "ofs_workorder", name: "Booking - Timeline", description: "The work order's timeline on the booking form, so visit notes are stored on the work order (form component, D24, SR08).",
    tabs: [tab("Timeline", [section("Timeline", 1, [timeline()])])],
  },
  {
    table: "ofs_workorder", name: "Booking - Tasks, Products and Services", description: "The work order's service tasks, products and services on the booking form (form component, SR08).",
    tabs: [tab("Tasks, Products and Services", [section("Tasks, Products and Services", 1, [allLines()])])],
  },
  {
    table: "ofs_workorderincident", name: "Work Order Incident",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_workorder", "ofs_incidenttype", "ofs_isprimary", "ofs_customerasset", "ofs_functionallocation", "ofs_estimatedduration", "ofs_resourcerequirement", "ofs_incidentresolved", "ofs_description"]),
      section("Knowledge Articles", 1, [articles("ofs_incidenttype")])]),
      tab("Lines", [section("Products", 1, [grid("Products", "ofs_workorderproduct", "ofs_workorderincident")]), section("Services", 1, [grid("Services", "ofs_workorderservice", "ofs_workorderincident")]), section("Service Tasks", 1, [grid("Service Tasks", "ofs_workorderservicetask", "ofs_workorderincident")])])],
  },
  {
    table: "ofs_workorderproduct", name: "Work Order Product",
    tabs: [tab("General", [
      section("Product", 2, ["ofs_name", "ofs_workorder", "ofs_product", "ofs_linestatus", "ofs_unit", "ofs_workorderincident", "ofs_customerasset", "ofs_booking", "ofs_warehouse", "ofs_lineorder", "ofs_description"]),
      section("Quantity and Price", 2, ["ofs_estimatequantity", "ofs_unitamount", "ofs_quantity", "ofs_discountpercent", "ofs_qtytobill", "ofs_totalamount"]),
    ])],
    libraries: [LINE_JS], onLoad: [{ fn: "OFS.WorkOrderLine.onLoad", lib: LINE_JS }],
    onChange: [on("ofs_product", "OFS.WorkOrderLine.onProductChange", LINE_JS), on("ofs_workorderincident", "OFS.WorkOrderLine.onIncidentChange", LINE_JS),
      ...["ofs_quantity", "ofs_estimatequantity", "ofs_qtytobill"].map((c) => on(c, "OFS.WorkOrderLine.onQuantityChange", LINE_JS))],
  },
  {
    table: "ofs_workorderservice", name: "Work Order Service",
    tabs: [tab("General", [
      section("Service", 2, ["ofs_name", "ofs_workorder", "ofs_service", "ofs_linestatus", "ofs_unit", "ofs_workorderincident", "ofs_customerasset", "ofs_booking", "ofs_lineorder", "ofs_description"]),
      section("Duration and Price", 2, ["ofs_estimateduration", "ofs_unitamount", "ofs_duration", "ofs_discountpercent", "ofs_durationtobill", "ofs_totalamount"]),
    ])],
    libraries: [LINE_JS], onLoad: [{ fn: "OFS.WorkOrderLine.onLoad", lib: LINE_JS }],
    onChange: [on("ofs_service", "OFS.WorkOrderLine.onProductChange", LINE_JS), on("ofs_workorderincident", "OFS.WorkOrderLine.onIncidentChange", LINE_JS)],
  },
  {
    table: "ofs_workorderservicetask", name: "Work Order Service Task", readOnly: ["ofs_inspectionenabled", "ofs_inspectiondefinitionid"],
    tabs: [
      tab("General", [section("General", 2, ["ofs_name", "ofs_workorder", "ofs_tasktype", "ofs_workorderincident", "ofs_customerasset", "ofs_booking", "ofs_estimatedduration", "ofs_actualduration",
        "ofs_percentcomplete", "ofs_lineorder", "ofs_inspection", "ofs_inspectionenabled", "ofs_description"])]),
      // BL17.6–BL17.7: the checklist on its own tab, shown and opened when the task has an inspection (form script), so phones don't scroll past the task's fields.
      tab("Inspection", [section("Inspection", 2, ["ofs_inspectiontaskresult", "ofs_inspectiondefinitionid",
        fieldControl("Inspection", "ofs_inspectionresponseid", "ofs_OpenFieldService.Inspection", "response", 20, { percentComplete: "ofs_percentcomplete" })])]),
    ],
    libraries: [TASK_JS], onLoad: [{ fn: "OFS.ServiceTask.onLoad", lib: TASK_JS }],
    onChange: [on("ofs_tasktype", "OFS.ServiceTask.onTaskTypeChange", TASK_JS), on("ofs_inspection", "OFS.ServiceTask.onInspectionChange", TASK_JS)],
  },
  {
    table: "ofs_resourcerequirement", name: "Resource Requirement", readOnly: ["ofs_assignedon"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_workorder", "ofs_status", "ofs_isprimary", "ofs_priority", "ofs_worklocation", "ofs_duration", "ofs_fromdate", "ofs_todate", "ofs_territory"]),
      // D52, BL21.2–BL21.4: the technician who does the job by its To Date, or open for pickup.
      section("Flexible Planning", 2, ["ofs_assignedto", "ofs_openforpickup", "ofs_assignedon"])]),
      tab("Characteristics and Bookings", [section("Characteristics", 1, [grid("Characteristics", "ofs_requirementcharacteristic", "ofs_resourcerequirement")]), section("Bookings", 1, [grid("Bookings", "ofs_bookableresourcebooking", "ofs_resourcerequirement")])])],
    // BL21.14: Flexible Planning shows only while Assigned Jobs and Pickup is on.
    libraries: [PLANNING_JS], onLoad: [{ fn: "OFS.Planning.onRequirementLoad", lib: PLANNING_JS }],
  },
  {
    table: "ofs_bookableresourcebooking", name: "Bookable Resource Booking", header: ["ofs_bookingstatus", "ofs_resource"],
    readOnly: ["ofs_estimatedtravelduration", "ofs_estimatedtraveldistance"], // BL21.19: the system fills them
    // SR08: like Field Service's mobile booking form, the work order's details, timeline and tasks, products
    // and services each come through their own form component on their own tab. Notes are stored on the work order (D24).
    tabs: [tab("General", [
      section("Booking", 2, ["ofs_name", "ofs_resourcerequirement", "ofs_resource", "ofs_workorder", "ofs_bookingstatus", "ofs_duration", "ofs_starttime", "ofs_endtime", "ofs_crew", "ofs_plannedby", "ofs_estimatedtravelduration", "ofs_estimatedtraveldistance"]),
      // D52 changes D16: Start Time and End Time hold the real times, so the actual times aren't shown.
      section("Visit", 1, ["ofs_outcomenote"]),
      section("Work Order", 1, [formComponent("Work Order", "ofs_workorder", "ofs_workorder", "Booking - Work Order", 14)]),
    ]),
    tab("Tasks, Products and Services", [section("Tasks, Products and Services", 1, [formComponent("Tasks, Products and Services", "ofs_workorder", "ofs_workorder", "Booking - Tasks, Products and Services", 24)])]),
    tab("Timeline", [section("Timeline", 1, [formComponent("Timeline", "ofs_workorder", "ofs_workorder", "Booking - Timeline", 16)])]),
    tab("Time Entries", [section("Time Entries", 1, [grid("Time Entries", "ofs_timeentry", "ofs_bookableresourcebooking")])])],
  },
  // SR08: the technician app's phone-friendly booking form. Everything on it works offline (D26).
  {
    table: "ofs_bookableresourcebooking", name: "Technician", header: ["ofs_bookingstatus"],
    tabs: [tab("Visit", [
      // BL21.20: the address with the maps buttons. Name only gives the control its place.
      section("Visit", 1, ["ofs_workorder", fieldControl("Directions", "ofs_name", "ofs_OpenFieldService.Directions", "anchor", 2), "ofs_bookingstatus", "ofs_starttime", "ofs_endtime", "ofs_outcomenote"]),
      section("Work Order", 1, [formComponent("Work Order", "ofs_workorder", "ofs_workorder", "Booking - Work Order", 14)]),
    ]),
    tab("Tasks, Products and Services", [section("Tasks, Products and Services", 1, [formComponent("Tasks, Products and Services", "ofs_workorder", "ofs_workorder", "Booking - Tasks, Products and Services", 24)])]),
    // Microsoft: on mobile the timeline doesn't appear inside a form component, so phones skip this tab and
    // technicians read and add notes on the work order itself (SR08).
    tab("Timeline", [section("Timeline", 1, [formComponent("Timeline", "ofs_workorder", "ofs_workorder", "Booking - Timeline", 16)])], { hideOnPhone: true }),
    tab("Time Entries", [section("Time Entries", 1, [grid("Time Entries", "ofs_timeentry", "ofs_bookableresourcebooking")])])],
  },
  {
    table: "ofs_timeentry", name: "Time Entry",
    tabs: [tab("General", [section("General", 2, ["ofs_description", "ofs_type", "ofs_bookableresource", "ofs_entrystatus", "ofs_start", "ofs_end", "ofs_duration", "ofs_bookableresourcebooking", "ofs_workorder", "ofs_externaldescription"])])],
    libraries: [TIME_JS], onLoad: [{ fn: "OFS.TimeEntry.onLoad", lib: TIME_JS }],
    onChange: ["ofs_start", "ofs_end", "ofs_duration"].map((c) => on(c, "OFS.TimeEntry.onTimeChange", TIME_JS)),
  },
  {
    table: "ofs_bookableresource", name: "Bookable Resource",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_resourcetype", "ofs_userid", "ofs_contactid", "ofs_accountid", "ofs_timezone", "ofs_warehouse", "ownerid"]),
      // D52, BL21.11: where travel starts and ends, as Field Service's Scheduling section.
      section("Scheduling", 2, ["ofs_startlocation", "ofs_endlocation", "ofs_organizationalunit"]),
      // D52, BL21.3: the jobs assigned to the resource, which they pick the time for.
      section("Assigned Jobs", 1, [grid("Assigned Jobs", "ofs_resourcerequirement", "ofs_assignedto", { rows: 6 })])]),
      tab("Work Hours", [section("Work Hours Calendar", 1, [fieldControl("Work Hours Calendar", "ofs_timezone", "ofs_OpenFieldService.WorkHoursCalendar", "timeZone", 10)]),
        section("Work Hour Assignments", 1, [grid("Work Hour Assignments", "ofs_workhourassignment", "ofs_resource")]), section("Time Off", 1, [grid("Time Off Requests", "ofs_timeoffrequest", "ofs_resource")])]),
      tab("Categories and Characteristics", [section("Categories", 1, [grid("Resource Categories", "ofs_bookableresourcecategoryassn", "ofs_resource")]), section("Characteristics", 1, [grid("Characteristics", "ofs_bookableresourcecharacteristic", "ofs_resource")])]),
      // D44, D46: the territories the resource covers; a crew's members, and the crews a person is on.
      tab("Territories and Crews", [section("Territories", 1, [grid("Territories", "ofs_resourceterritory", "ofs_resource", { rows: 5 })]),
        section("Crew Members", 1, [grid("Crew Members", "ofs_bookableresourcegroup", "ofs_parentresource", { rows: 6 })]),
        section("Crews", 1, [grid("Crews", "ofs_bookableresourcegroup", "ofs_childresource", { rows: 5 })])])],
    // BL21.14: Assigned Jobs shows only while Assigned Jobs and Pickup is on.
    libraries: [PLANNING_JS], onLoad: [{ fn: "OFS.Planning.onResourceLoad", lib: PLANNING_JS }],
  },
  {
    table: "ofs_incidenttype", name: "Incident Type",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_defaultworkordertype", "ofs_estimatedduration", "ofs_copyincidentitemstoagreement", "ofs_description"])]),
      tab("Template", [section("Products", 1, [grid("Products", "ofs_incidenttypeproduct", "ofs_incidenttype")]), section("Services", 1, [grid("Services", "ofs_incidenttypeservice", "ofs_incidenttype")]),
        section("Service Tasks", 1, [grid("Service Tasks", "ofs_incidenttypeservicetask", "ofs_incidenttype")]), section("Characteristics", 1, [grid("Characteristics", "ofs_incidenttypecharacteristic", "ofs_incidenttype")])])],
  },
  {
    table: "ofs_customerasset", name: "Customer Asset",
    tabs: [tab("Summary", [section("General", 2, ["ofs_name", "ofs_assettag", "ofs_account", "ofs_functionallocation", "ofs_parentasset", "ofs_masterasset"]), section("Timeline", 1, [timeline()])]),
      tab("Components", [section("Components", 1, [grid("Sub-assets", "ofs_customerasset", "ofs_parentasset")])])],
  },
  {
    table: "ofs_functionallocation", name: "Functional Location",
    tabs: [tab("Summary", [section("General", 2, ["ofs_name", "ofs_parentfunctionallocation"]), section("Address", 2, ADDRESS), section("Timeline", 1, [timeline()])]),
      tab("Related", [section("Sub-locations", 1, [grid("Sub-locations", "ofs_functionallocation", "ofs_parentfunctionallocation")]), section("Assets", 1, [grid("Customer Assets", "ofs_customerasset", "ofs_functionallocation")])])],
  },
  { table: "ofs_workordertype", name: "Work Order Type", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_requireserviceaccount", "ofs_incidentrequired"])])] },
  { table: "ofs_workordersubstatus", name: "Work Order Substatus", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_systemstatus", "ofs_defaultsubstatus"])])] },
  { table: "ofs_priority", name: "Priority", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_priorityvalue", "ofs_levelofimportance", "ofs_prioritycolor"])])] },
  { table: "ofs_requirementstatus", name: "Requirement Status", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_status"])])] },
  { table: "ofs_bookingstatus", name: "Booking Status", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_status", "ofs_fieldservicestatus", "ofs_statuscompletesworkorder", "ofs_statuscolor", "ofs_description"])])] },
  { table: "ofs_bookingsetupmetadata", name: "Booking Setup Metadata", tabs: [tab("General", [section("General", 2, ["ofs_entitylogicalname", "ofs_defaultbookingduration", "ofs_defaultbookingcommittedstatus", "ofs_defaultrequirementactivestatus", "ofs_defaultbookingcanceledstatus", "ofs_defaultrequirementcompletedstatus", "ofs_defaultbookingcompletedstatus", "ofs_defaultrequirementcanceledstatus"])])] },
  { table: "ofs_servicetasktype", name: "Service Task Type", readOnly: ["ofs_inspectionenabled"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_estimatedduration", "ofs_inspection", "ofs_inspectionenabled", "ofs_description"])])],
    libraries: [TASK_JS], onChange: [on("ofs_inspection", "OFS.ServiceTask.onInspectionChange", TASK_JS)] },
  { table: "ofs_characteristic", name: "Characteristic", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_characteristictype", "ofs_description"])])] },
  { table: "ofs_bookableresourcecategory", name: "Bookable Resource Category", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_description"])])] },
  { table: "ofs_product", name: "Product",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_productnumber", "ofs_fieldserviceproducttype", "ofs_price", "ofs_defaultuomscheduleid", "ofs_defaultuomid", "ofs_quantitydecimal", "ofs_description"])])] },
  { table: "ofs_uomschedule", name: "Unit Group", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_baseuomname", "ofs_description"]), section("Units", 1, [grid("Units", "ofs_uom", "ofs_uomscheduleid")])])] },
  // Warehouses (D50)
  { table: "ofs_warehouse", name: "Warehouse", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_description", "ownerid"])])] },
  // D52: a depot where resources start and end the day.
  { table: "ofs_organizationalunit", name: "Organizational Unit",
    tabs: [tab("General", [section("General", 2, ["ofs_name"]), section("Address", 2, ADDRESS),
      section("Resources", 1, [grid("Resources", "ofs_bookableresource", "ofs_organizationalunit", { rows: 6 })])])] },
  { table: "ofs_uom", name: "Unit", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_uomscheduleid", "ofs_quantity", "ofs_baseuom", "ofs_isschedulebaseuom"])])] },
  { table: "ofs_workhourtemplate", name: "Work Hour Template",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_repeateverydays", "ofs_cyclestart", "ofs_businessclosurecalendar", "ofs_description"]),
        section("Work Hours", 1, [grid("Work Hours", "ofs_calendarrule", "ofs_workhourtemplate", { customControl: "ofs_OpenFieldService.WorkHoursEditor", dataSet: "rules", rows: 18 })])]),
      tab("Assignments", [section("Work Hour Assignments", 1, [grid("Work Hour Assignments", "ofs_workhourassignment", "ofs_workhourtemplate")])])] },
  { table: "ofs_businessclosurecalendar", name: "Business Closure Calendar",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_description"]), section("Closures", 1, [grid("Business Closures", "ofs_businessclosure", "ofs_businessclosurecalendar")])])] },
  { table: "ofs_invoice", name: "Invoice", header: ["statuscode", "ofs_customerid"],
    tabs: [tab("Summary", [section("Invoice", 2, ["ofs_invoicenumber", "ofs_name", "ofs_customerid", "ofs_workorder", "ofs_datedelivered", "ownerid", "ofs_description"]), section("Invoice Products", 1, [grid("Invoice Products", "ofs_invoicedetail", "ofs_invoiceid")])])] },
  // Agreements (D41, BL16)
  { table: "ofs_agreement", name: "Agreement", header: ["ofs_systemstatus", "ofs_serviceaccount", "ownerid"], readOnly: ["ofs_datecanceled"],
    tabs: [
      tab("Summary", [
        section("General", 2, ["ofs_name", "ofs_serviceaccount", "ofs_systemstatus", "ofs_billingaccount", "ofs_substatus", "ofs_startdate", "ofs_description", "ofs_enddate"]),
        section("Booking Setups", 1, [grid("Booking Setups", "ofs_agreementbookingsetup", "ofs_agreement")]),
        section("Agreement Details", 1, ["ofs_agreementdetails"]),
        section("Timeline", 1, [timeline()]),
      ]),
      tab("Booking Dates", [section("Booking Dates", 1, [grid("Booking Dates", "ofs_agreementbookingdate", "ofs_agreement", { rows: 14 })])]),
      tab("Work Orders", [section("Work Orders", 1, [grid("Work Orders", "ofs_workorder", "ofs_agreement", { rows: 14 })])]),
      tab("Other", [section("Other", 2, ["ofs_agreementrecordgeneration", "ofs_datecanceled", "ownerid"])]),
    ] },
  { table: "ofs_agreementbookingsetup", name: "Agreement Booking Setup",
    tabs: [
      tab("General", [
        section("General", 2, ["ofs_name", "ofs_agreement", "ofs_workordertype", "ofs_priority", "ofs_worklocation", "ofs_description", "ofs_workordersummary"]),
        section("Recurrence", 1, [fieldControl("Recurrence", "ofs_recurrencesettings", "ofs_OpenFieldService.AgreementRecurrence", "recurrence", 8)]),
        section("Work Order Settings", 2, ["ofs_autogeneratewo", "ofs_generatewodaysinadvance", "ofs_postponegenerationuntil"]),
        section("Booking Settings", 2, ["ofs_autogeneratebooking", "ofs_preferredresource", "ofs_preferredstarttime", "ofs_estimatedduration", "ofs_prebookingflexibility", "ofs_postbookingflexibility", "ofs_timewindowstart", "ofs_timewindowend"]),
      ]),
      tab("Incidents, Products and Services", [
        section("Incidents", 1, [grid("Incidents", "ofs_agreementbookingincident", "ofs_agreementbookingsetup")]),
        section("Products", 1, [grid("Products", "ofs_agreementbookingproduct", "ofs_agreementbookingsetup")]),
        section("Services", 1, [grid("Services", "ofs_agreementbookingservice", "ofs_agreementbookingsetup")]),
        section("Service Tasks", 1, [grid("Service Tasks", "ofs_agreementbookingservicetask", "ofs_agreementbookingsetup")]),
      ]),
      tab("Booking Dates", [section("Booking Dates", 1, [grid("Booking Dates", "ofs_agreementbookingdate", "ofs_bookingsetup", { rows: 14 })])]),
    ],
    libraries: [AGREEMENT_JS], onLoad: [{ fn: "OFS.Agreement.onBookingSetupLoad", lib: AGREEMENT_JS }] },
  { table: "ofs_agreementbookingdate", name: "Agreement Booking Date", header: ["ofs_status", "ofs_bookingdate", "ofs_workorder"], readOnly: ["ofs_workorder", "ofs_processstartedon"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_agreement", "ofs_bookingsetup", "ofs_status", "ofs_bookingdate", "ofs_workorder", "ofs_earliestdate", "ofs_resource", "ofs_latestdate", "ofs_postponegenerationuntil", "ofs_processstartedon", "ownerid"])])] },
  { table: "ofs_agreementbookingincident", name: "Agreement Booking Incident", readOnly: ["ofs_incidentitemscopied"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_agreementbookingsetup", "ofs_incidenttype", "ofs_agreement", "ofs_customerasset", "ofs_functionallocation", "ofs_estimatedduration", "ofs_incidentitemscopied", "ofs_description"]),
      section("Products", 1, [grid("Products", "ofs_agreementbookingproduct", "ofs_agreementbookingincident")]), section("Services", 1, [grid("Services", "ofs_agreementbookingservice", "ofs_agreementbookingincident")]),
      section("Service Tasks", 1, [grid("Service Tasks", "ofs_agreementbookingservicetask", "ofs_agreementbookingincident")])])] },
  { table: "ofs_agreementbookingproduct", name: "Agreement Booking Product", readOnly: ["ofs_iscopied"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_agreementbookingsetup", "ofs_product", "ofs_agreementbookingincident", "ofs_unit", "ofs_customerasset", "ofs_quantity", "ofs_lineorder", "ofs_qtytobill", "ofs_agreement", "ofs_unitamount", "ofs_iscopied"])])],
    libraries: [LINE_JS], onLoad: [{ fn: "OFS.WorkOrderLine.onLoad", lib: LINE_JS }],
    onChange: [on("ofs_product", "OFS.WorkOrderLine.onProductChange", LINE_JS), ...["ofs_quantity", "ofs_qtytobill"].map((c) => on(c, "OFS.WorkOrderLine.onQuantityChange", LINE_JS))] },
  { table: "ofs_agreementbookingservice", name: "Agreement Booking Service", readOnly: ["ofs_iscopied"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_agreementbookingsetup", "ofs_service", "ofs_agreementbookingincident", "ofs_unit", "ofs_customerasset", "ofs_duration", "ofs_lineorder", "ofs_durationtobill", "ofs_agreement", "ofs_unitamount", "ofs_iscopied"])])],
    libraries: [LINE_JS], onLoad: [{ fn: "OFS.WorkOrderLine.onLoad", lib: LINE_JS }], onChange: [on("ofs_service", "OFS.WorkOrderLine.onProductChange", LINE_JS)] },
  { table: "ofs_agreementbookingservicetask", name: "Agreement Booking Service Task", readOnly: ["ofs_iscopied", "ofs_inspectionenabled"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_agreementbookingsetup", "ofs_tasktype", "ofs_agreementbookingincident", "ofs_estimatedduration", "ofs_customerasset", "ofs_lineorder", "ofs_agreement", "ofs_inspection", "ofs_inspectionenabled", "ofs_iscopied", "ofs_description"])])],
    libraries: [TASK_JS], onChange: [on("ofs_tasktype", "OFS.ServiceTask.onTaskTypeChange", TASK_JS), on("ofs_inspection", "OFS.ServiceTask.onInspectionChange", TASK_JS)] },
  // Inspections (D42, BL17)
  { table: "ofs_inspection", name: "Inspection Template", header: ["ofs_state", "ofs_version", "ownerid"], readOnly: ["ofs_state", "ofs_version", "ofs_publishedon"],
    tabs: [
      tab("General", [
        section("General", 2, ["ofs_name", "ofs_state", "ofs_description", "ofs_version", "ofs_publishedon", "ownerid"]),
        section("Designer", 1, [fieldControl("Designer", "ofs_surveydefinition", "ofs_OpenFieldService.InspectionDesigner", "definition", 30, { state: "ofs_state", name: "ofs_name", version: "ofs_version" })]),
      ]),
      tab("Versions", [section("Versions", 1, [grid("Versions", "ofs_inspectiondefinition", "ofs_parentinspectionid", { rows: 12 })])]),
    ] },
  { table: "ofs_inspectiondefinition", name: "Inspection Template Version", readOnly: ["ofs_name", "ofs_parentinspectionid", "ofs_version", "ofs_isdefault", "ofs_jsoncontent"],
    tabs: [
      tab("General", [section("General", 2, ["ofs_name", "ofs_parentinspectionid", "ofs_version", "ofs_isdefault"]), section("JSON Content", 1, ["ofs_jsoncontent"])]),
      tab("Questions", [section("Questions", 1, [grid("Questions", "ofs_question", "ofs_inspectiondefinition", { rows: 14 })])]),
    ] },
  { table: "ofs_inspectionresponse", name: "Inspection Response", readOnly: ["ofs_inspectiondefinition", "ofs_responsejsoncontent"],
    tabs: [
      tab("General", [section("General", 2, ["ofs_name", "ofs_status", "ofs_inspectiondefinition", "ownerid"]), section("Response JSON Content", 1, ["ofs_responsejsoncontent"]),
        section("Attachments", 1, [grid("Attachments", "ofs_inspectionattachment", "ofs_inspectionresponseid")])]),
      tab("Answers", [section("Answers", 1, [grid("Answers", "ofs_questionresponse", "ofs_inspectionresponseid", { rows: 14 })])]),
    ] },
  { table: "ofs_inspectionattachment", name: "Inspection Attachment", readOnly: ["ofs_inspectionresponseid"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_inspectionquestionname", "ofs_inspectionresponseid"]), section("Timeline", 1, [timeline()])])] },
  { table: "ofs_question", name: "Inspection Question", readOnly: ["ofs_name", "ofs_questiontext", "ofs_questiontype", "ofs_order", "ofs_inspectiondefinition", "ofs_inspection"],
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_questiontype", "ofs_questiontext", "ofs_order", "ofs_inspectiondefinition", "ofs_inspection"])])] },
  { table: "ofs_questionresponse", name: "Inspection Question Response",
    readOnly: ["ofs_name", "ofs_response", "ofs_numericvalue", "ofs_datevalue", "ofs_row", "ofs_questionid", "ofs_inspectionresponseid", "ofs_inspection", "ofs_workorder", "ofs_workorderservicetask", "ofs_customerasset", "ofs_serviceaccount", "ofs_resource", "ofs_submittedon"],
    tabs: [tab("General", [
      section("Answer", 2, ["ofs_name", "ofs_response", "ofs_numericvalue", "ofs_datevalue", "ofs_row", "ofs_questionid"]),
      section("Inspection", 2, ["ofs_inspectionresponseid", "ofs_inspection", "ofs_workorder", "ofs_workorderservicetask", "ofs_customerasset", "ofs_serviceaccount", "ofs_resource", "ofs_submittedon"]),
    ])] },
  { table: "ofs_agreementsubstatus", name: "Agreement Substatus", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_systemstatus", "ofs_defaultsubstatus"])])] },
  { table: "ofs_fieldservicesetting", name: "Field Service Settings",
    tabs: [tab("Agreement", [section("Agreement", 2, ["ofs_name", "ofs_autogeneratewoforagreementbooking", "ofs_generatebookingdatesxmonthsinadvance", "ofs_generateagreementwoxdaysinadvance", "ofs_agreementrecordgeneration"])]),
      // D52, BL21.10–BL21.11
      tab("Geocoding and Travel", [section("Geocoding", 2, ["ofs_autogeocodeaddresses", "ofs_azuremapskey"]),
        section("Travel", 2, ["ofs_calculatetravel", "ofs_azuremapsdrivetimes", "ofs_traveldetourfactor", "ofs_travelstartupminutes", "ofs_travelspeednear", "ofs_travelspeedfar", "ofs_travelallowance"])]),
      // D52, BL21.14–BL21.15
      tab("Planning", [section("Planning", 2, ["ofs_assignedjobsandpickup", "ofs_startnowstatus"])])],
    libraries: [SETTINGS_JS], onChange: [on("ofs_assignedjobsandpickup", "OFS.Settings.onAssignedJobsChange", SETTINGS_JS), on("ofs_azuremapsdrivetimes", "OFS.Settings.onDriveTimesChange", SETTINGS_JS)] },
  { table: "ofs_invoicedetail", name: "Invoice Product",
    tabs: [tab("General", [section("General", 2, ["ofs_invoicedetailname", "ofs_invoiceid", "ofs_lineitemnumber", "ofs_productid", "ofs_quantity", "ofs_uomid", "ofs_priceperunit", "ofs_manualdiscountamount", "ofs_extendedamount", "ofs_description"])])] },
];

// Child tables opened from subgrids: one General section with all their columns.
const simple = (table, name, cols) => ({ table, name, tabs: [tab("General", [section("General", 2, cols)])] });
MAIN_FORMS.push(
  simple("ofs_requirementcharacteristic", "Requirement Characteristic", ["ofs_name", "ofs_resourcerequirement", "ofs_characteristic", "ofs_workorderincident"]),
  simple("ofs_bookableresourcecategoryassn", "Bookable Resource Category Assn", ["ofs_name", "ofs_resource", "ofs_resourcecategory"]),
  simple("ofs_bookableresourcecharacteristic", "Bookable Resource Characteristic", ["ofs_name", "ofs_resource", "ofs_characteristic"]),
  simple("ofs_incidenttypeproduct", "Incident Type Product", ["ofs_name", "ofs_incidenttype", "ofs_product", "ofs_unit", "ofs_quantity", "ofs_lineorder", "ofs_description"]),
  simple("ofs_incidenttypeservice", "Incident Type Service", ["ofs_name", "ofs_incidenttype", "ofs_service", "ofs_unit", "ofs_duration", "ofs_lineorder", "ofs_description"]),
  { ...simple("ofs_incidenttypeservicetask", "Incident Type Service Task", ["ofs_name", "ofs_incidenttype", "ofs_tasktype", "ofs_estimatedduration", "ofs_lineorder", "ofs_inspection", "ofs_inspectionenabled", "ofs_description"]),
    readOnly: ["ofs_inspectionenabled"], libraries: [TASK_JS],
    onChange: [on("ofs_tasktype", "OFS.ServiceTask.onTaskTypeChange", TASK_JS), on("ofs_inspection", "OFS.ServiceTask.onInspectionChange", TASK_JS)] },
  simple("ofs_incidenttypecharacteristic", "Incident Type Characteristic", ["ofs_name", "ofs_incidenttype", "ofs_characteristic"]),
  simple("ofs_calendarrule", "Calendar Rule", ["ofs_name", "ofs_workhourtemplate", "ofs_startday", "ofs_endday", "ofs_starttime", "ofs_endtime"]),
  simple("ofs_workhourassignment", "Work Hour Assignment", ["ofs_name", "ofs_resource", "ofs_workhourtemplate", "ofs_startdate", "ofs_enddate"]),
  simple("ofs_timeoffrequest", "Time Off Request", ["ofs_name", "ofs_resource", "ofs_starttime", "ofs_endtime"]),
  simple("ofs_businessclosure", "Business Closure", ["ofs_name", "ofs_businessclosurecalendar", "ofs_starttime", "ofs_endtime"]),
  // Territories (D44), preferred resources (D45) and crews (D46)
  simple("ofs_resourceterritory", "Resource Territory", ["ofs_name", "ofs_resource", "ofs_territory"]),
  simple("ofs_postalcode", "Postal Code", ["ofs_name", "ofs_country", "ofs_serviceterritory"]),
  simple("ofs_requirementresourcepreference", "Requirement Resource Preference", ["ofs_name", "ofs_bookableresource", "ofs_preferencetype", "ofs_account", "ofs_workorder"]),
  simple("ofs_bookableresourcegroup", "Bookable Resource Group", ["ofs_name", "ofs_parentresource", "ofs_childresource", "ofs_crewmembertype", "ofs_fromdate", "ofs_todate"]),
  // ---------- Cases (D53, BL22) ----------
  {
    // BL22.18: opening the case marks its newest email read.
    libraries: [CASE_JS], onLoad: [{ fn: "OFS.Case.onLoad", lib: CASE_JS }],
    table: "ofs_case", name: "Case", header: ["ofs_priority", "statuscode", "ownerid"], readOnly: ["ofs_ticketnumber", "ofs_resolvedon"],
    tabs: [
      tab("Summary", [
        section("Case Details", 2, ["ofs_title", "ofs_ticketnumber", "ofs_account", "ofs_contact", "ofs_caseorigincode", "ofs_casecategory", "ofs_queue", "ofs_agreement", "ofs_incidenttype", "ofs_functionallocation", "ofs_description"]),
        section("Knowledge Articles", 1, [articles("ofs_incidenttype")]),
        // BL22.17: emails have their own tab, so the timeline opens without them; its filter brings them back.
        section("Timeline", 1, [timeline(WITHOUT_EMAILS)]),
      ]),
      // BL22.17: the emails as a mailbox shows them. Case Number only gives the control its place.
      tab("Emails", [section("Emails", 1, [fieldControl("Emails", "ofs_ticketnumber", "ofs_OpenFieldService.CaseEmails", "anchor", 20)])]),
      // BL22.16: the files on the case's emails and notes, each file once. Case Number only gives the control its place.
      tab("Attachments", [section("Attachments", 1, [fieldControl("Attachments", "ofs_ticketnumber", "ofs_OpenFieldService.AttachmentViewer", "anchor", 20)])]),
      // BL22.6, BL22.19: the assets that become work order incidents, changed in the list itself, with Add assets.
      tab("Assets", [section("Case Assets", 1, [assetList("Case Assets", "ofs_caseasset", "ofs_case", "caseAssets")])]),
      tab("Work Orders", [section("Work Orders", 1, [grid("Work Orders", "ofs_workorder", "ofs_servicerequest")])]),
      tab("Resolution", [section("Resolution", 2, ["ofs_resolution", "ofs_resolvedon"])]),
    ],
  },
  { table: "ofs_caseasset", name: "Case Asset", readOnly: ["ofs_workorderincident", "ofs_account"],
    tabs: [tab("General", [section("General", 2, ["ofs_case", "ofs_customerasset", "ofs_incidenttype", "ofs_addtoworkorder", "ofs_workorderincident", "ofs_account", "ofs_description"])])] },
  { table: "ofs_casecategory", name: "Case Category", tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_description"])])] },
  { table: "ofs_knowledgearticle", name: "Knowledge Article", header: ["statecode", "modifiedon", "ownerid"],
    tabs: [tab("Article", [section("Article", 2, ["ofs_title", "ofs_casecategory", "ofs_incidenttype"]), section("Content", 1, ["ofs_content"]),
      section("Notes and Attachments", 1, [timeline()])])] },
  // D53, BL22.9: our own form on Microsoft's queue table, the only queue form in the back-office app. Microsoft's forms stay as they are.
  { table: "queue", name: "Case Queue", standard: true, readOnly: ["defaultmailbox", "emailrouteraccessapproval"],
    description: "A queue and whether its email becomes cases (D53, BL22.9). The Open Field Service app opens queues with this form.",
    tabs: [tab("General", [
      section("Queue", 2, ["name", "queueviewtype", "ownerid", "emailaddress", "defaultmailbox", "emailrouteraccessapproval", "description"]),
      section("Cases", 2, ["ofs_createcases", "incomingemailfilteringmethod"]),
      // BL22.11, BL22.15: each setting in a section named for what it does; the columns' descriptions show when pointing at a label.
      section("Automatic Reply", 2, ["ofs_sendautomaticresponse", "ofs_responsetemplateid"]),
      section("Replies to Closed Cases", 2, ["ofs_replytoclosedcase", "ofs_resolvedsince"]),
    ])] },
);

// Quick view forms (D53): a lookup's related row, shown read-only on other tables' forms with quickView().
export const QUICK_VIEWS = [
  { table: "ofs_incidenttype", name: "Knowledge Articles", description: "The incident type's active knowledge articles, on case, work order and incident forms (BL22.14).",
    tabs: [tab("Knowledge Articles", [section("Knowledge Articles", 1, [grid("Knowledge Articles", "ofs_knowledgearticle", "ofs_incidenttype", { rows: 5 })])])] },
];

// Quick create forms for child records added from subgrids (SR05).
export const QUICK_CREATE = [
  ["ofs_workorderincident", ["ofs_incidenttype", "ofs_customerasset", "ofs_functionallocation", "ofs_isprimary", "ofs_description"]],
  ["ofs_workorderproduct", ["ofs_product", "ofs_unit", "ofs_linestatus", "ofs_quantity", "ofs_unitamount", "ofs_workorderincident", "ofs_description"]],
  ["ofs_workorderservice", ["ofs_service", "ofs_unit", "ofs_linestatus", "ofs_duration", "ofs_unitamount", "ofs_workorderincident", "ofs_description"]],
  ["ofs_workorderservicetask", ["ofs_tasktype", "ofs_name", "ofs_estimatedduration", "ofs_workorderincident", "ofs_description"]],
  ["ofs_bookableresourcebooking", ["ofs_resourcerequirement", "ofs_resource", "ofs_starttime", "ofs_endtime", "ofs_bookingstatus"]],
  ["ofs_timeentry", ["ofs_type", "ofs_start", "ofs_end", "ofs_duration", "ofs_bookableresource", "ofs_bookableresourcebooking", "ofs_description"]],
  ["ofs_requirementcharacteristic", ["ofs_characteristic"]],
  ["ofs_bookableresourcecategoryassn", ["ofs_resourcecategory"]],
  ["ofs_bookableresourcecharacteristic", ["ofs_characteristic"]],
  ["ofs_workhourassignment", ["ofs_resource", "ofs_workhourtemplate", "ofs_startdate", "ofs_enddate"]],
  ["ofs_timeoffrequest", ["ofs_name", "ofs_resource", "ofs_starttime", "ofs_endtime"]],
  ["ofs_businessclosure", ["ofs_name", "ofs_starttime", "ofs_endtime"]],
  ["ofs_incidenttypeproduct", ["ofs_product", "ofs_unit", "ofs_quantity", "ofs_lineorder"]],
  ["ofs_incidenttypeservice", ["ofs_service", "ofs_unit", "ofs_duration", "ofs_lineorder"]],
  ["ofs_incidenttypeservicetask", ["ofs_tasktype", "ofs_estimatedduration", "ofs_lineorder"]],
  ["ofs_incidenttypecharacteristic", ["ofs_characteristic"]],
  ["ofs_agreementbookingincident", ["ofs_incidenttype", "ofs_customerasset", "ofs_functionallocation", "ofs_estimatedduration", "ofs_description"]],
  ["ofs_agreementbookingproduct", ["ofs_product", "ofs_unit", "ofs_quantity", "ofs_qtytobill", "ofs_unitamount", "ofs_agreementbookingincident", "ofs_lineorder"]],
  ["ofs_agreementbookingservice", ["ofs_service", "ofs_unit", "ofs_duration", "ofs_durationtobill", "ofs_unitamount", "ofs_agreementbookingincident", "ofs_lineorder"]],
  ["ofs_agreementbookingservicetask", ["ofs_tasktype", "ofs_name", "ofs_estimatedduration", "ofs_agreementbookingincident", "ofs_lineorder"]],
  ["ofs_resourceterritory", ["ofs_resource", "ofs_territory"]],
  ["ofs_postalcode", ["ofs_name", "ofs_country", "ofs_serviceterritory"]],
  ["ofs_requirementresourcepreference", ["ofs_bookableresource", "ofs_preferencetype"]],
  ["ofs_bookableresourcegroup", ["ofs_parentresource", "ofs_childresource", "ofs_crewmembertype", "ofs_fromdate", "ofs_todate"]],
  // D53: Account comes from the case (BL22.5) and narrows the Customer Asset lookup to the account's assets.
  ["ofs_caseasset", ["ofs_customerasset", "ofs_incidenttype", "ofs_addtoworkorder", "ofs_description", "ofs_account"]],
];

// Columns shown by a PCF control in their ordinary, labelled field cell: "table.column" → control.
// Time Only shows Field Service's date and time columns whose date isn't used as a time of day (D41).
const TIME_ONLY = { customControl: "ofs_OpenFieldService.TimeOnly", property: "value" };
export const FIELD_CONTROLS = {
  "ofs_agreementbookingsetup.ofs_preferredstarttime": TIME_ONLY,
  "ofs_agreementbookingsetup.ofs_timewindowstart": TIME_ONLY,
  "ofs_agreementbookingsetup.ofs_timewindowend": TIME_ONLY,
  "ofs_agreement.ofs_agreementrecordgeneration": TIME_ONLY,
  "ofs_fieldservicesetting.ofs_agreementrecordgeneration": TIME_ONLY,
  // D43: Microsoft's Barcode Scanner on phones and tablets (form factors 1 and 2); the web keeps the text box.
  "ofs_customerasset.ofs_assettag": { customControl: "MscrmControls.FieldControls.BarCodeScannerControl", property: "value", formFactors: [1, 2] },
  "ofs_product.ofs_productnumber": { customControl: "MscrmControls.FieldControls.BarCodeScannerControl", property: "value", formFactors: [1, 2] },
  // D53, BL22.11: Dataverse allows no lookup to email templates; the Email Template control picks one and keeps its id in a text column.
  "queue.ofs_responsetemplateid": { customControl: "ofs_OpenFieldService.EmailTemplate", property: "value" },
};

// Lookups that show only one view (BL08.1, BL08.2): "table.column" → view name.
export const LOOKUP_VIEWS = {
  "ofs_workorderproduct.ofs_product": "Products for work orders",
  "ofs_workorderservice.ofs_service": "Services for work orders",
  "ofs_agreementbookingproduct.ofs_product": "Products for work orders",
  "ofs_agreementbookingservice.ofs_service": "Services for work orders",
  // BL17.4: only published templates are offered.
  "ofs_servicetasktype.ofs_inspection": "Published Inspection Templates",
  "ofs_incidenttypeservicetask.ofs_inspection": "Published Inspection Templates",
  "ofs_agreementbookingservicetask.ofs_inspection": "Published Inspection Templates",
  "ofs_workorderservicetask.ofs_inspection": "Published Inspection Templates",
  // BL20.1, BL20.3: a crew's members are people, not crews, and a crew is booked only through Book Crew.
  "ofs_bookableresourcegroup.ofs_parentresource": "Crews",
  "ofs_bookableresourcegroup.ofs_childresource": "Bookable Resources Without Crews",
  "ofs_bookableresourcebooking.ofs_resource": "Bookable Resources Without Crews",
  // D52: crews keep fixed bookings; a job is assigned to a person.
  "ofs_resourcerequirement.ofs_assignedto": "Bookable Resources Without Crews",
  "ofs_agreementbookingsetup.ofs_preferredresource": "Bookable Resources Without Crews",
};

// Lookups that show only rows related to another column on the form (related records filtering, D53):
// "table.column" → the relationship from the lookup's table to the other column's table, and that column.
export const LOOKUP_FILTERS = {
  "ofs_case.ofs_agreement": { relationship: "ofs_agreement_serviceaccount", dependsOn: "ofs_account", dependsOnTable: "account" },
  "ofs_caseasset.ofs_customerasset": { relationship: "ofs_customerasset_account", dependsOn: "ofs_account", dependsOnTable: "account" },
};

// Tabs added to standard tables' own forms, as Field Service adds its fields there (D44, D45).
// deploy-forms.mjs puts each tab on the named form, replacing it when it is already there.
export const STANDARD_FORM_TABS = [
  { table: "account", form: "Account", tab: tab("Field Service", [section("Field Service", 2, ["ofs_serviceterritory"]),
    section("Preferred Resources", 1, [grid("Preferred Resources", "ofs_requirementresourcepreference", "ofs_account", { rows: 5 })])]) },
  { table: "territory", form: "Information", tab: tab("Resources and Postal Codes", [section("Resources", 1, [grid("Resources", "ofs_resourceterritory", "ofs_territory")]),
    section("Postal Codes", 1, [grid("Postal Codes", "ofs_postalcode", "ofs_serviceterritory")])]) },
];
