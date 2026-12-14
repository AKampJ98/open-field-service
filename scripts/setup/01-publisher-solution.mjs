// Creates the Open Field Service publisher and solution, or checks they match (D38, D40).
// Safe to run again.

import { get, post, patch, q, log, SOLUTION, PREFIX } from "../lib/dataverse.mjs";

export const PUBLISHER = {
  uniquename: "OpenFieldService",
  friendlyname: "Open Field Service",
  customizationprefix: PREFIX,
  customizationoptionvalueprefix: 58312, // Recorded in the decision log (D38). Never Field Service's 69097.
  description: "Publisher of Open Field Service, an open-source field service app for Power Apps and Dataverse.",
};

const SOLUTION_DEF = {
  uniquename: SOLUTION,
  friendlyname: "Open Field Service",
  version: "1.0.0.0",
  description: "Open Field Service: work orders, scheduling, work hours, technician app and invoice basis on Power Apps Premium.",
};

async function ensurePublisher() {
  const found = (await get(`publishers?$select=publisherid,uniquename,customizationprefix,customizationoptionvalueprefix&$filter=uniquename eq ${q(PUBLISHER.uniquename)}`)).value;
  if (found.length) {
    const p = found[0];
    if (p.customizationprefix !== PUBLISHER.customizationprefix || p.customizationoptionvalueprefix !== PUBLISHER.customizationoptionvalueprefix) {
      throw new Error(`Publisher exists with prefix ${p.customizationprefix}/${p.customizationoptionvalueprefix}; expected ${PUBLISHER.customizationprefix}/${PUBLISHER.customizationoptionvalueprefix}. Prefixes can't be changed.`);
    }
    await patch(`publishers(${p.publisherid})`, { friendlyname: PUBLISHER.friendlyname, description: PUBLISHER.description });
    log("Publisher exists:", p.uniquename, p.publisherid);
    return p.publisherid;
  }
  const clash = (await get(`publishers?$select=uniquename&$filter=customizationprefix eq ${q(PREFIX)} or customizationoptionvalueprefix eq ${PUBLISHER.customizationoptionvalueprefix}`)).value;
  if (clash.length) throw new Error(`Another publisher already uses prefix ${PREFIX} or ${PUBLISHER.customizationoptionvalueprefix}: ${clash.map((c) => c.uniquename).join(", ")}`);
  const res = await post("publishers", PUBLISHER);
  log("Publisher created:", res.entityId);
  return res.entityId;
}

async function ensureSolution(publisherId) {
  const found = (await get(`solutions?$select=solutionid,uniquename,version,_publisherid_value&$filter=uniquename eq ${q(SOLUTION)}`)).value;
  if (found.length) {
    const s = found[0];
    if (s._publisherid_value !== publisherId) throw new Error(`Solution ${SOLUTION} belongs to another publisher.`);
    log("Solution exists:", s.uniquename, s.version);
    return s.solutionid;
  }
  const res = await post("solutions", { ...SOLUTION_DEF, "publisherid@odata.bind": `/publishers(${publisherId})` });
  log("Solution created:", res.entityId);
  return res.entityId;
}

const publisherId = await ensurePublisher();
await ensureSolution(publisherId);
