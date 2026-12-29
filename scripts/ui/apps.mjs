// The two model-driven apps (SR07): a back-office app with Field Service's areas, and a
// technician app for Power Apps mobile. deploy-apps.mjs creates them with their site maps.

/** Work order forms shown inside the booking forms (SR08). */
const BOOKING_FORMS = ["Booking - Work Order", "Booking - Timeline", "Booking - Tasks, Products and Services"];
const sub = (table, title, viewName) => ({ table, title, viewName });
// A custom page. Its unique name was given by Power Apps when the page was created; the page itself
// is built in Power Apps Studio and ships in the solution (D37).
const page = (name, title) => ({ page: name, title });
// A table's list opened on one of its views, by the view's name: the site map can't name a view for a
// table, so this is a link to the list with the view's id.
const list = (table, title, viewName) => ({ list: table, title, viewName });
export const SCHEDULE_BOARD_PAGE = "ofs_scheduleboard_c9d37";
/** The schedule board's code component on its own page, showing only the crew planner (BL20.8). */
export const CREW_PLANNER_PAGE = "ofs_crewplanner_e1bf9";

export const APPS = [
  {
    uniqueName: "ofs_OpenFieldService",
    name: "Open Field Service",
    description: "Back office: dispatchers, coordinators and administrators (SR07).",
    areas: [
      { title: "Service", groups: [
        { title: "Work Orders", items: [page(SCHEDULE_BOARD_PAGE, "Schedule Board"), sub("ofs_workorder", "Work Orders"), sub("ofs_resourcerequirement", "Requirements"), sub("ofs_bookableresourcebooking", "Bookings"), sub("ofs_timeentry", "Time Entries")] },
        { title: "Customers", items: [sub("account", "Accounts"), sub("contact", "Contacts"), sub("ofs_functionallocation", "Functional Locations"), sub("ofs_customerasset", "Customer Assets")] },
        { title: "Agreements", items: [sub("ofs_agreement", "Agreements"), sub("ofs_agreementbookingdate", "Booking Dates")] },
        { title: "Billing", items: [sub("ofs_invoice", "Invoices")] },
      ] },
      // D53: the case part. Only the Customer Service role sees it: a company that doesn't use cases gives that role to nobody.
      { title: "Customer Service", groups: [
        { title: "Cases", items: [list("ofs_case", "Case Inbox", "Case Inbox"), sub("ofs_case", "Cases"), sub("ofs_knowledgearticle", "Knowledge Articles"), list("email", "Emails Not Linked to a Case", "Emails Not Linked to a Case")] },
        { title: "Settings", items: [list("queue", "Case Queues", "Case Queues"), sub("ofs_casecategory", "Case Categories")] },
      ] },
      { title: "Resources", groups: [
        { title: "Resources", items: [sub("ofs_bookableresource", "Resources"), list("ofs_bookableresource", "Crews", "Crews"), page(CREW_PLANNER_PAGE, "Crew Planner"), sub("ofs_bookableresourcecategory", "Categories"), sub("ofs_characteristic", "Characteristics"), sub("ofs_organizationalunit", "Organizational Units")] },
        { title: "Work Hours", items: [sub("ofs_workhourtemplate", "Work Hour Templates"), sub("ofs_timeoffrequest", "Time Off Requests"), sub("ofs_businessclosurecalendar", "Business Closure Calendars")] },
      ] },
      { title: "Settings", groups: [
        { title: "Work Orders", items: [sub("ofs_workordertype", "Work Order Types"), sub("ofs_workordersubstatus", "Work Order Substatuses"), sub("ofs_incidenttype", "Incident Types"), sub("ofs_servicetasktype", "Service Task Types"), sub("ofs_priority", "Priorities")] },
        { title: "Inspections", items: [list("ofs_workorderservicetask", "Inspections", "Inspections"), sub("ofs_inspection", "Inspection Templates")] },
        { title: "Territories", items: [sub("territory", "Territories"), sub("ofs_postalcode", "Postal Codes")] },
        { title: "Scheduling", items: [sub("ofs_bookingstatus", "Booking Statuses"), sub("ofs_requirementstatus", "Requirement Statuses"), sub("ofs_bookingsetupmetadata", "Booking Setup Metadata")] },
        { title: "Products", items: [sub("ofs_product", "Products"), sub("ofs_uomschedule", "Unit Groups"), sub("ofs_uom", "Units"), sub("ofs_warehouse", "Warehouses")] },
        { title: "Agreements", items: [sub("ofs_fieldservicesetting", "Field Service Settings"), sub("ofs_agreementsubstatus", "Agreement Substatuses")] },
      ] },
    ],
    // Child tables reached through forms and subgrids are added to the app too.
    extraTables: ["ofs_workorderincident", "ofs_workorderproduct", "ofs_workorderservice", "ofs_workorderservicetask", "ofs_requirementcharacteristic",
      "ofs_bookableresourcecategoryassn", "ofs_bookableresourcecharacteristic", "ofs_incidenttypeproduct", "ofs_incidenttypeservice",
      "ofs_incidenttypeservicetask", "ofs_incidenttypecharacteristic", "ofs_calendarrule", "ofs_workhourassignment", "ofs_businessclosure", "ofs_invoicedetail", "annotation", "systemuser", "team",
      "ofs_agreementbookingsetup", "ofs_agreementbookingincident", "ofs_agreementbookingproduct", "ofs_agreementbookingservice", "ofs_agreementbookingservicetask",
      "ofs_inspectiondefinition", "ofs_inspectionresponse", "ofs_inspectionattachment", "ofs_question", "ofs_questionresponse",
      "ofs_resourceterritory", "ofs_requirementresourcepreference", "ofs_bookableresourcegroup",
      "ofs_caseasset", "phonecall", "task", "mailbox"],
    // Main forms each table opens with here; listed so the technician forms stay out of the back office.
    // The booking form's form components (SR08) need their work order forms in the app.
    // D53: queues open with our Case Queue form, not Microsoft's.
    forms: { ofs_workorder: ["Work Order", ...BOOKING_FORMS], ofs_bookableresourcebooking: ["Bookable Resource Booking"], queue: ["Case Queue"] },
  },
  {
    uniqueName: "ofs_OpenFieldServiceMobile",
    name: "Open Field Service Mobile",
    description: "Technicians, on Power Apps mobile, also offline (SR07, SR08, D26).",
    areas: [
      { title: "My Work", groups: [
        // D52: the booking list is My work on phones and tablets (BL21.6).
        { title: "My Work", items: [sub("ofs_bookableresourcebooking", "My Work"), list("ofs_workorder", "Work Orders", "My Booked Work Orders"), sub("ofs_timeentry", "Time Entries"), sub("ofs_timeoffrequest", "Time Off")] },
        { title: "Customers", items: [sub("account", "Accounts"), sub("ofs_customerasset", "Customer Assets"), sub("ofs_functionallocation", "Functional Locations")] },
      ] },
    ],
    extraTables: ["ofs_workorderincident", "ofs_workorderproduct", "ofs_workorderservice", "ofs_workorderservicetask", "ofs_resourcerequirement",
      "ofs_bookableresource", "ofs_bookingstatus", "ofs_bookingsetupmetadata", "ofs_priority", "ofs_workordertype", "ofs_workordersubstatus",
      "ofs_incidenttype", "ofs_incidenttypeproduct", "ofs_incidenttypeservice", "ofs_incidenttypeservicetask", "ofs_servicetasktype",
      "ofs_product", "ofs_uom", "ofs_uomschedule", "ofs_warehouse", "contact", "annotation",
      "ofs_inspection", "ofs_inspectiondefinition", "ofs_inspectionresponse", "ofs_inspectionattachment",
      // D53: the case behind a work order and the incident type's articles, read-only.
      "ofs_case", "ofs_caseasset", "ofs_knowledgearticle", "ofs_casecategory"],
    // SR08: technicians get the phone-friendly forms.
    forms: { ofs_workorder: ["Technician", ...BOOKING_FORMS], ofs_bookableresourcebooking: ["Technician"] },
    // BL11.2: the lists show the technician's own bookings and the work orders they are booked on; the work order
    // list opens on My Booked Work Orders, with the other two in its view list.
    views: { ofs_bookableresourcebooking: ["My Bookings"], ofs_workorder: ["My Booked Work Orders", "My Assigned Work Orders", "My Completed Work Orders"] },
  },
];
