// Column mappings on relationships: values copied to a new child row created from its
// parent's form. BL10.3: a time entry created from a booking takes the booking's resource,
// work order and name. BL16.4: incidents and lines added to an agreement booking setup take its
// agreement. Safe to run again.
//
// Run: node schema/mappings.mjs

import { get, post, q, log } from "../lib/dataverse.mjs";

const MAPPINGS = [
  { source: "ofs_bookableresourcebooking", target: "ofs_timeentry", rule: "BL10.3",
    columns: [["ofs_resource", "ofs_bookableresource"], ["ofs_workorder", "ofs_workorder"], ["ofs_name", "ofs_description"]] },
  ...["ofs_agreementbookingincident", "ofs_agreementbookingproduct", "ofs_agreementbookingservice", "ofs_agreementbookingservicetask"].map((target) => (
    { source: "ofs_agreementbookingsetup", target, rule: "BL16.4", columns: [["ofs_agreement", "ofs_agreement"]] })),
];

for (const m of MAPPINGS) {
  const map = (await get(`entitymaps?$select=entitymapid&$filter=sourceentityname eq ${q(m.source)} and targetentityname eq ${q(m.target)}`)).value[0];
  if (!map) throw new Error(`No entity map from ${m.source} to ${m.target}; the relationship must exist first.`);
  const existing = (await get(`attributemaps?$select=sourceattributename,targetattributename&$filter=_entitymapid_value eq ${map.entitymapid}`)).value;
  for (const [from, to] of m.columns) {
    if (existing.some((a) => a.sourceattributename === from && a.targetattributename === to)) { log("exists ", `${m.source}.${from} → ${m.target}.${to}`); continue; }
    await post("attributemaps", { sourceattributename: from, targetattributename: to, "entitymapid@odata.bind": `/entitymaps(${map.entitymapid})` }, { solution: true });
    log("created", `${m.source}.${from} → ${m.target}.${to} (${m.rule})`);
  }
}
await post("PublishXml", { ParameterXml: `<importexportxml><entities>${[...new Set(MAPPINGS.flatMap((m) => [m.source, m.target]))].map((t) => `<entity>${t}</entity>`).join("")}</entities></importexportxml>` });
log("Published.");
