// Adds the project's PCF controls (pushed with `pac pcf push`) to the OpenFieldService solution.
// Run: node ui/add-controls.mjs
import { get, post, q, log } from "../lib/dataverse.mjs";
const CONTROLS = ["ofs_OpenFieldService.WorkHoursEditor", "ofs_OpenFieldService.WorkHoursCalendar", "ofs_OpenFieldService.ScheduleBoard", "ofs_OpenFieldService.AgreementRecurrence", "ofs_OpenFieldService.TimeOnly",
  "ofs_OpenFieldService.Inspection", "ofs_OpenFieldService.InspectionDesigner", "ofs_OpenFieldService.WorkOrderLines", "ofs_OpenFieldService.MyWork",
  "ofs_OpenFieldService.EmailTemplate", "ofs_OpenFieldService.AttachmentViewer",
  "ofs_OpenFieldService.CaseEmails", "ofs_OpenFieldService.CaseInbox", "ofs_OpenFieldService.AssetList", "ofs_OpenFieldService.Directions"];
for (const name of CONTROLS) {
  const c = (await get(`customcontrols?$select=customcontrolid,name&$filter=name eq ${q(name)}`)).value[0];
  if (!c) { log("not pushed yet:", name); continue; }
  await post("AddSolutionComponent", { ComponentId: c.customcontrolid, ComponentType: 66, SolutionUniqueName: "OpenFieldService", AddRequiredComponents: false });
  log("in solution:", name);
}
