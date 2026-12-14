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

export const STEPS = [
  // Work order
  { rule: "BL07, BL14", type: T("WorkOrderPreUpdate"), message: "Update", entity: "ofs_workorder", stage: "preoperation",
    filteringAttributes: WO_STATUS, images: [{ alias: "pre", type: "pre", attributes: WO_STATUS }] },
  { rule: "BL18.2", type: T("WorkOrderTerritory"), message: "Create", entity: "ofs_workorder", stage: "preoperation" },
  { rule: "BL18.2", type: T("WorkOrderTerritory"), message: "Update", entity: "ofs_workorder", stage: "preoperation",
    filteringAttributes: ["ofs_postalcode", "ofs_serviceaccount"], images: [{ alias: "pre", type: "pre", attributes: WO_TERRITORY_SOURCES }] },
  { rule: "BL01.7, BL03.1, BL04.1, BL18.3", type: T("WorkOrderPostCreate"), message: "Create", entity: "ofs_workorder", stage: "postoperation" },
  { rule: "BL03.1, BL03.2, BL03.12, BL04, BL07, BL14, BL18.3", type: T("WorkOrderPostUpdate"), message: "Update", entity: "ofs_workorder", stage: "postoperation",
    filteringAttributes: ["ofs_systemstatus", "ofs_priority", "ofs_serviceterritory", ...WO_PRIMARY_INCIDENT],
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_systemstatus", "ofs_priority", "ofs_serviceterritory", ...WO_PRIMARY_INCIDENT] }, { alias: "post", type: "post", attributes: WO_POST_COLUMNS }] },

  // Booking
  { rule: "BL05.1", type: T("BookingPreOperation"), message: "Create", entity: "ofs_bookableresourcebooking", stage: "preoperation" },
  { rule: "BL05.1, BL05.4", type: T("BookingPreOperation"), message: "Update", entity: "ofs_bookableresourcebooking", stage: "preoperation",
    filteringAttributes: ["ofs_starttime", "ofs_endtime", "ofs_resourcerequirement", "ofs_resource"],
    images: [{ alias: "pre", type: "pre", attributes: ["ofs_starttime", "ofs_endtime", "ofs_resourcerequirement", "ofs_resource", "ofs_name", "ofs_bookingstatus"] }] },
  { rule: "BL04.5, BL06", type: T("BookingPostOperation"), message: "Create", entity: "ofs_bookableresourcebooking", stage: "postoperation",
    images: [{ alias: "post", type: "post", attributes: BOOKING_LINKS }] },
  { rule: "BL04.5, BL06", type: T("BookingPostOperation"), message: "Update", entity: "ofs_bookableresourcebooking", stage: "postoperation",
    filteringAttributes: ["ofs_bookingstatus", "statecode", "ofs_resourcerequirement", "ofs_workorder"],
    images: [{ alias: "pre", type: "pre", attributes: BOOKING_LINKS }, { alias: "post", type: "post", attributes: BOOKING_LINKS }] },
  { rule: "BL04.5, BL06", type: T("BookingPostOperation"), message: "Delete", entity: "ofs_bookableresourcebooking", stage: "postoperation",
    images: [{ alias: "pre", type: "pre", attributes: BOOKING_LINKS }] },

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
];
