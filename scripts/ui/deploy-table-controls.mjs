// Sets code components as a table's own control for its lists, per form factor, as the classic
// table "Controls" tab does: My work (D52, BL21.6) replaces the booking list on phones and tablets,
// the way Field Service's booking calendar does. The web keeps the standard grid.
// Run after the control is pushed and in the solution (ui/add-controls.mjs): node ui/deploy-table-controls.mjs
import { get, patch, post, q, log } from "../lib/dataverse.mjs";

/** Form factors: 0 web, 1 tablet, 2 phone. Dataverse wants all three; the others keep the standard read-only grid. */
const TABLE_CONTROLS = [
  { table: "ofs_bookableresourcebooking", control: "ofs_OpenFieldService.MyWork", dataSet: "bookings", formFactors: [1, 2] },
];
const STANDARD = { control: "MscrmControls.Grid.ReadOnlyGrid", dataSet: "Grid" };

/** The grid control's id that every list's control description starts with. */
const GRID = "{E7A81278-8635-4d9e-8D4D-59480B391C5B}";

for (const t of TABLE_CONTROLS) {
  const c = (await get(`customcontrols?$select=customcontrolid&$filter=name eq ${q(t.control)}`)).value[0];
  if (!c) throw new Error(`${t.control} isn't in the environment yet: push it with pac pcf push first.`);
  const row = (await get(`customcontroldefaultconfigs?$select=customcontroldefaultconfigid,controldescriptionxml&$filter=primaryentitytypecode eq ${q(t.table)}`)).value[0];
  if (!row) throw new Error(`${t.table} has no control configuration row.`);
  const xml = `<controlDescriptions><controlDescription><customControl id="${GRID}"><parameters /></customControl>`
    + [0, 1, 2].map((f) => {
      const c = t.formFactors.includes(f) ? t : STANDARD;
      return `<customControl formFactor="${f}" name="${c.control}"><parameters><data-set name="${c.dataSet}"><columnsDefaultView /></data-set></parameters></customControl>`;
    }).join("")
    + `</controlDescription></controlDescriptions>`;
  if (row.controldescriptionxml === xml) { log(t.table, "already uses", t.control); continue; }
  await patch(`customcontroldefaultconfigs(${row.customcontroldefaultconfigid})`, { controldescriptionxml: xml });
  await post("PublishXml", { ParameterXml: `<importexportxml><entities><entity>${t.table}</entity></entities></importexportxml>` });
  log(t.table, "lists use", t.control, "on form factors", t.formFactors.join(", "));
}
