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
 * D49: a work order's service tasks, products or services through the Work Order Lines control, in place of the subgrid.
 * editColumn is the column the technician edits on every row; whoever configures the form can change it.
 */
export const lines = (label, table, kind, editColumn) => grid(label, table, "ofs_workorder", {
  customControl: "ofs_OpenFieldService.WorkOrderLines", dataSet: "lines", rows: 12,
  params: { kind: { type: "Enum", value: kind }, ...(editColumn ? { editColumn: { type: "SingleLine.Text", value: editColumn } } : {}) },
});
export const timeline = () => ({ kind: "timeline" });
/** A PCF field control shown full width with its label hidden, bound to a column (which can also appear elsewhere on the form); `more` binds further properties to columns: { property: column }. */
export const fieldControl = (label, column, customControl, property, rows = 10, more = {}) => ({ kind: "fieldControl", label, column, customControl, property, rows, more });
/** A form component (D24): a lookup's related row shown through one of its own main forms, editable, so notes added there are stored on that row. */
export const formComponent = (label, column, table, formName, rows = 12) => ({ kind: "formComponent", label, column, table, formName, rows });
const on = (column, fn, lib) => ({ column, fn, lib });

const WO_JS = "ofs_/scripts/workorder.js";
const LINE_JS = "ofs_/scripts/workorderline.js";
const TIME_JS = "ofs_/scripts/timeentry.js";
const TASK_JS = "ofs_/scripts/servicetask.js";
const AGREEMENT_JS = "ofs_/scripts/agreement.js";

const ADDRESS = ["ofs_address1", "ofs_address2", "ofs_address3", "ofs_city", "ofs_stateorprovince", "ofs_postalcode", "ofs_country", "ofs_latitude", "ofs_longitude"];

export const MAIN_FORMS = [
  {
    table: "ofs_workorder", name: "Work Order", header: ["ofs_systemstatus", "ofs_priority", "ownerid"], readOnly: ["ofs_agreement"],
    tabs: [
      tab("Summary", [
        section("Work Order Details", 2, ["ofs_name", "ofs_serviceaccount", "ofs_workordertype", "ofs_billingaccount", "ofs_priority", "ofs_reportedbycontact", "ofs_systemstatus", "ofs_substatus", "ofs_serviceterritory", "ofs_agreement", "ofs_workordersummary"]),
        section("Primary Incident", 2, ["ofs_primaryincidenttype", "ofs_customerasset", "ofs_primaryincidentestimatedduration", "ofs_primaryincidentdescription"]),
        section("Timeline", 1, [timeline()]),
      ]),
      tab("Address", [section("Location", 2, ["ofs_functionallocation", ...ADDRESS])]),
      tab("Incidents", [section("Incidents", 1, [grid("Work Order Incidents", "ofs_workorderincident", "ofs_workorder")])]),
      tab("Products and Services", [section("Products", 1, [grid("Products", "ofs_workorderproduct", "ofs_workorder")]), section("Services", 1, [grid("Services", "ofs_workorderservice", "ofs_workorder")])]),
      tab("Service Tasks", [section("Service Tasks", 1, [grid("Service Tasks", "ofs_workorderservicetask", "ofs_workorder")])]),
      tab("Bookings", [section("Bookings", 1, [grid("Bookings", "ofs_bookableresourcebooking", "ofs_workorder")]),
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
    table: "ofs_workorder", name: "Technician", header: ["ofs_systemstatus", "ofs_priority"], readOnly: ["ofs_systemstatus"],
    tabs: [
      tab("Summary", [
        section("Work Order", 1, ["ofs_name", "ofs_serviceaccount", "ofs_workordertype", "ofs_priority", "ofs_systemstatus", "ofs_substatus", "ofs_workordersummary", "ofs_primaryincidenttype", "ofs_customerasset", "ofs_primaryincidentdescription"]),
        section("Location", 1, ["ofs_functionallocation", ...ADDRESS]),
        // On the first tab, because the booking form embeds this tab (D24).
        section("Timeline", 1, [timeline()]),
      ]),
      tab("Service Tasks", [section("Service Tasks", 1, [lines("Service Tasks", "ofs_workorderservicetask", "tasks", "ofs_description")])]),
      tab("Products and Services", [section("Products", 1, [lines("Products", "ofs_workorderproduct", "products")]), section("Services", 1, [lines("Services", "ofs_workorderservice", "services")])]),
      tab("Incidents", [section("Incidents", 1, [grid("Work Order Incidents", "ofs_workorderincident", "ofs_workorder")])]),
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
    tabs: [tab("Tasks, Products and Services", [
      section("Service Tasks", 1, [lines("Service Tasks", "ofs_workorderservicetask", "tasks", "ofs_description")]),
      section("Products", 1, [lines("Products", "ofs_workorderproduct", "products")]),
      section("Services", 1, [lines("Services", "ofs_workorderservice", "services")]),
    ])],
  },
  {
    table: "ofs_workorderincident", name: "Work Order Incident",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_workorder", "ofs_incidenttype", "ofs_isprimary", "ofs_customerasset", "ofs_functionallocation", "ofs_estimatedduration", "ofs_resourcerequirement", "ofs_incidentresolved", "ofs_description"])]),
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
    table: "ofs_resourcerequirement", name: "Resource Requirement",
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_workorder", "ofs_status", "ofs_isprimary", "ofs_priority", "ofs_worklocation", "ofs_duration", "ofs_fromdate", "ofs_todate", "ofs_territory"])]),
      tab("Characteristics and Bookings", [section("Characteristics", 1, [grid("Characteristics", "ofs_requirementcharacteristic", "ofs_resourcerequirement")]), section("Bookings", 1, [grid("Bookings", "ofs_bookableresourcebooking", "ofs_resourcerequirement")])])],
  },
  {
    table: "ofs_bookableresourcebooking", name: "Bookable Resource Booking", header: ["ofs_bookingstatus", "ofs_resource"],
    // SR08: like Field Service's mobile booking form, the work order's details, timeline and tasks, products
    // and services each come through their own form component on their own tab. Notes are stored on the work order (D24).
    tabs: [tab("General", [
      section("Booking", 2, ["ofs_name", "ofs_resourcerequirement", "ofs_resource", "ofs_workorder", "ofs_bookingstatus", "ofs_duration", "ofs_starttime", "ofs_endtime", "ofs_crew"]),
      section("Visit", 2, ["ofs_actualarrivaltime", "ofs_actualendtime", "ofs_outcomenote"]),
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
      section("Visit", 1, ["ofs_workorder", "ofs_bookingstatus", "ofs_starttime", "ofs_endtime", "ofs_actualarrivaltime", "ofs_actualendtime", "ofs_outcomenote"]),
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
    tabs: [tab("General", [section("General", 2, ["ofs_name", "ofs_resourcetype", "ofs_userid", "ofs_contactid", "ofs_accountid", "ofs_timezone", "ofs_warehouse", "ownerid"])]),
      tab("Work Hours", [section("Work Hours Calendar", 1, [fieldControl("Work Hours Calendar", "ofs_timezone", "ofs_OpenFieldService.WorkHoursCalendar", "timeZone", 10)]),
        section("Work Hour Assignments", 1, [grid("Work Hour Assignments", "ofs_workhourassignment", "ofs_resource")]), section("Time Off", 1, [grid("Time Off Requests", "ofs_timeoffrequest", "ofs_resource")])]),
      tab("Categories and Characteristics", [section("Categories", 1, [grid("Resource Categories", "ofs_bookableresourcecategoryassn", "ofs_resource")]), section("Characteristics", 1, [grid("Characteristics", "ofs_bookableresourcecharacteristic", "ofs_resource")])]),
      // D44, D46: the territories the resource covers; a crew's members, and the crews a person is on.
      tab("Territories and Crews", [section("Territories", 1, [grid("Territories", "ofs_resourceterritory", "ofs_resource", { rows: 5 })]),
        section("Crew Members", 1, [grid("Crew Members", "ofs_bookableresourcegroup", "ofs_parentresource", { rows: 6 })]),
        section("Crews", 1, [grid("Crews", "ofs_bookableresourcegroup", "ofs_childresource", { rows: 5 })])])],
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
    tabs: [tab("Agreement", [section("Agreement", 2, ["ofs_name", "ofs_autogeneratewoforagreementbooking", "ofs_generatebookingdatesxmonthsinadvance", "ofs_generateagreementwoxdaysinadvance", "ofs_agreementrecordgeneration"])])] },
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
  simple("ofs_requirementresourcepreference", "Requirement Resource Preference", ["ofs_name", "ofs_bookableresource", "ofs_account", "ofs_workorder"]),
  simple("ofs_bookableresourcegroup", "Bookable Resource Group", ["ofs_name", "ofs_parentresource", "ofs_childresource", "ofs_crewmembertype", "ofs_fromdate", "ofs_todate"]),
);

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
  ["ofs_requirementresourcepreference", ["ofs_bookableresource"]],
  ["ofs_bookableresourcegroup", ["ofs_parentresource", "ofs_childresource", "ofs_crewmembertype", "ofs_fromdate", "ofs_todate"]],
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
  "ofs_agreementbookingsetup.ofs_preferredresource": "Bookable Resources Without Crews",
};

// Tabs added to standard tables' own forms, as Field Service adds its fields there (D44, D45).
// deploy-forms.mjs puts each tab on the named form, replacing it when it is already there.
export const STANDARD_FORM_TABS = [
  { table: "account", form: "Account", tab: tab("Field Service", [section("Field Service", 2, ["ofs_serviceterritory"]),
    section("Preferred Resources", 1, [grid("Preferred Resources", "ofs_requirementresourcepreference", "ofs_account", { rows: 5 })])]) },
  { table: "territory", form: "Information", tab: tab("Resources and Postal Codes", [section("Resources", 1, [grid("Resources", "ofs_resourceterritory", "ofs_territory")]),
    section("Postal Codes", 1, [grid("Postal Codes", "ofs_postalcode", "ofs_serviceterritory")])]) },
];
