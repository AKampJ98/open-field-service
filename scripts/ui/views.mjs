// System views (SR06): the columns of each table's standard views (Active, Inactive,
// Advanced Find, Associated, Quick Find, Lookup) with the primary name first, plus the
// views that logic specifications name. deploy-views.mjs applies them.

// Columns for the standard views; the first is the primary name. "find" are the Quick Find columns.
export const VIEW_COLUMNS = {
  ofs_workorder: { cols: ["ofs_name", "ofs_serviceaccount", "ofs_workordertype", "ofs_primaryincidenttype", "ofs_systemstatus", "ofs_priority", "ofs_city", "createdon"], find: ["ofs_name", "ofs_city"] },
  ofs_workorderincident: { cols: ["ofs_name", "ofs_incidenttype", "ofs_customerasset", "ofs_isprimary", "ofs_estimatedduration", "ofs_incidentresolved"] },
  ofs_workorderproduct: { cols: ["ofs_name", "ofs_product", "ofs_linestatus", "ofs_quantity", "ofs_unit", "ofs_qtytobill", "ofs_unitamount", "ofs_totalamount"] },
  ofs_workorderservice: { cols: ["ofs_name", "ofs_service", "ofs_linestatus", "ofs_duration", "ofs_durationtobill", "ofs_unitamount", "ofs_totalamount"] },
  ofs_workorderservicetask: { cols: ["ofs_name", "ofs_tasktype", "statuscode", "ofs_estimatedduration", "ofs_actualduration", "ofs_percentcomplete", "ofs_inspectiontaskresult", "ofs_lineorder"] },
  ofs_resourcerequirement: { cols: ["ofs_name", "ofs_workorder", "ofs_status", "ofs_priority", "ofs_duration", "ofs_fromdate", "ofs_todate", "ofs_assignedto", "ofs_openforpickup", "ofs_territory", "ofs_isprimary"] },
  ofs_requirementcharacteristic: { cols: ["ofs_name", "ofs_characteristic", "ofs_resourcerequirement", "ofs_workorderincident"] },
  // Start Time second: a booking's name is its work order number, and lookups show the next column under it (finding F3).
  ofs_bookableresourcebooking: { cols: ["ofs_name", "ofs_starttime", "ofs_resource", "ofs_bookingstatus", "ofs_endtime", "ofs_duration", "ofs_workorder", "ofs_crew", "ofs_plannedby"] },
  ofs_timeentry: { cols: ["ofs_description", "ofs_type", "ofs_bookableresource", "ofs_start", "ofs_end", "ofs_duration", "ofs_workorder", "ofs_entrystatus"], find: ["ofs_description"] },
  ofs_bookableresource: { cols: ["ofs_name", "ofs_resourcetype", "ofs_userid", "ofs_timezone"] },
  ofs_bookableresourcecategory: { cols: ["ofs_name", "ofs_description"] },
  ofs_bookableresourcecategoryassn: { cols: ["ofs_name", "ofs_resource", "ofs_resourcecategory"] },
  ofs_bookableresourcecharacteristic: { cols: ["ofs_name", "ofs_resource", "ofs_characteristic"] },
  ofs_characteristic: { cols: ["ofs_name", "ofs_characteristictype", "ofs_description"] },
  ofs_incidenttype: { cols: ["ofs_name", "ofs_estimatedduration", "ofs_defaultworkordertype"] },
  ofs_incidenttypeproduct: { cols: ["ofs_name", "ofs_product", "ofs_quantity", "ofs_unit", "ofs_lineorder"] },
  ofs_incidenttypeservice: { cols: ["ofs_name", "ofs_service", "ofs_duration", "ofs_unit", "ofs_lineorder"] },
  ofs_incidenttypeservicetask: { cols: ["ofs_name", "ofs_tasktype", "ofs_estimatedduration", "ofs_lineorder"] },
  ofs_incidenttypecharacteristic: { cols: ["ofs_name", "ofs_characteristic"] },
  ofs_servicetasktype: { cols: ["ofs_name", "ofs_estimatedduration", "ofs_inspection"] },
  ofs_customerasset: { cols: ["ofs_name", "ofs_assettag", "ofs_account", "ofs_functionallocation", "ofs_parentasset", "ofs_masterasset"], find: ["ofs_name", "ofs_assettag"] },
  ofs_functionallocation: { cols: ["ofs_name", "ofs_parentfunctionallocation", "ofs_city", "ofs_postalcode", "ofs_country"], find: ["ofs_name", "ofs_city"] },
  ofs_workordertype: { cols: ["ofs_name", "ofs_requireserviceaccount", "ofs_incidentrequired"] },
  ofs_workordersubstatus: { cols: ["ofs_name", "ofs_systemstatus", "ofs_defaultsubstatus"] },
  ofs_priority: { cols: ["ofs_name", "ofs_priorityvalue", "ofs_levelofimportance", "ofs_prioritycolor"] },
  ofs_requirementstatus: { cols: ["ofs_name", "ofs_status"] },
  ofs_bookingstatus: { cols: ["ofs_name", "ofs_status", "ofs_fieldservicestatus", "ofs_statuscompletesworkorder", "ofs_statuscolor"] },
  ofs_bookingsetupmetadata: { cols: ["ofs_entitylogicalname", "ofs_defaultbookingcommittedstatus", "ofs_defaultbookingduration"] },
  ofs_product: { cols: ["ofs_name", "ofs_productnumber", "ofs_fieldserviceproducttype", "ofs_price", "ofs_defaultuomid"], find: ["ofs_name", "ofs_productnumber"] },
  ofs_uomschedule: { cols: ["ofs_name", "ofs_baseuomname"] },
  ofs_uom: { cols: ["ofs_name", "ofs_uomscheduleid", "ofs_quantity", "ofs_baseuom"] },
  ofs_workhourtemplate: { cols: ["ofs_name", "ofs_repeateverydays", "ofs_cyclestart", "ofs_businessclosurecalendar"] },
  ofs_calendarrule: { cols: ["ofs_name", "ofs_workhourtemplate", "ofs_startday", "ofs_endday", "ofs_starttime", "ofs_endtime"] },
  ofs_workhourassignment: { cols: ["ofs_name", "ofs_resource", "ofs_workhourtemplate", "ofs_startdate", "ofs_enddate"] },
  ofs_timeoffrequest: { cols: ["ofs_name", "ofs_resource", "ofs_starttime", "ofs_endtime"] },
  ofs_businessclosurecalendar: { cols: ["ofs_name", "ofs_description"] },
  ofs_businessclosure: { cols: ["ofs_name", "ofs_businessclosurecalendar", "ofs_starttime", "ofs_endtime"] },
  ofs_agreement: { cols: ["ofs_name", "ofs_serviceaccount", "ofs_systemstatus", "ofs_startdate", "ofs_enddate", "ofs_substatus"] },
  ofs_agreementsubstatus: { cols: ["ofs_name", "ofs_systemstatus", "ofs_defaultsubstatus"] },
  ofs_agreementbookingsetup: { cols: ["ofs_name", "ofs_agreement", "ofs_workordertype", "ofs_autogeneratewo", "ofs_autogeneratebooking", "ofs_preferredresource"] },
  ofs_agreementbookingdate: { cols: ["ofs_name", "ofs_bookingdate", "ofs_status", "ofs_workorder", "ofs_resource", "ofs_earliestdate", "ofs_latestdate"] },
  ofs_agreementbookingincident: { cols: ["ofs_name", "ofs_incidenttype", "ofs_customerasset", "ofs_estimatedduration", "ofs_incidentitemscopied"] },
  ofs_agreementbookingproduct: { cols: ["ofs_name", "ofs_product", "ofs_quantity", "ofs_unit", "ofs_unitamount", "ofs_agreementbookingincident", "ofs_lineorder"] },
  ofs_agreementbookingservice: { cols: ["ofs_name", "ofs_service", "ofs_duration", "ofs_unit", "ofs_unitamount", "ofs_agreementbookingincident", "ofs_lineorder"] },
  ofs_agreementbookingservicetask: { cols: ["ofs_name", "ofs_tasktype", "ofs_estimatedduration", "ofs_agreementbookingincident", "ofs_lineorder"] },
  ofs_fieldservicesetting: { cols: ["ofs_name", "ofs_generatebookingdatesxmonthsinadvance", "ofs_generateagreementwoxdaysinadvance", "ofs_autogeneratewoforagreementbooking"] },
  ofs_invoice: { cols: ["ofs_invoicenumber", "ofs_name", "ofs_customerid", "ofs_workorder", "ofs_datedelivered", "statuscode"], find: ["ofs_invoicenumber", "ofs_name"] },
  ofs_invoicedetail: { cols: ["ofs_invoicedetailname", "ofs_lineitemnumber", "ofs_productid", "ofs_quantity", "ofs_uomid", "ofs_priceperunit", "ofs_extendedamount"] },
  // Territories (D44), preferred resources (D45) and crews (D46)
  ofs_resourceterritory: { cols: ["ofs_name", "ofs_resource", "ofs_territory"] },
  ofs_postalcode: { cols: ["ofs_name", "ofs_country", "ofs_serviceterritory"], find: ["ofs_name"] },
  ofs_requirementresourcepreference: { cols: ["ofs_name", "ofs_bookableresource", "ofs_preferencetype", "ofs_account", "ofs_workorder"] },
  ofs_bookableresourcegroup: { cols: ["ofs_name", "ofs_parentresource", "ofs_childresource", "ofs_crewmembertype", "ofs_fromdate", "ofs_todate"] },
  // Warehouses (D50)
  ofs_warehouse: { cols: ["ofs_name", "ofs_description"] },
  // Organizational units (D52)
  ofs_organizationalunit: { cols: ["ofs_name", "ofs_city", "ofs_postalcode", "ofs_country"], find: ["ofs_name", "ofs_city"] },
  // Inspections (D42)
  ofs_inspection: { cols: ["ofs_name", "ofs_state", "ofs_version", "ofs_publishedon", "modifiedon"] },
  ofs_inspectiondefinition: { cols: ["ofs_name", "ofs_version", "ofs_isdefault", "ofs_parentinspectionid", "createdon"] },
  ofs_inspectionresponse: { cols: ["ofs_name", "ofs_status", "ofs_inspectiondefinition", "createdon", "modifiedon"] },
  ofs_inspectionattachment: { cols: ["ofs_name", "ofs_inspectionquestionname", "ofs_inspectionresponseid", "createdon"] },
  ofs_question: { cols: ["ofs_name", "ofs_questiontext", "ofs_questiontype", "ofs_order", "ofs_inspectiondefinition"] },
  ofs_questionresponse: { cols: ["ofs_name", "ofs_response", "ofs_numericvalue", "ofs_row", "ofs_workorder", "ofs_customerasset", "ofs_serviceaccount", "ofs_resource", "ofs_submittedon"] },
  // Cases (D53)
  ofs_case: { cols: ["ofs_title", "ofs_ticketnumber", "ofs_account", "ofs_contact", "ofs_priority", "ofs_casecategory", "ofs_caseorigincode", "statuscode", "ownerid", "createdon"], find: ["ofs_title", "ofs_ticketnumber"] },
  // BL22.6: in the order added, which is the order they become incidents; the work order each became, through its incident.
  ofs_caseasset: { cols: ["ofs_customerasset", "ofs_incidenttype", "ofs_addtoworkorder", "ofs_description", "wi.ofs_workorder", "wi.ofs_incidentresolved"], order: "createdon",
    links: `<link-entity name="ofs_workorderincident" from="ofs_workorderincidentid" to="ofs_workorderincident" link-type="outer" alias="wi"><attribute name="ofs_workorder" /><attribute name="ofs_incidentresolved" /></link-entity>` },
  ofs_casecategory: { cols: ["ofs_name", "ofs_description"] },
  ofs_knowledgearticle: { cols: ["ofs_title", "ofs_casecategory", "ofs_incidenttype", "modifiedon"], find: ["ofs_title"] },
};

const active = `<condition attribute="statecode" operator="eq" value="0" />`;
const P = 583120000;
/** Work orders still to do: Unscheduled, Scheduled or In Progress, not Completed, Posted or Canceled. */
const openStatus = `<condition attribute="ofs_systemstatus" operator="in"><value>${P}</value><value>${P + 1}</value><value>${P + 2}</value></condition>`;
/** D52, BL21.9: not assigned to a technician and not open for pickup. Rows from before D52 have no Open for Pickup value, which counts as No. */
const unassigned = `<condition attribute="ofs_assignedto" operator="null" /><filter type="or"><condition attribute="ofs_openforpickup" operator="eq" value="0" /><condition attribute="ofs_openforpickup" operator="null" /></filter>`;

// Additional views named by logic specifications. "fetch" is the inner XML of <entity>;
// "cols" may name related columns as alias.column for link-entities with that alias.
export const EXTRA_VIEWS = [
  // BL22 · cases (D53)
  { table: "ofs_case", name: "My Active Cases", description: "Active cases the current user owns.",
    fetch: `<filter type="and">${active}<condition attribute="ownerid" operator="eq-userid" /></filter><order attribute="createdon" descending="true" />`,
    cols: ["ofs_title", "ofs_ticketnumber", "ofs_account", "ofs_priority", "ofs_casecategory", "statuscode", "createdon"] },
  { table: "ofs_case", name: "Cases in My Queues", description: "Active cases on a queue that the current user or one of their teams owns, and cases a team of theirs owns. Owner shows whether someone has taken the case (BL22.8).",
    fetch: `<filter type="and">${active}<filter type="or"><condition attribute="ownerid" operator="eq-userteams" /><condition entityname="q" attribute="ownerid" operator="eq-useroruserteams" /></filter></filter><link-entity name="queue" from="queueid" to="ofs_queue" link-type="outer" alias="q" /><order attribute="createdon" />`,
    cols: ["ofs_title", "ofs_ticketnumber", "ofs_account", "ofs_priority", "ofs_queue", "ownerid", "ofs_caseorigincode", "createdon"] },
  // BL22.8: a team owns the case. The join asks for a team; a condition on owninguser or owningteam finds the wrong cases,
  // because Dataverse keeps one owner id for both.
  { table: "ofs_case", name: "Unassigned Cases", description: "Active cases that a team owns: nobody has taken them yet (BL22.8).",
    fetch: `<filter type="and">${active}</filter><link-entity name="team" from="teamid" to="owningteam" link-type="any" /><order attribute="createdon" />`,
    cols: ["ofs_title", "ofs_ticketnumber", "ofs_account", "ofs_priority", "ofs_queue", "ownerid", "ofs_caseorigincode", "createdon"] },
  // BL22.18: shown by the Case Inbox control. A closed case is in it only while its newest email is unread.
  { table: "ofs_case", name: "Case Inbox", description: "Cases with email, the newest email first: active cases, and closed cases with an unread email (BL22.18).",
    fetch: `<filter type="and"><condition attribute="ofs_lastemailreceived" operator="not-null" /><filter type="or">${active}<condition attribute="ofs_unreademail" operator="eq" value="1" /></filter></filter><order attribute="ofs_lastemailreceived" descending="true" />`,
    cols: ["ofs_title", "ofs_ticketnumber", "ofs_account", "ofs_contact", "ofs_priority", "ofs_queue", "ownerid", "statuscode", "ofs_lastemailreceived", "ofs_unreademail", "statecode"],
    control: { name: "ofs_OpenFieldService.CaseInbox", dataSet: "cases" } },
  { table: "ofs_case", name: "Cases Ready to Resolve", description: "Active cases with work orders, none of them still Unscheduled, Scheduled or In Progress (BL22.13).",
    fetch: `<filter type="and">${active}</filter><link-entity name="ofs_workorder" from="ofs_servicerequest" to="ofs_caseid" link-type="any" /><link-entity name="ofs_workorder" from="ofs_servicerequest" to="ofs_caseid" link-type="not any"><filter type="and">${active}${openStatus}</filter></link-entity><order attribute="createdon" />`,
    cols: ["ofs_title", "ofs_ticketnumber", "ofs_account", "ofs_priority", "ownerid", "createdon"] },
  // BL22.10: the safety net. Email to a queue with Create Cases that is on no case 10 minutes after it came in: the flow is off or
  // failed, or it was an automatic reply. Last 14 days.
  { table: "email", name: "Emails Not Linked to a Case", description: "Received email to a queue with Create Cases that is regarding nothing after 10 minutes: the flow is off or failed, or it was an automatic reply (BL22.10).",
    fetch: `<filter type="and"><condition attribute="directioncode" operator="eq" value="0" /><condition attribute="regardingobjectid" operator="null" /><condition attribute="createdon" operator="olderthan-x-minutes" value="10" /><condition attribute="createdon" operator="last-x-days" value="14" /></filter><link-entity name="queue" from="queueid" to="acceptingentityid" link-type="any"><filter type="and"><condition attribute="ofs_createcases" operator="eq" value="1" /></filter></link-entity><order attribute="createdon" descending="true" />`,
    cols: ["subject", "sender", "acceptingentityid", "createdon"] },
  { table: "queue", name: "Case Queues", description: "Queues whose email becomes cases, with Create Cases set to Yes (BL22.9).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_createcases" operator="eq" value="1" /></filter><order attribute="name" />`,
    cols: ["name", "emailaddress", "ownerid", "ofs_sendautomaticresponse", "ofs_replytoclosedcase"] },
  // BL15.4 · schedule board requirement views
  { table: "ofs_resourcerequirement", name: "Active Requirements", description: "Requirements still to schedule, most urgent first (BL15.4). Jobs assigned to a technician or open for pickup are left out (BL21.9).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_status" operator="not-null" />${unassigned}</filter><link-entity name="ofs_requirementstatus" from="ofs_requirementstatusid" to="ofs_status" alias="rs"><filter><condition attribute="ofs_status" operator="eq" value="${P}" /></filter></link-entity><link-entity name="ofs_priority" from="ofs_priorityid" to="ofs_priority" link-type="outer" alias="pr"><attribute name="ofs_priorityvalue" /><order attribute="ofs_priorityvalue" descending="true" /></link-entity><order attribute="ofs_fromdate" />`,
    cols: ["ofs_name", "ofs_workorder", "ofs_priority", "ofs_duration", "ofs_fromdate", "ofs_todate", "ofs_status"] },
  { table: "ofs_resourcerequirement", name: "Unscheduled Work Orders", description: "Active requirements of work orders that are Unscheduled (BL15.4), not assigned to a technician or open for pickup (BL21.9).",
    fetch: `<filter type="and">${active}${unassigned}</filter><link-entity name="ofs_workorder" from="ofs_workorderid" to="ofs_workorder" alias="wo"><filter><condition attribute="ofs_systemstatus" operator="eq" value="${P}" /></filter></link-entity><link-entity name="ofs_requirementstatus" from="ofs_requirementstatusid" to="ofs_status" alias="rs"><filter><condition attribute="ofs_status" operator="eq" value="${P}" /></filter></link-entity><order attribute="ofs_fromdate" />`,
    cols: ["ofs_name", "ofs_workorder", "ofs_priority", "ofs_duration", "ofs_fromdate", "ofs_todate"] },
  { table: "ofs_resourcerequirement", name: "Overdue Requirements", description: "Active requirements whose To Date has passed (BL15.4).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_todate" operator="olderthan-x-days" value="1" /></filter><link-entity name="ofs_requirementstatus" from="ofs_requirementstatusid" to="ofs_status" alias="rs"><filter><condition attribute="ofs_status" operator="eq" value="${P}" /></filter></link-entity><order attribute="ofs_todate" />`,
    cols: ["ofs_name", "ofs_workorder", "ofs_priority", "ofs_duration", "ofs_todate"] },
  // BL21.3, BL21.4 · flexible planning (D52): the board's requirement tabs and the office's lists
  { table: "ofs_resourcerequirement", name: "Requirements To Plan", description: "Active requirements with no one assigned, not open for pickup and no live booking (BL21.9). Rows from before D52 have no Open for Pickup value, which counts as No.",
    fetch: `<filter type="and">${active}${unassigned}</filter><link-entity name="ofs_requirementstatus" from="ofs_requirementstatusid" to="ofs_status" alias="rs"><filter><condition attribute="ofs_status" operator="eq" value="${P}" /></filter></link-entity><link-entity name="ofs_bookableresourcebooking" from="ofs_resourcerequirement" to="ofs_resourcerequirementid" link-type="not any" alias="live"><filter>${active}</filter><link-entity name="ofs_bookingstatus" from="ofs_bookingstatusid" to="ofs_bookingstatus" alias="lbs"><filter><condition attribute="ofs_status" operator="ne" value="${P + 2}" /></filter></link-entity></link-entity><order attribute="ofs_todate" />`,
    cols: ["ofs_name", "ofs_workorder", "ofs_priority", "ofs_duration", "ofs_fromdate", "ofs_todate", "ofs_territory"] },
  { table: "ofs_resourcerequirement", name: "Open for Pickup", description: "Active requirements open for pickup by any technician who may do them (BL21.4).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_openforpickup" operator="eq" value="1" /></filter><link-entity name="ofs_requirementstatus" from="ofs_requirementstatusid" to="ofs_status" alias="rs"><filter><condition attribute="ofs_status" operator="eq" value="${P}" /></filter></link-entity><order attribute="ofs_todate" />`,
    cols: ["ofs_name", "ofs_workorder", "ofs_priority", "ofs_duration", "ofs_fromdate", "ofs_todate", "ofs_territory"] },
  { table: "ofs_resourcerequirement", name: "Assigned Jobs", description: "Active requirements assigned to a technician with nothing booked yet: the technician picks the time (BL21.2, BL21.3).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_assignedto" operator="not-null" /></filter><link-entity name="ofs_requirementstatus" from="ofs_requirementstatusid" to="ofs_status" alias="rs"><filter><condition attribute="ofs_status" operator="eq" value="${P}" /></filter></link-entity><link-entity name="ofs_bookableresourcebooking" from="ofs_resourcerequirement" to="ofs_resourcerequirementid" link-type="not any" alias="live"><filter>${active}</filter><link-entity name="ofs_bookingstatus" from="ofs_bookingstatusid" to="ofs_bookingstatus" alias="lbs"><filter><condition attribute="ofs_status" operator="ne" value="${P + 2}" /></filter></link-entity></link-entity><link-entity name="ofs_workorder" from="ofs_workorderid" to="ofs_workorder" link-type="outer" alias="wo"><attribute name="ofs_serviceaccount" /><attribute name="ofs_city" /></link-entity><order attribute="ofs_assignedto" /><order attribute="ofs_todate" />`,
    cols: ["ofs_workorder", "wo.ofs_serviceaccount", "wo.ofs_city", "ofs_assignedto", "ofs_assignedon", "ofs_duration", "ofs_fromdate", "ofs_todate"] },
  // BL15.3 · booking card fields
  { table: "ofs_bookableresourcebooking", name: "Schedule board card", description: "The columns shown on a booking card on the schedule board, in order (BL15.3).",
    fetch: `<filter type="and">${active}</filter><link-entity name="ofs_workorder" from="ofs_workorderid" to="ofs_workorder" link-type="outer" alias="wo"><attribute name="ofs_serviceaccount" /><attribute name="ofs_city" /><attribute name="ofs_primaryincidenttype" /></link-entity>`,
    cols: ["ofs_workorder", "wo.ofs_serviceaccount", "wo.ofs_city", "wo.ofs_primaryincidenttype"] },
  // BL11.2 · technician app views
  { table: "ofs_bookableresourcebooking", name: "My Bookings", description: "Active bookings of the current user's resource (BL11.2).",
    fetch: `<filter type="and">${active}</filter><link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_resource" alias="res"><filter><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity><order attribute="ofs_starttime" />`,
    cols: ["ofs_name", "ofs_starttime", "ofs_endtime", "ofs_bookingstatus", "ofs_workorder"] },
  { table: "ofs_workorder", name: "My Booked Work Orders", description: "Work orders the current user is booked on that are not completed, posted or canceled (BL11.2).",
    fetch: `<filter type="and">${active}${openStatus}</filter><link-entity name="ofs_bookableresourcebooking" from="ofs_workorder" to="ofs_workorderid" alias="bk" link-type="any"><filter>${active}</filter><link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_resource" alias="bres"><filter><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity></link-entity><order attribute="ofs_name" descending="true" />`,
    cols: ["ofs_name", "ofs_serviceaccount", "ofs_primaryincidenttype", "ofs_systemstatus", "ofs_city"] },
  // D52, BL21.6: the work orders whose job is assigned to the current user's resource and not booked yet, in the technician app.
  { table: "ofs_workorder", name: "My Assigned Work Orders", description: "Work orders with an active job assigned to the current user's resource and nothing booked yet (BL21.3). Booked, they are in My Booked Work Orders.",
    fetch: `<filter type="and">${active}<condition attribute="ofs_systemstatus" operator="eq" value="${P}" /></filter><link-entity name="ofs_resourcerequirement" from="ofs_workorder" to="ofs_workorderid" alias="job" link-type="any"><filter>${active}</filter><link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_assignedto" alias="jres"><filter><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity></link-entity><order attribute="ofs_name" descending="true" />`,
    cols: ["ofs_name", "ofs_serviceaccount", "ofs_primaryincidenttype", "ofs_systemstatus", "ofs_city"] },
  // BL11.2: the work orders the user was booked on that are done, newest first; the two lists above leave them out.
  { table: "ofs_workorder", name: "My Completed Work Orders", description: "Work orders the current user is booked on that are completed or posted (BL11.2).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_systemstatus" operator="in"><value>${P + 3}</value><value>${P + 4}</value></condition></filter><link-entity name="ofs_bookableresourcebooking" from="ofs_workorder" to="ofs_workorderid" alias="bk" link-type="any"><filter>${active}</filter><link-entity name="ofs_bookableresource" from="ofs_bookableresourceid" to="ofs_resource" alias="bres"><filter><condition attribute="ofs_userid" operator="eq-userid" /></filter></link-entity></link-entity><order attribute="modifiedon" descending="true" />`,
    cols: ["ofs_name", "ofs_serviceaccount", "ofs_primaryincidenttype", "ofs_systemstatus", "ofs_city"] },
  { table: "ofs_workorder", name: "Unscheduled Work Orders", description: "Active work orders with System Status Unscheduled, except those whose job is assigned to a technician or open for pickup (BL21.9).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_systemstatus" operator="eq" value="${P}" /></filter><link-entity name="ofs_resourcerequirement" from="ofs_workorder" to="ofs_workorderid" link-type="not any" alias="taken"><filter type="and">${active}<filter type="or"><condition attribute="ofs_assignedto" operator="not-null" /><condition attribute="ofs_openforpickup" operator="eq" value="1" /></filter></filter></link-entity><order attribute="createdon" descending="true" />`,
    cols: ["ofs_name", "ofs_serviceaccount", "ofs_workordertype", "ofs_primaryincidenttype", "ofs_priority", "createdon"] },
  { table: "ofs_workorder", name: "Open Work Orders", description: "Active work orders that are not completed, posted or canceled.",
    fetch: `<filter type="and">${active}<condition attribute="ofs_systemstatus" operator="in"><value>${P}</value><value>${P + 1}</value><value>${P + 2}</value></condition></filter><order attribute="createdon" descending="true" />`,
    cols: ["ofs_name", "ofs_serviceaccount", "ofs_systemstatus", "ofs_priority", "ofs_primaryincidenttype", "createdon"] },
  // BL08.1, BL08.2 · product and service lookup views
  { table: "ofs_product", name: "Products for work orders", description: "Active products of type Inventory or Non-Inventory (BL08.1).", lookupFor: "ofs_workorderproduct.ofs_product",
    fetch: `<filter type="and">${active}<condition attribute="ofs_fieldserviceproducttype" operator="in"><value>${P}</value><value>${P + 1}</value></condition></filter><order attribute="ofs_name" />`,
    cols: ["ofs_name", "ofs_productnumber", "ofs_fieldserviceproducttype", "ofs_price"] },
  { table: "ofs_product", name: "Services for work orders", description: "Active products of type Service (BL08.2).", lookupFor: "ofs_workorderservice.ofs_service",
    fetch: `<filter type="and">${active}<condition attribute="ofs_fieldserviceproducttype" operator="eq" value="${P + 2}" /></filter><order attribute="ofs_name" />`,
    cols: ["ofs_name", "ofs_productnumber", "ofs_price"] },
  // BL13.14 · technicians create time off only for their own resource
  { table: "ofs_bookableresource", name: "My Resource", description: "The current user's own resource (BL13.14).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_userid" operator="eq-userid" /></filter>`,
    cols: ["ofs_name", "ofs_resourcetype"] },
  // BL20.1, BL20.3 · crews, and resources that can be booked one by one
  { table: "ofs_bookableresource", name: "Crews", description: "Active resources of type Crew (BL20.1).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_resourcetype" operator="eq" value="${P + 6}" /></filter><order attribute="ofs_name" />`,
    cols: ["ofs_name", "ofs_timezone"] },
  { table: "ofs_bookableresource", name: "Bookable Resources Without Crews", description: "Active resources that aren't crews: crew members, and the resource of a single booking (BL20.1, BL20.3).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_resourcetype" operator="ne" value="${P + 6}" /></filter><order attribute="ofs_name" />`,
    cols: ["ofs_name", "ofs_resourcetype", "ofs_userid", "ofs_timezone"] },
  // BL16.18 · agreement monitoring
  { table: "ofs_agreementbookingdate", name: "Missed booking dates", description: "Active booking dates whose Booking Date has passed without a work order: the clock is off, or generation failed (BL16.18).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_status" operator="eq" value="${P}" /><condition attribute="ofs_workorder" operator="null" /><condition attribute="ofs_bookingdate" operator="olderthan-x-days" value="1" /></filter><order attribute="ofs_bookingdate" />`,
    cols: ["ofs_name", "ofs_bookingdate", "ofs_agreement", "ofs_processstartedon", "ofs_postponegenerationuntil"] },
  // BL17.4 · inspection templates offered on service tasks
  { table: "ofs_inspection", name: "Published Inspection Templates", description: "Active, published inspection templates, offered on service tasks (BL17.4).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_state" operator="eq" value="${P + 1}" /></filter><order attribute="ofs_name" />`,
    cols: ["ofs_name", "ofs_version", "ofs_publishedon"] },
  // BL17.10 · inspection reporting
  { table: "ofs_questionresponse", name: "Inspection Answers Last 30 Days", description: "Answers of inspections submitted in the last 30 days (BL17.10).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_submittedon" operator="last-x-days" value="30" /></filter><order attribute="ofs_submittedon" descending="true" />`,
    cols: ["ofs_name", "ofs_response", "ofs_numericvalue", "ofs_row", "ofs_workorder", "ofs_customerasset", "ofs_serviceaccount", "ofs_resource", "ofs_submittedon"] },
  { table: "ofs_workorderservicetask", name: "Inspections", description: "Work order service tasks that have an inspection, with their Result (BL17.7).",
    fetch: `<filter type="and">${active}<condition attribute="ofs_inspectionenabled" operator="eq" value="1" /></filter><order attribute="modifiedon" descending="true" />`,
    cols: ["ofs_name", "ofs_workorder", "ofs_inspection", "ofs_inspectiontaskresult", "ofs_percentcomplete", "modifiedon"] },
  // BL14.6 · export to the ERP
  { table: "ofs_invoice", name: "Invoices to transfer", description: "New invoices, for export to the ERP (BL14.6).",
    fetch: `<filter type="and">${active}</filter><link-entity name="account" from="accountid" to="ofs_customerid" link-type="outer" alias="cust"><attribute name="accountnumber" /><attribute name="name" /></link-entity><link-entity name="ofs_workorder" from="ofs_workorderid" to="ofs_workorder" link-type="outer" alias="wo"><attribute name="ofs_name" /></link-entity><order attribute="ofs_invoicenumber" />`,
    cols: ["ofs_invoicenumber", "cust.accountnumber", "cust.name", "ofs_datedelivered", "wo.ofs_name"] },
  { table: "ofs_invoicedetail", name: "Invoice lines to transfer", description: "Lines of New invoices, without prices, for when the ERP prices everything (BL14.6).",
    fetch: `<link-entity name="ofs_invoice" from="ofs_invoiceid" to="ofs_invoiceid" alias="inv"><attribute name="ofs_invoicenumber" /><filter>${active}</filter></link-entity><link-entity name="ofs_product" from="ofs_productid" to="ofs_productid" alias="prod"><attribute name="ofs_productnumber" /><attribute name="ofs_fieldserviceproducttype" /></link-entity><link-entity name="ofs_uom" from="ofs_uomid" to="ofs_uomid" alias="unit"><attribute name="ofs_name" /></link-entity><order attribute="ofs_lineitemnumber" />`,
    cols: ["inv.ofs_invoicenumber", "ofs_lineitemnumber", "prod.ofs_productnumber", "prod.ofs_fieldserviceproducttype", "ofs_description", "ofs_quantity", "unit.ofs_name"] },
  { table: "ofs_invoicedetail", name: "Invoice lines to transfer, with prices", description: "Lines of New invoices, with prices (BL14.6).",
    fetch: `<link-entity name="ofs_invoice" from="ofs_invoiceid" to="ofs_invoiceid" alias="inv"><attribute name="ofs_invoicenumber" /><filter>${active}</filter></link-entity><link-entity name="ofs_product" from="ofs_productid" to="ofs_productid" alias="prod"><attribute name="ofs_productnumber" /><attribute name="ofs_fieldserviceproducttype" /></link-entity><link-entity name="ofs_uom" from="ofs_uomid" to="ofs_uomid" alias="unit"><attribute name="ofs_name" /></link-entity><order attribute="ofs_lineitemnumber" />`,
    cols: ["inv.ofs_invoicenumber", "ofs_lineitemnumber", "prod.ofs_productnumber", "prod.ofs_fieldserviceproducttype", "ofs_description", "ofs_quantity", "unit.ofs_name", "ofs_priceperunit", "ofs_manualdiscountamount", "ofs_extendedamount"] },
];
