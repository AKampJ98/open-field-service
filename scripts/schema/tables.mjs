// Table and column definitions, from the approved table specifications in
// architecture/02-data-model/tables. Names are ofs_ plus Microsoft's logical name (D22).
// Choice values use the publisher prefix (D20). Calculated columns are created
// separately (calculated.mjs), because their formulas aren't plain column metadata.

import {
  table, text, memo, whole, minutes, decimal, float, money, yesNo, dateTime, dateOnly,
  choice, globalChoice, lookup, customer, CASCADE, REQUIRED, RECOMMENDED,
} from "./model.mjs";

const { referential, restrict, cascadeDelete, parental } = CASCADE;

const address = (requiredNote) => [
  text("ofs_address1", "Street 1", 250),
  text("ofs_address2", "Street 2", 250),
  text("ofs_address3", "Street 3", 250),
  text("ofs_city", "City", 80),
  text("ofs_stateorprovince", "State Or Province", 50),
  text("ofs_postalcode", "Postal Code", 20),
  text("ofs_country", "Country/Region", 80),
  float("ofs_latitude", "Latitude", 5, -90, 90),
  float("ofs_longitude", "Longitude", 5, -180, 180),
];

export const TABLES = [
  // ---------- Configuration ----------
  table({
    name: "ofs_workordertype", display: "Work Order Type", plural: "Work Order Types", ownership: "org",
    description: "Classifies work and decides whether a service account and a primary incident type are required (D05, D14, BL03.15).",
    columns: [
      yesNo("ofs_requireserviceaccount", "Require Service Account", true, REQUIRED),
      yesNo("ofs_incidentrequired", "Incident Required", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_workordersubstatus", display: "Work Order Substatus", plural: "Work Order Substatuses",
    description: "Extra detail on a work order's system status (D32).",
    columns: [
      globalChoice("ofs_systemstatus", "System Status", "ofs_systemstatus", REQUIRED),
      yesNo("ofs_defaultsubstatus", "Default Substatus", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_priority", display: "Priority", plural: "Priorities",
    description: "Priority of work orders and requirements, shown in colour on the schedule board. A higher value is more urgent.",
    columns: [
      whole("ofs_priorityvalue", "Priority Value", { min: 1, max: 100, ...REQUIRED }),
      choice("ofs_levelofimportance", "Level of Importance", ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]),
      text("ofs_prioritycolor", "Priority Color", 10),
    ],
  }),
  table({
    name: "ofs_requirementstatus", display: "Requirement Status", plural: "Requirement Statuses",
    description: "Configurable status of a resource requirement.",
    columns: [choice("ofs_status", "Requirement Status", ["Active", "Completed", "Canceled"], { defaultLabel: "Active", ...REQUIRED })],
  }),
  table({
    name: "ofs_bookingstatus", display: "Booking Status", plural: "Booking Statuses",
    description: "Configurable visit status and its effect on the work order (D10).",
    columns: [
      choice("ofs_status", "Status", ["Proposed", "Committed", "Canceled"], { defaultLabel: "Committed", ...REQUIRED }),
      choice("ofs_fieldservicestatus", "Field Service Status", ["Scheduled", "In Progress", "Completed", "Canceled"], REQUIRED),
      yesNo("ofs_statuscompletesworkorder", "Status Completes Work Order", true, REQUIRED),
      text("ofs_statuscolor", "Status Color", 100, RECOMMENDED),
      text("ofs_description", "Description", 100),
    ],
  }),
  table({
    name: "ofs_bookingsetupmetadata", display: "Booking Setup Metadata", plural: "Booking Setup Metadata",
    description: "Default statuses and duration that scheduling logic uses for work orders (D31).",
    primary: { name: "ofs_entitylogicalname", display: "Entity Logical Name", maxLength: 450, required: "required" },
    columns: [
      lookup("ofs_defaultbookingcommittedstatus", "Default Booking Committed Status", "ofs_bookingstatus", restrict, RECOMMENDED),
      lookup("ofs_defaultbookingcanceledstatus", "Default Booking Canceled Status", "ofs_bookingstatus", restrict, RECOMMENDED),
      lookup("ofs_defaultbookingcompletedstatus", "Default Booking Completed Status", "ofs_bookingstatus", restrict, RECOMMENDED),
      lookup("ofs_defaultrequirementactivestatus", "Default Requirement Active Status", "ofs_requirementstatus", restrict, RECOMMENDED),
      lookup("ofs_defaultrequirementcompletedstatus", "Default Requirement Completed Status", "ofs_requirementstatus", restrict, RECOMMENDED),
      lookup("ofs_defaultrequirementcanceledstatus", "Default Requirement Canceled Status", "ofs_requirementstatus", restrict, RECOMMENDED),
      minutes("ofs_defaultbookingduration", "Default Booking Duration"),
    ],
  }),
  table({
    name: "ofs_servicetasktype", display: "Service Task Type", plural: "Service Task Types",
    description: "Catalog of tasks a technician performs.",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "required" },
    columns: [
      memo("ofs_description", "Description", 2000), minutes("ofs_estimatedduration", "Estimated Duration"),
      yesNo("ofs_inspectionenabled", "Has Inspection", false, REQUIRED),
      lookup("ofs_inspection", "Inspection Template", "ofs_inspection", restrict),
    ],
  }),

  // ---------- Product catalog (D23) ----------
  table({
    name: "ofs_uomschedule", display: "Unit Group", plural: "Unit Groups", ownership: "org",
    description: "Related units of measure with one base unit (D23).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "required" },
    columns: [memo("ofs_description", "Description", 2000), text("ofs_baseuomname", "Base Unit Name", 100, REQUIRED)],
  }),
  table({
    name: "ofs_uom", display: "Unit", plural: "Units", ownership: "org",
    description: "A unit of measure within a unit group (D23).",
    columns: [
      lookup("ofs_uomscheduleid", "Unit Schedule", "ofs_uomschedule", cascadeDelete, REQUIRED),
      lookup("ofs_baseuom", "Base Unit", "ofs_uom", restrict, REQUIRED),
      decimal("ofs_quantity", "Quantity", 5, 0, 10000000000, REQUIRED),
      yesNo("ofs_isschedulebaseuom", "Is Schedule Base Unit", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_product", search: true, display: "Product", plural: "Products", ownership: "org",
    description: "A part or service in the catalog (D23). Product ID holds the ERP item number (D35).",
    columns: [
      text("ofs_productnumber", "Product ID", 100, REQUIRED),
      memo("ofs_description", "Description", 2000),
      lookup("ofs_defaultuomscheduleid", "Unit Group", "ofs_uomschedule", restrict, REQUIRED),
      lookup("ofs_defaultuomid", "Default Unit", "ofs_uom", restrict, REQUIRED),
      whole("ofs_quantitydecimal", "Decimals Supported", { min: 0, max: 5, ...REQUIRED }),
      money("ofs_price", "List Price"),
      choice("ofs_fieldserviceproducttype", "Field Service Product Type", ["Inventory", "Non-Inventory", "Service"], REQUIRED),
    ],
  }),

  // ---------- Incident types (D11) ----------
  table({
    name: "ofs_incidenttype", display: "Incident Type", plural: "Incident Types",
    description: "Classifies an issue and templates its products, services, tasks and characteristics (D11, D36).",
    columns: [
      memo("ofs_description", "Description", 8000),
      minutes("ofs_estimatedduration", "Estimated Duration"),
      lookup("ofs_defaultworkordertype", "Default Work Order Type", "ofs_workordertype", referential),
      yesNo("ofs_copyincidentitemstoagreement", "Copy Incident Items to Agreement", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_incidenttypeproduct", display: "Incident Type Product", plural: "Incident Type Products",
    description: "A product an incident type normally uses, copied to the work order (D11).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", parental, REQUIRED),
      lookup("ofs_product", "Product", "ofs_product", restrict, REQUIRED),
      lookup("ofs_unit", "Unit", "ofs_uom", restrict, REQUIRED),
      decimal("ofs_quantity", "Quantity", 2, 0, 1000000000, REQUIRED),
      memo("ofs_description", "Description", 2000),
      whole("ofs_lineorder", "Line Order"),
    ],
  }),
  table({
    name: "ofs_incidenttypeservice", display: "Incident Type Service", plural: "Incident Type Services",
    description: "A service an incident type normally needs, copied to the work order (D11).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", parental, REQUIRED),
      lookup("ofs_service", "Service", "ofs_product", restrict, REQUIRED),
      lookup("ofs_unit", "Unit", "ofs_uom", restrict, REQUIRED),
      minutes("ofs_duration", "Duration", REQUIRED),
      memo("ofs_description", "Description", 2000),
      whole("ofs_lineorder", "Line Order"),
    ],
  }),
  table({
    name: "ofs_incidenttypeservicetask", display: "Incident Type Service Task", plural: "Incident Type Service Tasks",
    description: "A task an incident type requires, copied to the work order (D11).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", parental, REQUIRED),
      lookup("ofs_tasktype", "Task Type", "ofs_servicetasktype", restrict, REQUIRED),
      minutes("ofs_estimatedduration", "Estimated Duration"),
      memo("ofs_description", "Description", 2000),
      whole("ofs_lineorder", "Line Order"),
      yesNo("ofs_inspectionenabled", "Has Inspection", false, REQUIRED),
      lookup("ofs_inspection", "Inspection Template", "ofs_inspection", referential),
    ],
  }),

  // ---------- Characteristics (D36) ----------
  table({
    name: "ofs_characteristic", display: "Characteristic", plural: "Characteristics",
    description: "A skill or certification a resource can have and a job can need (D36).",
    columns: [
      choice("ofs_characteristictype", "Characteristic Type", ["Skill", "Certification"], { defaultLabel: "Skill", ...REQUIRED }),
      text("ofs_description", "Description", 100),
    ],
  }),
  table({
    name: "ofs_incidenttypecharacteristic", display: "Incident Type Characteristic", plural: "Incident Type Characteristics",
    description: "A characteristic a job of this incident type needs, copied to the requirement (D36).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", parental, REQUIRED),
      lookup("ofs_characteristic", "Characteristic", "ofs_characteristic", restrict, REQUIRED),
    ],
  }),

  // ---------- Customers, locations and assets ----------
  table({
    name: "ofs_functionallocation", display: "Functional Location", plural: "Functional Locations", notes: true,
    description: "A customer or internal service site, such as a building or room.",
    primary: { name: "ofs_name", display: "Name", maxLength: 60, required: "required" },
    columns: [lookup("ofs_parentfunctionallocation", "Parent Functional Location", "ofs_functionallocation", referential), ...address()],
    manyToMany: [{ name: "ofs_ofs_functionallocation_account", other: "account", display: "Accounts" }],
  }),
  table({
    name: "ofs_customerasset", display: "Customer Asset", plural: "Customer Assets", notes: true, search: true,
    description: "A piece of equipment with a service history across moves.",
    columns: [
      text("ofs_assettag", "Asset Tag", 100),
      lookup("ofs_account", "Account", "account", referential),
      lookup("ofs_functionallocation", "Functional Location", "ofs_functionallocation", referential),
      lookup("ofs_parentasset", "Parent Asset", "ofs_customerasset", restrict),
      lookup("ofs_masterasset", "Top-Level Asset", "ofs_customerasset", referential),
    ],
  }),

  // ---------- Resources (D07, D33, D36) ----------
  table({
    name: "ofs_bookableresource", display: "Bookable Resource", plural: "Bookable Resources",
    description: "A user, contact, account, equipment, facility, generic resource or crew that can be booked (D07, D46).",
    columns: [
      // Crew comes after the first six labels, so their values stay as they were (D46).
      choice("ofs_resourcetype", "Resource Type", ["Generic", "Contact", "User", "Equipment", "Account", "Facility", "Crew"], { defaultLabel: "User", ...REQUIRED }),
      lookup("ofs_userid", "User", "systemuser", referential),
      lookup("ofs_contactid", "Contact", "contact", referential),
      lookup("ofs_accountid", "Account", "account", referential),
      whole("ofs_timezone", "Time Zone", { format: "TimeZone", min: -1500, max: 1500, ...REQUIRED }),
      lookup("ofs_warehouse", "Warehouse", "ofs_warehouse", referential), // D50: the resource's default warehouse
      // D52: where travel to the first job starts and from the last job ends, as Field Service's msdyn_startlocation / msdyn_endlocation.
      choice("ofs_startlocation", "Start Location", ["Resource Address", "Organizational Unit Address", "Location Agnostic"], { defaultLabel: "Location Agnostic", ...REQUIRED }),
      choice("ofs_endlocation", "End Location", ["Resource Address", "Organizational Unit Address", "Location Agnostic"], { defaultLabel: "Location Agnostic", ...REQUIRED }),
      lookup("ofs_organizationalunit", "Organizational Unit", "ofs_organizationalunit", referential),
    ],
  }),
  table({
    name: "ofs_bookableresourcecategory", display: "Bookable Resource Category", plural: "Bookable Resource Categories",
    description: "A resource category, such as Electrician (D33).",
    columns: [text("ofs_description", "Description", 100)],
  }),
  table({
    name: "ofs_bookableresourcecategoryassn", display: "Bookable Resource Category Assn", plural: "Bookable Resource Category Assns",
    description: "Gives a resource a category (D33).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_resource", "Resource", "ofs_bookableresource", cascadeDelete, REQUIRED),
      lookup("ofs_resourcecategory", "Resource Category", "ofs_bookableresourcecategory", restrict, REQUIRED),
    ],
  }),
  table({
    name: "ofs_bookableresourcecharacteristic", display: "Bookable Resource Characteristic", plural: "Bookable Resource Characteristics",
    description: "Gives a resource a characteristic (D36).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_resource", "Resource", "ofs_bookableresource", cascadeDelete, REQUIRED),
      lookup("ofs_characteristic", "Characteristic", "ofs_characteristic", restrict, REQUIRED),
    ],
  }),
  // Crews (D46): who is on a crew, from and to a day.
  table({
    name: "ofs_bookableresourcegroup", display: "Bookable Resource Group", plural: "Bookable Resource Groups",
    description: "One person's membership of a crew, from and to a day, and whether they lead it (D46, BL20).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_parentresource", "Parent Resource", "ofs_bookableresource", parental, REQUIRED),
      lookup("ofs_childresource", "Child Resource", "ofs_bookableresource", restrict, REQUIRED),
      dateOnly("ofs_fromdate", "From Date"),
      dateOnly("ofs_todate", "To Date"),
      choice("ofs_crewmembertype", "Crew Member Type", ["Leader", "Member"], { defaultLabel: "Member", ...REQUIRED }),
    ],
  }),

  // ---------- Territories (D44) ----------
  table({
    name: "ofs_resourceterritory", display: "Resource Territory", plural: "Resource Territories",
    description: "Puts a resource in a territory (D44, BL18).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_resource", "Resource", "ofs_bookableresource", parental, REQUIRED),
      lookup("ofs_territory", "Territory", "territory", restrict, REQUIRED),
    ],
  }),
  table({
    name: "ofs_postalcode", display: "Postal Code", plural: "Postal Codes",
    description: "Maps a postal code to a territory, so work orders there get it (D44, BL18.2).",
    columns: [
      text("ofs_country", "Country/Region", 80),
      lookup("ofs_serviceterritory", "Service Territory", "territory", cascadeDelete, REQUIRED),
    ],
  }),

  // ---------- Organizational units (D25 reversed by D52) ----------
  table({
    name: "ofs_organizationalunit", display: "Organizational Unit", plural: "Organizational Units", ownership: "org",
    description: "A depot or office with an address, where a resource can start and end the day (D52).",
    columns: [...address()],
  }),

  // ---------- Warehouses (D50) ----------
  table({
    name: "ofs_warehouse", display: "Warehouse", plural: "Warehouses",
    description: "A place products are taken from, such as a depot or a technician's van: a resource's default warehouse and a work order product's (D50).",
    columns: [memo("ofs_description", "Description", 2000)],
  }),

  // ---------- Preferred resources (D45) ----------
  table({
    name: "ofs_requirementresourcepreference", display: "Requirement Resource Preference", plural: "Requirement Resource Preferences",
    description: "A customer's or a job's preferred technician, shown with a heart in Find availability (D45, BL19), or a restricted one who never gets the job (D52, BL21).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_bookableresource", "Bookable Resource", "ofs_bookableresource", restrict, REQUIRED),
      lookup("ofs_account", "Account", "account", cascadeDelete),
      lookup("ofs_workorder", "Work Order", "ofs_workorder", referential),
      // D52: Field Service's Preference Type; Restricted keeps the technician off the job.
      choice("ofs_preferencetype", "Preference Type", ["Preferred", "Restricted"], { defaultLabel: "Preferred", ...REQUIRED }),
    ],
  }),

  // ---------- Work hours (D03) ----------
  table({
    name: "ofs_businessclosurecalendar", display: "Business Closure Calendar", plural: "Business Closure Calendars",
    description: "A holiday list for a country or unit (D03).",
    columns: [text("ofs_description", "Description", 200)],
  }),
  table({
    name: "ofs_businessclosure", display: "Business Closure", plural: "Business Closures",
    description: "One holiday or closure, in the resource's local time (D03).",
    columns: [
      lookup("ofs_businessclosurecalendar", "Business Closure Calendar", "ofs_businessclosurecalendar", parental, REQUIRED),
      dateTime("ofs_starttime", "Start Time", "TimeZoneIndependent", REQUIRED),
      dateTime("ofs_endtime", "End Time", "TimeZoneIndependent", REQUIRED),
    ],
  }),
  table({
    name: "ofs_workhourtemplate", display: "Work Hour Template", plural: "Work Hour Templates",
    description: "A repeating work pattern of a number of days, with its holiday calendar (D03).",
    columns: [
      text("ofs_description", "Description", 200),
      whole("ofs_repeateverydays", "Repeats Every (days)", { min: 1, max: 365, ...REQUIRED }),
      dateOnly("ofs_cyclestart", "Cycle Start", REQUIRED),
      lookup("ofs_businessclosurecalendar", "Business Closure Calendar", "ofs_businessclosurecalendar", restrict),
    ],
  }),
  table({
    name: "ofs_calendarrule", display: "Calendar Rule", plural: "Calendar Rules",
    description: "One block of working time in a template's cycle (D03).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_workhourtemplate", "Work Hour Template", "ofs_workhourtemplate", parental, REQUIRED),
      whole("ofs_startday", "Start Day", { min: 1, max: 365, ...REQUIRED }),
      whole("ofs_endday", "End Day", { min: 1, max: 365 }),
      globalChoice("ofs_starttime", "Start Time", "ofs_timeofday", { defaultLabel: "08:00", ...REQUIRED }),
      globalChoice("ofs_endtime", "End Time", "ofs_timeofday", { defaultLabel: "16:00", ...REQUIRED }),
    ],
  }),
  table({
    name: "ofs_workhourassignment", display: "Work Hour Assignment", plural: "Work Hour Assignments",
    description: "The template a resource follows from a date (D03, D21).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_resource", "Resource", "ofs_bookableresource", cascadeDelete, REQUIRED),
      lookup("ofs_workhourtemplate", "Work Hour Template", "ofs_workhourtemplate", restrict, REQUIRED),
      dateOnly("ofs_startdate", "Start Date", REQUIRED),
      dateOnly("ofs_enddate", "End Date"),
    ],
  }),
  table({
    name: "ofs_timeoffrequest", display: "Time Off Request", plural: "Time Off Requests",
    description: "Time a resource is away, whole days or hours, with no approval (D03).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_resource", "Resource", "ofs_bookableresource", cascadeDelete, REQUIRED),
      dateTime("ofs_starttime", "Start Time", "TimeZoneIndependent", REQUIRED),
      dateTime("ofs_endtime", "End Time", "TimeZoneIndependent", REQUIRED),
    ],
  }),

  // ---------- Work orders ----------
  table({
    name: "ofs_workorder", display: "Work Order", plural: "Work Orders", notes: true,
    description: "One customer job across one or more visits.",
    primary: { name: "ofs_name", display: "Work Order Number", maxLength: 50, required: "none", autoNumber: "WO-{SEQNUM:6}" },
    columns: [
      lookup("ofs_workordertype", "Work Order Type", "ofs_workordertype", restrict, REQUIRED),
      lookup("ofs_serviceaccount", "Service Account", "account", restrict),
      lookup("ofs_billingaccount", "Billing Account", "account", restrict),
      lookup("ofs_serviceterritory", "Service Territory", "territory", referential),
      lookup("ofs_reportedbycontact", "Reported By Contact", "contact", restrict),
      memo("ofs_workordersummary", "Work Order Summary", 8000),
      lookup("ofs_functionallocation", "Functional Location", "ofs_functionallocation", restrict),
      ...address(),
      lookup("ofs_primaryincidenttype", "Primary Incident Type", "ofs_incidenttype", restrict),
      memo("ofs_primaryincidentdescription", "Primary Incident Description", 8000),
      minutes("ofs_primaryincidentestimatedduration", "Primary Incident Estimated Duration"),
      lookup("ofs_customerasset", "Primary Incident Customer Asset", "ofs_customerasset", restrict),
      lookup("ofs_priority", "Priority", "ofs_priority", restrict),
      globalChoice("ofs_systemstatus", "System Status", "ofs_systemstatus", { defaultLabel: "Unscheduled", ...REQUIRED }),
      lookup("ofs_substatus", "Substatus", "ofs_workordersubstatus", restrict, RECOMMENDED),
      dateTime("ofs_completedon", "Completed On", "UserLocal"),
      dateTime("ofs_timeclosed", "Closed On", "UserLocal"),
      lookup("ofs_closedby", "Closed By", "systemuser", referential),
      lookup("ofs_agreement", "Agreement", "ofs_agreement", referential),
      // D53: the case the work order came from, as Field Service's msdyn_servicerequest. Deleting the case clears it.
      lookup("ofs_servicerequest", "Case", "ofs_case", referential),
    ],
  }),
  table({
    name: "ofs_workorderincident", display: "Work Order Incident", plural: "Work Order Incidents",
    description: "One issue on a work order, optionally for its own asset (D11).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict, REQUIRED),
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", restrict, REQUIRED),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", restrict),
      lookup("ofs_functionallocation", "Functional Location", "ofs_functionallocation", referential),
      lookup("ofs_resourcerequirement", "Resource Requirement", "ofs_resourcerequirement", referential),
      yesNo("ofs_isprimary", "Is Primary", false, REQUIRED),
      memo("ofs_description", "Description", 8000),
      minutes("ofs_estimatedduration", "Estimated Duration"),
      yesNo("ofs_incidentresolved", "Incident Resolved", false, REQUIRED),
      lookup("ofs_agreementbookingincident", "Agreement Booking Incident", "ofs_agreementbookingincident", referential),
    ],
  }),

  // ---------- Scheduling (D08–D10) ----------
  table({
    name: "ofs_resourcerequirement", display: "Resource Requirement", plural: "Resource Requirements",
    description: "Demand a work order needs scheduled (D08).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "recommended" },
    columns: [
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict),
      yesNo("ofs_isprimary", "Is Primary", false, REQUIRED),
      minutes("ofs_duration", "Duration"),
      dateOnly("ofs_fromdate", "From Date"),
      dateOnly("ofs_todate", "To Date"),
      choice("ofs_worklocation", "Work Location", ["Onsite", "Facility", "Location Agnostic"], { defaultLabel: "Onsite", ...REQUIRED }),
      lookup("ofs_status", "Status", "ofs_requirementstatus", restrict, REQUIRED),
      lookup("ofs_priority", "Priority", "ofs_priority", restrict),
      lookup("ofs_territory", "Territory", "territory", referential),
      // D52, BL21: flexible planning. The technician picks the time, by To Date.
      lookup("ofs_assignedto", "Assigned To", "ofs_bookableresource", referential),
      dateTime("ofs_assignedon", "Assigned On", "UserLocal"),
      yesNo("ofs_openforpickup", "Open for Pickup", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_requirementcharacteristic", display: "Requirement Characteristic", plural: "Requirement Characteristics",
    description: "A characteristic the booked resource must have (D36).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_resourcerequirement", "Resource Requirement", "ofs_resourcerequirement", parental, REQUIRED),
      lookup("ofs_characteristic", "Characteristic", "ofs_characteristic", restrict, REQUIRED),
      lookup("ofs_workorderincident", "Work Order Incident", "ofs_workorderincident", referential),
    ],
  }),
  table({
    name: "ofs_bookableresourcebooking", display: "Bookable Resource Booking", plural: "Bookable Resource Bookings",
    description: "One resource, one interval, one requirement: a visit (D02, D08).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_resourcerequirement", "Resource Requirement", "ofs_resourcerequirement", restrict, REQUIRED),
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict),
      lookup("ofs_resource", "Resource", "ofs_bookableresource", restrict, REQUIRED),
      lookup("ofs_bookingstatus", "Booking Status", "ofs_bookingstatus", restrict, RECOMMENDED),
      dateTime("ofs_starttime", "Start Time", "UserLocal", REQUIRED),
      dateTime("ofs_endtime", "End Time", "UserLocal", REQUIRED),
      minutes("ofs_duration", "Duration"),
      dateTime("ofs_actualarrivaltime", "Actual Arrival Time", "UserLocal"),
      dateTime("ofs_actualendtime", "Actual End Time", "UserLocal"),
      memo("ofs_outcomenote", "Outcome Note", 2000),
      lookup("ofs_crew", "Crew", "ofs_bookableresource", referential),
      // D52, BL21: who chose the time. The board and forms leave the default; the technician app and agreements set theirs.
      choice("ofs_plannedby", "Planned By", ["Office", "Technician", "Agreement"], { defaultLabel: "Office", ...REQUIRED }),
      // D52, BL21.19: the drive to the visit from Azure Maps, saved in the background. Empty: the screens show the estimate (BL21.11).
      minutes("ofs_estimatedtravelduration", "Estimated Travel Duration", { description: "The drive to this visit from Azure Maps, with traffic, plus the Start-up Minutes. Filled by the system when Azure Maps Drive Times is on in Field Service Settings." }),
      decimal("ofs_estimatedtraveldistance", "Estimated Travel Distance", 1, 0, 100000, { description: "Kilometers by road to this visit, from Azure Maps. Filled by the system when Azure Maps Drive Times is on in Field Service Settings." }),
    ],
  }),

  // ---------- Work order lines (D11) ----------
  table({
    name: "ofs_workorderproduct", display: "Work Order Product", plural: "Work Order Products",
    description: "A product estimated or used on a job (D11).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "required" },
    columns: [
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict, REQUIRED),
      lookup("ofs_product", "Product", "ofs_product", restrict, REQUIRED),
      lookup("ofs_unit", "Unit", "ofs_uom", restrict, REQUIRED),
      globalChoice("ofs_linestatus", "Line Status", "ofs_linestatus", { defaultLabel: "Estimated", ...REQUIRED }),
      decimal("ofs_estimatequantity", "Estimate Quantity", 2, 0, 1000000000),
      decimal("ofs_quantity", "Quantity", 2, 0, 1000000000, REQUIRED),
      decimal("ofs_qtytobill", "Quantity To Bill", 2, 0, 1000000000),
      money("ofs_unitamount", "Unit Amount"),
      decimal("ofs_discountpercent", "Discount %", 2, 0, 100),
      lookup("ofs_workorderincident", "Work Order Incident", "ofs_workorderincident", referential),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", restrict),
      lookup("ofs_booking", "Booking", "ofs_bookableresourcebooking", restrict),
      memo("ofs_description", "Description", 2000),
      whole("ofs_lineorder", "Line Order"),
      lookup("ofs_agreementbookingproduct", "Agreement Booking Product", "ofs_agreementbookingproduct", referential),
      lookup("ofs_warehouse", "Warehouse", "ofs_warehouse", restrict), // D50
    ],
  }),
  table({
    name: "ofs_workorderservice", display: "Work Order Service", plural: "Work Order Services",
    description: "A service estimated or delivered on a job (D11).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "required" },
    columns: [
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict, REQUIRED),
      lookup("ofs_service", "Service", "ofs_product", restrict, REQUIRED),
      lookup("ofs_unit", "Unit", "ofs_uom", restrict, REQUIRED),
      globalChoice("ofs_linestatus", "Line Status", "ofs_linestatus", { defaultLabel: "Estimated", ...REQUIRED }),
      // Plain minutes, not Duration format: formula columns can't read Duration columns (Total Amount).
      whole("ofs_estimateduration", "Estimate Duration", { min: 0, description: "Minutes." }),
      whole("ofs_duration", "Duration", { min: 0, description: "Minutes." }),
      whole("ofs_durationtobill", "Duration To Bill", { min: 0, description: "Minutes. Empty bills Duration; 0 bills nothing (BL08.11)." }),
      money("ofs_unitamount", "Unit Amount"),
      decimal("ofs_discountpercent", "Discount %", 2, 0, 100),
      lookup("ofs_workorderincident", "Work Order Incident", "ofs_workorderincident", referential),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", restrict),
      lookup("ofs_booking", "Booking", "ofs_bookableresourcebooking", restrict),
      memo("ofs_description", "Description", 2000),
      whole("ofs_lineorder", "Line Order"),
      lookup("ofs_agreementbookingservice", "Agreement Booking Service", "ofs_agreementbookingservice", referential),
    ],
  }),
  table({
    name: "ofs_workorderservicetask", display: "Work Order Service Task", plural: "Work Order Service Tasks",
    description: "A task the technician must do on a job.",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict, REQUIRED),
      lookup("ofs_tasktype", "Task Type", "ofs_servicetasktype", restrict, REQUIRED),
      lookup("ofs_workorderincident", "Work Order Incident", "ofs_workorderincident", referential),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", restrict),
      lookup("ofs_booking", "Booking", "ofs_bookableresourcebooking", restrict),
      minutes("ofs_estimatedduration", "Estimated Duration"),
      minutes("ofs_actualduration", "Actual Duration"),
      decimal("ofs_percentcomplete", "% Complete", 2, 0, 100),
      memo("ofs_description", "Description", 2000),
      whole("ofs_lineorder", "Line Order"),
      lookup("ofs_agreementbookingservicetask", "Agreement Booking Service Task", "ofs_agreementbookingservicetask", referential),
      // Inspections (D42, BL17)
      yesNo("ofs_inspectionenabled", "Has Inspection", false, REQUIRED),
      lookup("ofs_inspection", "Inspection Template", "ofs_inspection", referential),
      lookup("ofs_inspectiondefinitionid", "Inspection Template Version", "ofs_inspectiondefinition", referential),
      lookup("ofs_inspectionresponseid", "Inspection Response", "ofs_inspectionresponse", referential),
      choice("ofs_inspectiontaskresult", "Result", ["Pass", "Fail", "Partial Success", "NA"]),
    ],
  }),

  // ---------- Time registration (D16) ----------
  table({
    name: "ofs_timeentry", display: "Time Entry", plural: "Time Entries", audit: true,
    description: "Labor or other time a resource records, usually for a visit (D16). Audited.",
    primary: { name: "ofs_description", display: "Description", maxLength: 100, required: "none" },
    columns: [
      dateTime("ofs_start", "Start", "UserLocal", REQUIRED),
      dateTime("ofs_end", "End", "UserLocal"),
      minutes("ofs_duration", "Duration", REQUIRED),
      choice("ofs_type", "Type", ["Work", "Absence", "Vacation", "Overtime", "On Break", "Travel"], { defaultLabel: "Work", ...REQUIRED }),
      choice("ofs_entrystatus", "Entry Status", ["Draft", "Returned", "Approved", "Submitted", "Cancelled"], { defaultLabel: "Draft" }),
      lookup("ofs_bookableresourcebooking", "Bookable Resource Booking", "ofs_bookableresourcebooking", restrict),
      lookup("ofs_bookableresource", "Bookable Resource", "ofs_bookableresource", restrict, REQUIRED),
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict),
      text("ofs_externaldescription", "External Comments", 100),
    ],
  }),

  // ---------- Invoice basis (D35) ----------
  table({
    name: "ofs_invoice", display: "Invoice", plural: "Invoices",
    description: "The invoice basis for one posted work order, exported to the ERP (D35).",
    primary: { name: "ofs_name", display: "Name", maxLength: 300, required: "required" },
    statusReasons: { active: ["New"], inactive: ["Transferred", "Canceled"] },
    columns: [
      text("ofs_invoicenumber", "Invoice ID", 100, { autoNumber: "INV-{SEQNUM:6}" }),
      customer("ofs_customerid", "Customer", restrict, REQUIRED),
      lookup("ofs_workorder", "Work Order", "ofs_workorder", restrict, REQUIRED),
      dateOnly("ofs_datedelivered", "Date Delivered"),
      memo("ofs_description", "Description", 2000),
    ],
  }),
  table({
    name: "ofs_invoicedetail", display: "Invoice Product", plural: "Invoice Products",
    description: "One line to bill, copied from a used work order line (D35).",
    primary: { name: "ofs_invoicedetailname", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_invoiceid", "Invoice ID", "ofs_invoice", parental, REQUIRED),
      whole("ofs_lineitemnumber", "Line Item Number", REQUIRED),
      lookup("ofs_productid", "Existing Product", "ofs_product", restrict, REQUIRED),
      memo("ofs_description", "Description", 2000),
      decimal("ofs_quantity", "Quantity", 5, 0, 1000000000, REQUIRED),
      lookup("ofs_uomid", "Unit", "ofs_uom", restrict, REQUIRED),
      money("ofs_priceperunit", "Price Per Unit"),
      money("ofs_manualdiscountamount", "Manual Discount"),
    ],
  }),

  // ---------- Agreements (D41) ----------
  table({
    name: "ofs_fieldservicesetting", display: "Field Service Setting", plural: "Field Service Settings", ownership: "org",
    description: "Company-wide settings: agreements (D41, BL16), and geocoding and travel time (D52, BL21).",
    columns: [
      whole("ofs_generatebookingdatesxmonthsinadvance", "Generate Booking Dates X Months In Advance", { min: 1, max: 60, ...REQUIRED }),
      whole("ofs_generateagreementwoxdaysinadvance", "Generate Agreement WO X Days In Advance", { min: 0, max: 365 }),
      dateTime("ofs_agreementrecordgeneration", "Agreement Record Generation Timing", "TimeZoneIndependent"),
      yesNo("ofs_autogeneratewoforagreementbooking", "Auto Generate WO for Agreement Booking", true, REQUIRED),
      // The yes/no settings of D52 are optional: a settings row from before them has them empty, which counts as No, and
      // a required empty one would stop the form from being saved.
      // D52, BL21.10: geocoding through the company's own Azure Maps account. Field Service's msdyn_autogeocodeaddresses;
      // the key is a secured column only administrators read, used on the server only.
      yesNo("ofs_autogeocodeaddresses", "Auto Geo Code Addresses", false),
      text("ofs_azuremapskey", "Azure Maps Key", 200, { secured: true, description: "The company's Azure Maps subscription key. Secured: only administrators with the Open Field Service - Maps Key profile read it, and only the server uses it." }),
      // D52, BL21.11: the travel estimate. Empty numbers use the defaults in brackets.
      yesNo("ofs_calculatetravel", "Calculate Travel", false),
      yesNo("ofs_azuremapsdrivetimes", "Azure Maps Drive Times", false, { description: "No: travel is estimated from the straight line, free. Yes: the drive to each new or changed visit comes from Azure Maps, by road and with traffic. Azure charges for routes after the free ones each month. Needs Calculate Travel and an Azure Maps key." }),
      decimal("ofs_traveldetourfactor", "Detour Factor", 2, 1, 3, { description: "Road distance ÷ straight-line distance (1.3)." }),
      whole("ofs_travelstartupminutes", "Start-up Minutes", { min: 0, max: 120, description: "Minutes added to each trip to park and get going (5)." }),
      whole("ofs_travelspeednear", "Speed for the First 10 km", { min: 5, max: 200, description: "Average km/h for the first 10 km of a trip (40)." }),
      whole("ofs_travelspeedfar", "Speed After That", { min: 5, max: 200, description: "Average km/h beyond the first 10 km (90)." }),
      whole("ofs_travelallowance", "Allowance for Jobs Without a Location", { min: 0, max: 480, description: "Minutes of travel counted before a job whose location isn't known (30)." }),
      // D52, BL21.14–BL21.15: assigned jobs and pickup on or off for the company, and the status Start now sets.
      yesNo("ofs_assignedjobsandpickup", "Assigned Jobs and Pickup", false, { description: "Yes: jobs can be assigned to a technician or opened for pickup. No: the board and the technician app work with bookings only." }),
      lookup("ofs_startnowstatus", "Start Now Status", "ofs_bookingstatus", restrict, { description: "The booking status a visit gets when the technician presses Start now. Empty: In Progress." }),
    ],
  }),
  table({
    name: "ofs_agreementsubstatus", display: "Agreement Substatus", plural: "Agreement Substatuses",
    description: "Extra detail on an agreement's system status (D41).",
    columns: [
      globalChoice("ofs_systemstatus", "System Status", "ofs_agreementsystemstatus", REQUIRED),
      yesNo("ofs_defaultsubstatus", "Default Substatus", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_agreement", display: "Agreement", plural: "Agreements", notes: true,
    description: "Recurring work for a customer between two dates; generates work orders (D41, BL16).",
    primary: { name: "ofs_name", display: "Agreement Number", maxLength: 100, required: "none", autoNumber: "AGR-{SEQNUM:6}" },
    columns: [
      lookup("ofs_serviceaccount", "Service Account", "account", restrict, REQUIRED),
      lookup("ofs_billingaccount", "Billing Account", "account", restrict),
      dateOnly("ofs_startdate", "Start Date", REQUIRED),
      dateOnly("ofs_enddate", "End Date", REQUIRED),
      globalChoice("ofs_systemstatus", "System Status", "ofs_agreementsystemstatus", { defaultLabel: "Estimate", ...REQUIRED }),
      lookup("ofs_substatus", "Substatus", "ofs_agreementsubstatus", restrict),
      text("ofs_description", "Description", 200),
      memo("ofs_agreementdetails", "Agreement Details", 4000),
      dateTime("ofs_agreementrecordgeneration", "Record Generation Time", "TimeZoneIndependent"),
      dateOnly("ofs_datecanceled", "Date Canceled"),
    ],
  }),
  table({
    name: "ofs_agreementbookingsetup", display: "Agreement Booking Setup", plural: "Agreement Booking Setups",
    description: "One kind of recurring visit on an agreement: how often, and what its work orders contain (D41).",
    columns: [
      lookup("ofs_agreement", "Agreement", "ofs_agreement", parental, REQUIRED),
      text("ofs_description", "Description", 200),
      lookup("ofs_workordertype", "Work Order Type", "ofs_workordertype", restrict, REQUIRED),
      lookup("ofs_priority", "Priority", "ofs_priority", restrict),
      memo("ofs_workordersummary", "Work Order Summary", 8000),
      choice("ofs_worklocation", "Work Location", ["Onsite", "Facility", "Location Agnostic"], { defaultLabel: "Onsite", ...REQUIRED }),
      memo("ofs_recurrencesettings", "Recurrence Settings", 4000),
      yesNo("ofs_autogeneratewo", "Auto Generate Work Order", true, REQUIRED),
      whole("ofs_generatewodaysinadvance", "Generate Work Order Days In Advance", { min: 0, max: 365 }),
      dateOnly("ofs_postponegenerationuntil", "Postpone Generation Until"),
      yesNo("ofs_autogeneratebooking", "Auto Generate Booking", false, REQUIRED),
      lookup("ofs_preferredresource", "Preferred Resource", "ofs_bookableresource", referential),
      dateTime("ofs_preferredstarttime", "Preferred Start Time", "TimeZoneIndependent"),
      minutes("ofs_estimatedduration", "Estimated Duration"),
      whole("ofs_prebookingflexibility", "Pre Booking Flexibility", { min: 0, max: 365, description: "Days." }),
      whole("ofs_postbookingflexibility", "Post Booking Flexibility", { min: 0, max: 365, description: "Days." }),
      dateTime("ofs_timewindowstart", "Time Window Start", "TimeZoneIndependent"),
      dateTime("ofs_timewindowend", "Time Window End", "TimeZoneIndependent"),
    ],
  }),
  table({
    name: "ofs_agreementbookingdate", display: "Agreement Booking Date", plural: "Agreement Booking Dates",
    description: "One planned visit of an agreement booking setup, and its generated work order (D41).",
    columns: [
      lookup("ofs_agreement", "Agreement", "ofs_agreement", referential, REQUIRED), // deleted through the booking setup: one parental relationship per table
      lookup("ofs_bookingsetup", "Booking Setup", "ofs_agreementbookingsetup", parental, REQUIRED),
      dateOnly("ofs_bookingdate", "Booking Date", REQUIRED),
      dateOnly("ofs_earliestdate", "Earliest Date"),
      dateOnly("ofs_latestdate", "Latest Date"),
      choice("ofs_status", "Status", ["Active", "Processed", "Canceled"], { defaultLabel: "Active", ...REQUIRED }),
      lookup("ofs_workorder", "Work Order", "ofs_workorder", referential),
      lookup("ofs_resource", "Resource", "ofs_bookableresource", referential),
      dateOnly("ofs_postponegenerationuntil", "Postpone Generation Until"),
      dateTime("ofs_processstartedon", "Process Started On", "UserLocal"),
    ],
  }),
  table({
    name: "ofs_agreementbookingincident", display: "Agreement Booking Incident", plural: "Agreement Booking Incidents",
    description: "An issue each generated work order gets (D41).",
    primary: { name: "ofs_name", display: "Name", maxLength: 100, required: "none" },
    columns: [
      lookup("ofs_agreement", "Agreement", "ofs_agreement", referential, REQUIRED), // deleted through the booking setup: one parental relationship per table
      lookup("ofs_agreementbookingsetup", "Agreement Booking Setup", "ofs_agreementbookingsetup", parental, REQUIRED),
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", restrict, REQUIRED),
      memo("ofs_description", "Description", 8000),
      minutes("ofs_estimatedduration", "Estimated Duration"),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", referential),
      lookup("ofs_functionallocation", "Functional Location", "ofs_functionallocation", referential),
      yesNo("ofs_incidentitemscopied", "Incident Items Copied", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_agreementbookingproduct", display: "Agreement Booking Product", plural: "Agreement Booking Products",
    description: "A product each generated work order gets (D41).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_agreement", "Agreement", "ofs_agreement", referential, REQUIRED), // deleted through the booking setup: one parental relationship per table
      lookup("ofs_agreementbookingsetup", "Agreement Booking Setup", "ofs_agreementbookingsetup", parental, REQUIRED),
      lookup("ofs_agreementbookingincident", "Agreement Booking Incident", "ofs_agreementbookingincident", referential),
      lookup("ofs_product", "Product", "ofs_product", restrict, REQUIRED),
      lookup("ofs_unit", "Unit", "ofs_uom", restrict, REQUIRED),
      decimal("ofs_quantity", "Quantity", 2, 0, 1000000000, REQUIRED),
      decimal("ofs_qtytobill", "Quantity To Bill", 2, 0, 1000000000),
      money("ofs_unitamount", "Unit Amount"),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", referential),
      whole("ofs_lineorder", "Line Order"),
      yesNo("ofs_iscopied", "Is Copied", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_agreementbookingservice", display: "Agreement Booking Service", plural: "Agreement Booking Services",
    description: "A service each generated work order gets (D41).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_agreement", "Agreement", "ofs_agreement", referential, REQUIRED), // deleted through the booking setup: one parental relationship per table
      lookup("ofs_agreementbookingsetup", "Agreement Booking Setup", "ofs_agreementbookingsetup", parental, REQUIRED),
      lookup("ofs_agreementbookingincident", "Agreement Booking Incident", "ofs_agreementbookingincident", referential),
      lookup("ofs_service", "Service", "ofs_product", restrict, REQUIRED),
      lookup("ofs_unit", "Unit", "ofs_uom", restrict, REQUIRED),
      whole("ofs_duration", "Duration", { min: 0, description: "Minutes." }),
      whole("ofs_durationtobill", "Duration To Bill", { min: 0, description: "Minutes." }),
      money("ofs_unitamount", "Unit Amount"),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", referential),
      whole("ofs_lineorder", "Line Order"),
      yesNo("ofs_iscopied", "Is Copied", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_agreementbookingservicetask", display: "Agreement Booking Service Task", plural: "Agreement Booking Service Tasks",
    description: "A task each generated work order gets (D41).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_agreement", "Agreement", "ofs_agreement", referential, REQUIRED), // deleted through the booking setup: one parental relationship per table
      lookup("ofs_agreementbookingsetup", "Agreement Booking Setup", "ofs_agreementbookingsetup", parental, REQUIRED),
      lookup("ofs_agreementbookingincident", "Agreement Booking Incident", "ofs_agreementbookingincident", referential),
      lookup("ofs_tasktype", "Task Type", "ofs_servicetasktype", restrict, REQUIRED),
      memo("ofs_description", "Description", 2000),
      minutes("ofs_estimatedduration", "Estimated Duration"),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", referential),
      whole("ofs_lineorder", "Line Order"),
      yesNo("ofs_iscopied", "Is Copied", false, REQUIRED),
      yesNo("ofs_inspectionenabled", "Has Inspection", false, REQUIRED),
      lookup("ofs_inspection", "Inspection Template", "ofs_inspection", referential),
    ],
  }),

  // ---------- Cases (D53, BL22) ----------
  // Our own case, not Customer Service's incident (a restricted table). Column names follow Microsoft's where one exists.
  table({
    name: "ofs_casecategory", display: "Case Category", plural: "Case Categories", ownership: "org",
    description: "What a case is about, such as Breakdown or Billing question: a flat list in place of Customer Service's subject tree (D53).",
    columns: [memo("ofs_description", "Description", 2000)],
  }),
  table({
    name: "ofs_case", display: "Case", plural: "Cases", notes: true, activities: true,
    description: "A customer's question or problem, from a call, an email or the web, that can become one or more work orders (D53, BL22).",
    primary: { name: "ofs_title", display: "Case Title", maxLength: 200, required: "required" },
    statusReasons: { active: ["In Progress", "On Hold", "Waiting for Details", "Researching"], inactive: ["Problem Solved", "Information Provided", "Canceled"] },
    columns: [
      text("ofs_ticketnumber", "Case Number", 100, { autoNumber: "CASE-{SEQNUM:6}" }),
      lookup("ofs_account", "Account", "account", restrict),
      lookup("ofs_contact", "Contact", "contact", referential),
      choice("ofs_caseorigincode", "Origin", ["Phone", "Email", "Web"]),
      lookup("ofs_priority", "Priority", "ofs_priority", restrict),
      lookup("ofs_casecategory", "Category", "ofs_casecategory", restrict),
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", restrict),
      lookup("ofs_functionallocation", "Functional Location", "ofs_functionallocation", restrict),
      memo("ofs_description", "Description", 8000),
      lookup("ofs_agreement", "Agreement", "ofs_agreement", referential),
      lookup("ofs_queue", "Queue", "queue", referential),
      memo("ofs_resolution", "Resolution", 4000),
      dateTime("ofs_resolvedon", "Resolved On", "UserLocal"),
      dateTime("ofs_lastemailreceived", "Last Email Received", "UserLocal"),
      yesNo("ofs_unreademail", "Unread Email", false),
    ],
  }),
  table({
    name: "ofs_caseasset", display: "Case Asset", plural: "Case Assets",
    description: "A customer asset a case is about, with its own problem; it becomes a work order incident when a work order is made from the case (D53, BL22.6).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "none" },
    columns: [
      lookup("ofs_case", "Case", "ofs_case", parental, REQUIRED),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", restrict, REQUIRED),
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", restrict),
      memo("ofs_description", "Description", 2000),
      yesNo("ofs_addtoworkorder", "Add to Work Order", true, REQUIRED),
      lookup("ofs_workorderincident", "Work Order Incident", "ofs_workorderincident", referential),
      lookup("ofs_account", "Account", "account", referential),
    ],
  }),
  table({
    name: "ofs_knowledgearticle", display: "Knowledge Article", plural: "Knowledge Articles", notes: true,
    description: "A simple how-to or answer, filed under a category and an incident type; manuals go on it as notes (D53, BL22.14).",
    primary: { name: "ofs_title", display: "Title", maxLength: 500, required: "required" },
    columns: [
      memo("ofs_content", "Content", 1048576, { format: "RichText" }),
      lookup("ofs_casecategory", "Category", "ofs_casecategory", restrict),
      lookup("ofs_incidenttype", "Incident Type", "ofs_incidenttype", restrict),
    ],
  }),

  // ---------- Inspections (D42, BL17) ----------
  table({
    name: "ofs_inspection", display: "Inspection Template", plural: "Inspection Templates",
    description: "A checklist technicians fill in on work order service tasks, as SurveyJS JSON (D42).",
    columns: [
      memo("ofs_description", "Description", 2000),
      memo("ofs_surveydefinition", "Survey Definition", 1048576, { description: "The pages and questions as SurveyJS JSON." }),
      choice("ofs_state", "Status", ["Draft", "Published"], { defaultLabel: "Draft", ...REQUIRED }),
      text("ofs_version", "Version", 100),
      dateOnly("ofs_publishedon", "Published On"),
    ],
  }),
  table({
    name: "ofs_inspectiondefinition", display: "Inspection Template Version", plural: "Inspection Template Versions",
    description: "A published, locked version of an inspection template (D42).",
    columns: [
      lookup("ofs_parentinspectionid", "Inspection Template", "ofs_inspection", parental, REQUIRED),
      memo("ofs_jsoncontent", "JSON Content", 1048576, REQUIRED),
      text("ofs_version", "Version", 100),
      yesNo("ofs_isdefault", "Is Default", false, REQUIRED),
    ],
  }),
  table({
    name: "ofs_inspectionresponse", display: "Inspection Response", plural: "Inspection Responses",
    description: "The answers to one inspection on a work order service task, as SurveyJS JSON (D42).",
    columns: [
      lookup("ofs_inspectiondefinition", "Inspection Template Version", "ofs_inspectiondefinition", restrict, REQUIRED),
      memo("ofs_responsejsoncontent", "Response JSON Content", 1048576),
      choice("ofs_status", "Inspection Response Status", ["In Progress", "Submitted"], { defaultLabel: "In Progress", ...REQUIRED }),
    ],
  }),
  table({
    name: "ofs_inspectionattachment", display: "Inspection Attachment", plural: "Inspection Attachments", notes: true,
    description: "A photo or file answering an inspection question; the file is a note on the row (D42).",
    columns: [
      text("ofs_inspectionquestionname", "Inspection Question Name", 100),
      lookup("ofs_inspectionresponseid", "Inspection Response", "ofs_inspectionresponse", parental, REQUIRED),
    ],
  }),
  table({
    name: "ofs_question", display: "Inspection Question", plural: "Inspection Questions", ownership: "org",
    description: "One question of a published inspection template version, for reporting (D42, approved under D21).",
    primary: { name: "ofs_name", display: "Name", maxLength: 200, required: "required" },
    columns: [
      text("ofs_questiontext", "Question Text", 1000),
      choice("ofs_questiontype", "Question Type", ["Text", "Multiline Text", "Number", "Date", "Date and time", "Time", "Choice", "Multiple Choice", "Drop-down", "File Upload"], { defaultLabel: "Text", ...REQUIRED }),
      whole("ofs_order", "Order"),
      lookup("ofs_inspectiondefinition", "Inspection Template Version", "ofs_inspectiondefinition", cascadeDelete, REQUIRED),
      lookup("ofs_inspection", "Inspection Template", "ofs_inspection", referential, REQUIRED),
    ],
  }),
  table({
    name: "ofs_questionresponse", display: "Inspection Question Response", plural: "Inspection Question Responses", ownership: "org",
    description: "One answer of a submitted inspection, for views, charts and Power BI (D42, approved under D21).",
    primary: { name: "ofs_name", display: "Question", maxLength: 850, required: "required" },
    columns: [
      text("ofs_response", "Response", 4000),
      decimal("ofs_numericvalue", "Number Value", 4, -100000000000, 100000000000),
      dateTime("ofs_datevalue", "Date Value", "TimeZoneIndependent"),
      whole("ofs_row", "Row", { min: 0 }),
      lookup("ofs_questionid", "Inspection Question", "ofs_question", referential),
      lookup("ofs_inspectionresponseid", "Inspection Response", "ofs_inspectionresponse", cascadeDelete, REQUIRED),
      lookup("ofs_inspection", "Inspection Template", "ofs_inspection", referential),
      lookup("ofs_workorder", "Work Order", "ofs_workorder", referential),
      lookup("ofs_workorderservicetask", "Work Order Service Task", "ofs_workorderservicetask", referential),
      lookup("ofs_customerasset", "Customer Asset", "ofs_customerasset", referential),
      lookup("ofs_serviceaccount", "Service Account", "account", referential),
      lookup("ofs_resource", "Resource", "ofs_bookableresource", referential),
      dateTime("ofs_submittedon", "Submitted On", "UserLocal"),
    ],
  }),
];

// Columns added to standard tables: account's mirrors Field Service's own (D44); queue's are approved additions (D53).
export const EXTENSIONS = [
  { name: "account", columns: [lookup("ofs_serviceterritory", "Service Territory", "territory", referential)] }, // D44
  // D53, BL22.10–BL22.11: the standard queue holds the shared mailbox; these say whether mail to it becomes cases.
  { name: "queue", columns: [
    yesNo("ofs_createcases", "Create Cases", false, { ...REQUIRED, description: "Yes: email to this queue's address becomes cases, and the queue takes cases. No: Open Field Service leaves the queue and its email alone (BL22.10)." }),
    // Named as Customer Service's automatic record creation rule names them (convertrule.sendautomaticresponse, responsetemplateid).
    yesNo("ofs_sendautomaticresponse", "Send Automatic Response", false, { ...REQUIRED, description: "Yes: whoever sent an email that becomes a new case gets an automatic reply from this queue with the case number, written from the Response Email Template. No: no automatic reply (BL22.11)." }),
    // Dataverse allows no lookup to email templates, so the template's id is kept as text and the form shows it with the Email Template control.
    text("ofs_responsetemplateid", "Response Email Template", 100, { description: "The email template the automatic reply is written from: an organization template for Contact, Account or User. Write {CaseNumber} where the case number goes. Empty: a short standard text in English. Used only when Send Automatic Response is Yes (BL22.11)." }),
    // BL22.15: Customer Service's Check If Resolved and Resolved Since, with reopening as a choice.
    choice("ofs_replytoclosedcase", "Reply to Closed Case", ["Keep on Closed Case", "Reopen Case", "Create New Case"], { defaultLabel: "Reopen Case", ...REQUIRED,
      description: "What an email does when it answers a resolved or canceled case. Reopen Case: the case is set back to In Progress. Create New Case: a new case is made from the email, and the old one stays closed. Keep on Closed Case: the email only goes on the closed case. Replies within Resolved Since always stay on the closed case (BL22.15)." }),
    minutes("ofs_resolvedsince", "Resolved Since", { description: "A quiet period after a case is resolved or canceled. A reply that arrives within it, such as a thank-you, only goes on the closed case: the case isn't reopened and no new case is made. Later replies follow Reply to Closed Case. Empty: no quiet period, so every reply counts (BL22.15)." }),
  ] },
];

// Totals as Power Fx formula columns (BL08.10, BL14.4). Dataverse formula columns can't
// return currency, so they are Decimal; calculated columns can't express the empty-value
// rules (an empty input empties the whole result). A formula reads an empty currency value
// as 0 and can't test it, so a price of 0 counts as no price: the total is empty.
// Applied by formulas.mjs.
export const CALCULATED = [
  { table: "ofs_workorderproduct", name: "ofs_totalamount", display: "Total Amount",
    description: "Unit Amount × Quantity To Bill (or Quantity) × (1 − Discount % / 100). Empty when there is no Unit Amount (BL08.10).",
    formula: "If(Decimal(ofs_unitamount) = 0, Blank(), Decimal(ofs_unitamount) * If(IsBlank(ofs_qtytobill), ofs_quantity, ofs_qtytobill) * (1 - If(IsBlank(ofs_discountpercent), 0, ofs_discountpercent) / 100))" },
  { table: "ofs_workorderservice", name: "ofs_totalamount", display: "Total Amount",
    description: "Unit Amount (hourly) × Duration To Bill (or Duration) in hours × (1 − Discount % / 100). Empty when there is no Unit Amount (BL08.10).",
    formula: "If(Decimal(ofs_unitamount) = 0, Blank(), Decimal(ofs_unitamount) * If(IsBlank(ofs_durationtobill), If(IsBlank(ofs_duration), 0, ofs_duration), ofs_durationtobill) / 60 * (1 - If(IsBlank(ofs_discountpercent), 0, ofs_discountpercent) / 100))" },
  { table: "ofs_invoicedetail", name: "ofs_extendedamount", display: "Extended Amount",
    description: "Price Per Unit × Quantity − Manual Discount. Empty when the line has no price (BL14.4).",
    formula: "If(Decimal(ofs_priceperunit) = 0, Blank(), Decimal(ofs_priceperunit) * ofs_quantity - If(IsBlank(Decimal(ofs_manualdiscountamount)), 0, Decimal(ofs_manualdiscountamount)))" },
];
