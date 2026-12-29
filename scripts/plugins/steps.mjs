// Plugin step registrations: one entry per step, naming the logic rules it implements.
// stage: prevalidation | preoperation | postoperation; mode: sync (default) | async.
// Images: alias "pre" / "post", with only the columns the plugin reads.

const T = (name) => `OpenFieldService.Plugins.${name}`;

const WO_STATUS = ["ofs_systemstatus"];
/** The work order's primary incident fields (BL03.4, BL03.12). */
const WO_PRIMARY_INCIDENT = ["ofs_primaryincidenttype", "ofs_primaryincidentdescription", "ofs_primaryincidentestimatedduration", "ofs_customerasset"];
const WO_POST_COLUMNS = ["ofs_systemstatus", "ofs_priority", "ofs_serviceterritory", ...WO_PRIMARY_INCIDENT, "ownerid", "ofs_name"];
/** What BL18.2 compares and reads: the territory follows the postal code, else the service account. */
const WO_TERRITORY_SOURCES = ["ofs_postalcode", "ofs_country", "ofs_serviceaccount"];
const BOOKING_LINKS = ["ofs_workorder", "ofs_resourcerequirement"];
/** What decides the drives to and after a visit (BL21.19), and the saved drive. */
const BOOKING_TRAVEL = ["ofs_starttime", "ofs_endtime", "ofs_resource", "ofs_workorder", "ofs_bookingstatus", "statecode"];
const SAVED_DRIVE = ["ofs_estimatedtravelduration", "ofs_estimatedtraveldistance"];
/** What the agreement plugin compares and reads (BL16.5–BL16.6, BL16.13–BL16.14). */
const AGREEMENT_COLUMNS = ["ofs_systemstatus", "ofs_startdate", "ofs_enddate", "ownerid"];
/** Inspections (BL17.2–BL17.5): what the template and task plugins compare. */
const TEMPLATE_CHANGES = ["ofs_state", "ofs_surveydefinition"];
const TEMPLATE_POST = ["ofs_state", "ofs_version", "ofs_surveydefinition", "ofs_name", "ownerid"];
const TASK_INSPECTION = {
  ofs_servicetasktype: ["ofs_inspection"],
  ofs_incidenttypeservicetask: ["ofs_inspection"],
  ofs_agreementbookingservicetask: ["ofs_inspection"],
  ofs_workorderservicetask: ["ofs_inspection", "ofs_inspectiondefinitionid", "ofs_inspectionresponseid"],
};
const INCIDENT_COLUMNS = ["ofs_isprimary", "ofs_workorder", "ofs_incidenttype", "ofs_description", "ofs_estimatedduration", "ofs_customerasset", "statecode"];

/** Geocoded tables and their address columns (BL21.10). */
const STANDARD_ADDRESS = ["address1_line1", "address1_line2", "address1_line3", "address1_city", "address1_stateorprovince", "address1_postalcode", "address1_country"];
const OUR_ADDRESS = ["ofs_address1", "ofs_address2", "ofs_address3", "ofs_city", "ofs_stateorprovince", "ofs_postalcode", "ofs_country"];
const GEOCODED = [["account", STANDARD_ADDRESS], ["contact", STANDARD_ADDRESS], ["systemuser", STANDARD_ADDRESS],
  ["ofs_functionallocation", OUR_ADDRESS], ["ofs_workorder", OUR_ADDRESS], ["ofs_organizationalunit", OUR_ADDRESS]];

export const STEPS = [
  // Work order
  { rule: "BL07, BL14", type: T("WorkOrderPreUpdate"), message: "Update", entity: "ofs_workorder", stage: "preoperation",
    filteringAttributes: WO_STATUS, images: [{ alias: "pre", type: "pre", attributes: WO_STATUS }] },
  { rule: "BL18.2", type: T("WorkOrderTerritory"), message: "Create", entity: "ofs_workorder", stage: "preoperation" },
  { rule: "BL18.2", type: T("WorkOrderTerritory"), message: "Update", entity: "ofs_workorder", stage: "preoperation",
    filteringAttributes: ["ofs_postalcode", "ofs_serviceaccount"], images: [{ alias: "pre", type: "pre", attributes: WO_TERRITORY_SOURCES }] },
  { rule: "BL01.7, BL03.1, BL04.1, BL18.3, BL22.6", type: T("WorkOrderPostCreate"), message: "Create", entity: "ofs_workorder", stage: "postoperation" },
  { rule: "BL03.1, BL03.2, BL03.12, BL04, BL07, BL14, BL18.3", type: T("WorkOrderPostUpdate"), message: "Update", entity: "ofs_workorder", stage: "postoperation",
    filteringAttributes: ["ofs_systemstatus", "ofs_priority", "ofs_serviceterritory", ...WO_PRIMARY_INCIDENT],
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_systemstatus", "ofs_priority", "ofs_serviceterritory", ...WO_PRIMARY_INCIDENT] }, { alias: "post", type: "post", attributes: WO_POST_COLUMNS }] },

  // Booking
  { rule: "BL05.1", type: T("BookingPreOperation"), message: "Create", entity: "ofs_bookableresourcebooking", stage: "preoperation" },
  { rule: "BL05.1, BL05.4, BL21.19", type: T("BookingPreOperation"), message: "Update", entity: "ofs_bookableresourcebooking", stage: "preoperation",
    filteringAttributes: ["ofs_starttime", "ofs_endtime", "ofs_resourcerequirement", "ofs_resource"],
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_starttime", "ofs_endtime", "ofs_resourcerequirement", "ofs_resource", "ofs_name", "ofs_bookingstatus", "ofs_workorder", ...SAVED_DRIVE] }] },
  { rule: "BL04.5, BL06, BL21.4", type: T("BookingPostOperation"), message: "Create", entity: "ofs_bookableresourcebooking", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: BOOKING_LINKS }] },
  { rule: "BL04.5, BL06", type: T("BookingPostOperation"), message: "Update", entity: "ofs_bookableresourcebooking", stage: "postoperation",
    filteringAttributes: ["ofs_bookingstatus", "statecode", "ofs_resourcerequirement", "ofs_workorder"],
    images: [{ alias: "pre", type: "pre", attributes: BOOKING_LINKS }, { alias: "post", type: "post", attributes: BOOKING_LINKS }] },
  { rule: "BL04.5, BL06", type: T("BookingPostOperation"), message: "Delete", entity: "ofs_bookableresourcebooking", stage: "postoperation",
    images: [{ alias: "pre", type: "pre", attributes: BOOKING_LINKS }] },

  // Drive times from Azure Maps (D52, BL21.19): in the background after a visit, or the position of its work order, changes.
  { rule: "BL21.19", type: T("BookingTravel"), message: "Create", entity: "ofs_bookableresourcebooking", stage: "postoperation", mode: "async" },
  { rule: "BL21.19", type: T("BookingTravel"), message: "Update", entity: "ofs_bookableresourcebooking", stage: "postoperation", mode: "async",
    filteringAttributes: BOOKING_TRAVEL, images: [{ alias: "pre", type: "pre", attributes: [...BOOKING_TRAVEL, ...SAVED_DRIVE] }] },
  { rule: "BL21.19", type: T("BookingTravel"), message: "Delete", entity: "ofs_bookableresourcebooking", stage: "postoperation", mode: "async",
    images: [{ alias: "pre", type: "pre", attributes: [...BOOKING_TRAVEL, ...SAVED_DRIVE] }] },
  { rule: "BL21.19", type: T("WorkOrderTravel"), message: "Update", entity: "ofs_workorder", stage: "postoperation", mode: "async",
    filteringAttributes: ["ofs_latitude", "ofs_longitude"], images: [{ alias: "pre", type: "pre", attributes: ["ofs_latitude", "ofs_longitude"] }] },

  // Resource requirement: flexible planning (D52)
  { rule: "BL21.2, BL21.4", type: T("RequirementPreOperation"), message: "Create", entity: "ofs_resourcerequirement", stage: "preoperation" },
  { rule: "BL21.2, BL21.4", type: T("RequirementPreOperation"), message: "Update", entity: "ofs_resourcerequirement", stage: "preoperation",
    filteringAttributes: ["ofs_assignedto", "ofs_openforpickup"], images: [{ alias: "pre", type: "pre", attributes: ["ofs_assignedto", "ofs_openforpickup"] }] },

  // D52: jobs go back to the office when their technician is deactivated (BL21.13), or when assigned jobs are turned off (BL21.14).
  { rule: "BL21.13", type: T("ResourceDeactivated"), message: "Update", entity: "ofs_bookableresource", stage: "postoperation", filteringAttributes: ["statecode"] },
  { rule: "BL21.14", type: T("AssignedJobsTurnedOff"), message: "Update", entity: "ofs_fieldservicesetting", stage: "postoperation", mode: "async",
    filteringAttributes: ["ofs_assignedjobsandpickup"], images: [{ alias: "pre", type: "pre", attributes: ["ofs_assignedjobsandpickup"] }] },

  // Geocoding (D52, BL21.10): in the background after an address is saved.
  ...GEOCODED.flatMap(([entity, address]) => [
    { rule: "BL21.10", type: T("GeocodeAddress"), message: "Create", entity, stage: "postoperation", mode: "async" },
    { rule: "BL21.10", type: T("GeocodeAddress"), message: "Update", entity, stage: "postoperation", mode: "async", filteringAttributes: address,
      images: [{ alias: "pre", type: "pre", attributes: address }] },
  ]),
  // Contacts and users are only looked up while they are resources, so also when they become one.
  { rule: "BL21.10", type: T("GeocodeResource"), message: "Create", entity: "ofs_bookableresource", stage: "postoperation", mode: "async" },
  { rule: "BL21.10", type: T("GeocodeResource"), message: "Update", entity: "ofs_bookableresource", stage: "postoperation", mode: "async",
    filteringAttributes: ["ofs_userid", "ofs_contactid", "statecode"] },

  // Work order incident
  { rule: "BL03.3, BL03.5", type: T("IncidentPreCreate"), message: "Create", entity: "ofs_workorderincident", stage: "preoperation" },
  { rule: "BL03.3, BL03.4, BL04.2", type: T("IncidentPostOperation"), message: "Create", entity: "ofs_workorderincident", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: INCIDENT_COLUMNS }] },
  { rule: "BL03.3, BL03.4, BL03.13, BL04.2", type: T("IncidentPostOperation"), message: "Update", entity: "ofs_workorderincident", stage: "postoperation",
    filteringAttributes: INCIDENT_COLUMNS,
    images: [{ alias: "pre", type: "pre", attributes: INCIDENT_COLUMNS }, { alias: "post", type: "post", attributes: INCIDENT_COLUMNS }] },
  { rule: "BL03.13, BL04.2", type: T("IncidentPostOperation"), message: "Delete", entity: "ofs_workorderincident", stage: "postoperation",
    images: [{ alias: "pre", type: "pre", attributes: INCIDENT_COLUMNS }] },
  { rule: "BL03.5-BL03.7", type: T("IncidentTemplateCopy"), message: "Create", entity: "ofs_workorderincident", stage: "postoperation", mode: "async" },

  // Cases (D53, BL22)
  { rule: "BL22.5", type: T("WorkOrderFromCase"), message: "Create", entity: "ofs_workorder", stage: "preoperation" },
  { rule: "BL22.8", type: T("CasePreCreate"), message: "Create", entity: "ofs_case", stage: "preoperation" },
  { rule: "BL22.2, BL22.8", type: T("CasePreUpdate"), message: "Update", entity: "ofs_case", stage: "preoperation",
    filteringAttributes: ["statecode", "ofs_queue"], images: [{ alias: "pre", type: "pre", attributes: ["statecode", "ofs_queue"] }] },
  // Every email in the organization passes, but only those regarding a case are changed (BL22.12).
  { rule: "BL22.12", type: T("CaseEmailPreCreate"), message: "Create", entity: "email", stage: "preoperation" },
  // A received email that lands on a case, whoever put it there: Dataverse, Process Case Email or a person (BL22.18).
  { rule: "BL22.18", type: T("CaseEmailReceived"), message: "Create", entity: "email", stage: "postoperation" },
  { rule: "BL22.18", type: T("CaseEmailReceived"), message: "Update", entity: "email", stage: "postoperation",
    filteringAttributes: ["regardingobjectid"], images: [{ alias: "pre", type: "pre", attributes: ["regardingobjectid", "directioncode"] }] },

  // Work order product warehouse (D50)
  { rule: "BL08.14", type: T("WorkOrderProductWarehouse"), message: "Create", entity: "ofs_workorderproduct", stage: "preoperation" },

  // Work order service durations
  { rule: "BL04.2", type: T("WorkOrderServiceDuration"), message: "Create", entity: "ofs_workorderservice", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: ["ofs_workorder"] }] },
  { rule: "BL04.2", type: T("WorkOrderServiceDuration"), message: "Update", entity: "ofs_workorderservice", stage: "postoperation",
    filteringAttributes: ["ofs_estimateduration", "statecode", "ofs_workorder"],
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_workorder"] }, { alias: "post", type: "post", attributes: ["ofs_workorder"] }] },
  { rule: "BL04.2", type: T("WorkOrderServiceDuration"), message: "Delete", entity: "ofs_workorderservice", stage: "postoperation",
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_workorder"] }] },

  // Incident type durations
  { rule: "BL03.10", type: T("IncidentTypeDuration"), message: "Create", entity: "ofs_incidenttypeservicetask", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: ["ofs_incidenttype"] }] },
  { rule: "BL03.10", type: T("IncidentTypeDuration"), message: "Update", entity: "ofs_incidenttypeservicetask", stage: "postoperation",
    filteringAttributes: ["ofs_estimatedduration", "statecode", "ofs_incidenttype"],
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_incidenttype"] }, { alias: "post", type: "post", attributes: ["ofs_incidenttype"] }] },
  { rule: "BL03.10", type: T("IncidentTypeDuration"), message: "Delete", entity: "ofs_incidenttypeservicetask", stage: "postoperation",
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_incidenttype"] }] },

  // Customer asset hierarchy
  { rule: "BL12.1", type: T("CustomerAssetHierarchy"), message: "Create", entity: "ofs_customerasset", stage: "postoperation" },
  { rule: "BL12.1", type: T("CustomerAssetHierarchy"), message: "Update", entity: "ofs_customerasset", stage: "postoperation",
    filteringAttributes: ["ofs_parentasset"] },

  // Unit group base unit
  { rule: "D23 unit group", type: T("UnitGroupBaseUnit"), message: "Create", entity: "ofs_uomschedule", stage: "postoperation" },

  // Agreements (D41, BL16)
  { rule: "BL16.5", type: T("AgreementPostOperation"), message: "Create", entity: "ofs_agreement", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: AGREEMENT_COLUMNS }] },
  { rule: "BL16.5, BL16.6, BL16.8, BL16.13, BL16.14", type: T("AgreementPostOperation"), message: "Update", entity: "ofs_agreement", stage: "postoperation",
    filteringAttributes: ["ofs_systemstatus", "ofs_startdate", "ofs_enddate"],
    images: [{ alias: "pre", type: "pre", attributes: AGREEMENT_COLUMNS }, { alias: "post", type: "post", attributes: AGREEMENT_COLUMNS }] },
  { rule: "BL16.6", type: T("AgreementBookingSetupPostOperation"), message: "Create", entity: "ofs_agreementbookingsetup", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: ["ofs_agreement"] }] },
  { rule: "BL16.6", type: T("AgreementBookingSetupPostOperation"), message: "Update", entity: "ofs_agreementbookingsetup", stage: "postoperation",
    filteringAttributes: ["ofs_recurrencesettings", "ofs_prebookingflexibility", "ofs_postbookingflexibility", "statecode"],
    images: [{ alias: "post", type: "post", attributes: ["ofs_agreement"] }] },
  ...["ofs_agreementbookingincident", "ofs_agreementbookingproduct", "ofs_agreementbookingservice", "ofs_agreementbookingservicetask"].map((entity) => (
    { rule: "BL16.4", type: T("AgreementChildPreCreate"), message: "Create", entity, stage: "preoperation" })),
  { rule: "BL16.4", type: T("AgreementBookingIncidentPostCreate"), message: "Create", entity: "ofs_agreementbookingincident", stage: "postoperation" },
  { rule: "BL16.8, BL16.9, BL16.10, BL16.12", type: T("AgreementBookingDateGenerate"), message: "Update", entity: "ofs_agreementbookingdate", stage: "postoperation", mode: "async",
    filteringAttributes: ["ofs_processstartedon"], images: [{ alias: "post", type: "post", attributes: ["ofs_processstartedon"] }] },

  // Inspections (D42, BL17)
  { rule: "BL17.2", type: T("InspectionTemplatePreOperation"), message: "Create", entity: "ofs_inspection", stage: "preoperation" },
  { rule: "BL17.2, BL17.3", type: T("InspectionTemplatePreOperation"), message: "Update", entity: "ofs_inspection", stage: "preoperation",
    filteringAttributes: TEMPLATE_CHANGES, images: [{ alias: "pre", type: "pre", attributes: ["ofs_state", "ofs_surveydefinition", "ofs_version"] }] },
  { rule: "BL17.2", type: T("InspectionTemplatePostOperation"), message: "Create", entity: "ofs_inspection", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: TEMPLATE_POST }] },
  { rule: "BL17.2", type: T("InspectionTemplatePostOperation"), message: "Update", entity: "ofs_inspection", stage: "postoperation",
    filteringAttributes: TEMPLATE_CHANGES, images: [{ alias: "pre", type: "pre", attributes: ["ofs_state", "ofs_version"] }, { alias: "post", type: "post", attributes: TEMPLATE_POST }] },
  ...["ofs_servicetasktype", "ofs_incidenttypeservicetask", "ofs_agreementbookingservicetask", "ofs_workorderservicetask"].flatMap((entity) => [
    { rule: "BL17.4, BL17.5", type: T("ServiceTaskInspectionPreOperation"), message: "Create", entity, stage: "preoperation" },
    { rule: "BL17.4, BL17.5", type: T("ServiceTaskInspectionPreOperation"), message: "Update", entity, stage: "preoperation",
      filteringAttributes: ["ofs_inspection", "ofs_inspectionenabled"], images: [{ alias: "pre", type: "pre", attributes: TASK_INSPECTION[entity] }] },
  ]),
  { rule: "BL17.7", type: T("InspectionResponseCompleted"), message: "Create", entity: "ofs_inspectionresponse", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: ["ofs_status"] }] },
  { rule: "BL17.7", type: T("InspectionResponseCompleted"), message: "Update", entity: "ofs_inspectionresponse", stage: "postoperation",
    filteringAttributes: ["ofs_status"], images: [{ alias: "pre", type: "pre", attributes: ["ofs_status"] }, { alias: "post", type: "post", attributes: ["ofs_status"] }] },
  { rule: "BL17.10", type: T("InspectionResponseAnswers"), message: "Create", entity: "ofs_inspectionresponse", stage: "postoperation", mode: "async" },
  { rule: "BL17.10", type: T("InspectionResponseAnswers"), message: "Update", entity: "ofs_inspectionresponse", stage: "postoperation", mode: "async",
    filteringAttributes: ["ofs_status", "ofs_responsejsoncontent"] },
];

// Custom APIs (D41): Dataverse actions whose plugin does the work. Response types: 7 Integer, 12 Guid.
// The privilege limits who may call them: whoever may change agreements or booking dates.
export const CUSTOM_APIS = [
  { uniqueName: "ofs_ProcessAgreements", name: "Process Agreements", rule: "BL16.7, BL16.8", type: T("ProcessAgreements"),
    description: "Expires agreements past their End Date, tops up booking dates and hands due booking dates to their background jobs. Called every hour by the clock flow (BL16.7–BL16.8).",
    privilege: "prvWriteofs_Agreement",
    responses: [
      { uniqueName: "AgreementsExpired", name: "Agreements Expired", type: 7 },
      { uniqueName: "DatesCreated", name: "Booking Dates Created", type: 7 },
      { uniqueName: "DatesHandedOver", name: "Booking Dates Handed Over", type: 7 },
    ] },
  { uniqueName: "ofs_GenerateAgreementWorkOrder", name: "Generate Agreement Work Order", rule: "BL16.11", type: T("GenerateAgreementWorkOrder"),
    description: "Generates the work order of one Active booking date at once, as the Generate Work Order button does (BL16.11).",
    boundEntity: "ofs_agreementbookingdate", privilege: "prvWriteofs_AgreementBookingDate",
    responses: [{ uniqueName: "WorkOrderId", name: "Work Order Id", type: 12 }] },
  // First install without the package (D48): response types 0 Boolean, 7 Integer. Only those who may
  // create Booking Setup Metadata, administrators, may call it.
  { uniqueName: "ofs_SetUp", name: "Set Up Open Field Service", rule: "D48", type: T("SetUp"),
    description: "Adds the starting data when Open Field Service was imported without its package, for example in Power Apps. Does nothing when Booking Setup Metadata exists. Called once by the setup flow (D48).",
    privilege: "prvCreateofs_BookingSetupMetadata",
    responses: [
      { uniqueName: "AlreadySetUp", name: "Already Set Up", type: 0 },
      { uniqueName: "RecordsCreated", name: "Records Created", type: 7 },
      { uniqueName: "Managed", name: "Managed", type: 0 },
    ] },
  // Crews (D46): request parameter types 0 Boolean, 1 DateTime, 12 Guid; responses 7 Integer, 10 String.
  { uniqueName: "ofs_BookCrew", name: "Book Crew", rule: "BL20.3, BL20.5", type: T("BookCrew"),
    description: "Books each member on the crew that day for a requirement, start and end, linked by the booking's Crew (BL20.3). With Update Members, books the members missing from that crew booking and cancels the bookings of people no longer on the crew (BL20.5).",
    privilege: "prvCreateofs_BookableResourceBooking",
    parameters: [
      { uniqueName: "RequirementId", name: "Requirement Id", type: 12 },
      { uniqueName: "CrewId", name: "Crew Id", type: 12 },
      { uniqueName: "StartTime", name: "Start Time", type: 1 },
      { uniqueName: "EndTime", name: "End Time", type: 1 },
      { uniqueName: "UpdateMembers", name: "Update Members", type: 0, optional: true },
    ],
    responses: [
      { uniqueName: "BookingIds", name: "Booking Ids", type: 10 },
      { uniqueName: "BookingCount", name: "Booking Count", type: 7 },
      { uniqueName: "CanceledCount", name: "Canceled Count", type: 7 },
    ] },
  // Cases (D53): called by the flow "Open Field Service - Create cases from email" for each received email. Parameter
  // type 12 Guid; responses 12 Guid, 10 String. Those who may create cases may call it; it then works with system rights.
  { uniqueName: "ofs_ProcessCaseEmail", name: "Process Case Email", rule: "BL22.10, BL22.11", type: T("ProcessCaseEmail"),
    description: "Links a received email to its case, or makes a new case from it, when it was sent to a queue with Create Cases (BL22.10). Writes the queue's acknowledgement for a new case as a draft, which the flow sends (BL22.11). Does nothing to other email.",
    privilege: "prvCreateofs_Case",
    parameters: [{ uniqueName: "EmailId", name: "Email Id", type: 12 }],
    responses: [
      { uniqueName: "CaseId", name: "Case Id", type: 12 },
      { uniqueName: "Outcome", name: "Outcome", type: 10 },
      { uniqueName: "AcknowledgementId", name: "Acknowledgement Id", type: 12 }, // a draft the flow sends (BL22.11)
    ] },
  // Geocoding (D52): request parameter type 7 Integer; responses 7 Integer. Administrators only.
  { uniqueName: "ofs_GeocodeMissing", name: "Geocode Missing", rule: "BL21.10", type: T("GeocodeMissing"),
    description: "Finds the coordinates of active records with an address and none (BL21.10). Tables limits it, as comma-separated names. Skip passes over those an earlier call couldn't place; call again while Remaining is above 0. Copied: how many of Found took a known position, without a call to Azure Maps.",
    privilege: "prvWriteofs_fieldservicesetting",
    parameters: [{ uniqueName: "Skip", name: "Skip", type: 7, optional: true }, { uniqueName: "Tables", name: "Tables", type: 10, optional: true }],
    responses: [
      { uniqueName: "Found", name: "Found", type: 7 },
      { uniqueName: "NotFound", name: "Not Found", type: 7 },
      { uniqueName: "Failed", name: "Failed", type: 7 },
      { uniqueName: "Remaining", name: "Remaining", type: 7 },
      { uniqueName: "Copied", name: "Copied", type: 7 },
    ] },
];
