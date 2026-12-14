// Registers the plugin steps listed in steps.mjs, from any OS (no Plugin Registration Tool).
// Creates missing steps and images, updates changed ones, and removes steps of our
// plugin types that are no longer listed. Safe to run again.
//
// Run: node plugins/register-steps.mjs

import { get, post, patch, del, q, log } from "../lib/dataverse.mjs";
import { STEPS, CUSTOM_APIS } from "./steps.mjs";

const PACKAGE = "ofs_OpenFieldService.Plugins";
const STAGES = { prevalidation: 10, preoperation: 20, postoperation: 40 };
const MODES = { sync: 0, async: 1 };
const IMAGE_TYPES = { pre: 0, post: 1, both: 2 };

const pkg = (await get(`pluginpackages?$select=pluginpackageid&$filter=uniquename eq ${q(PACKAGE)}`)).value[0];
if (!pkg) throw new Error(`Plugin package ${PACKAGE} not found. Run plugins/deploy-package.mjs first.`);
const assembly = (await get(`pluginassemblies?$select=pluginassemblyid&$filter=_packageid_value eq ${pkg.pluginpackageid}`)).value[0];
const types = (await get(`plugintypes?$select=plugintypeid,typename&$filter=_pluginassemblyid_value eq ${assembly.pluginassemblyid}`)).value;
const typeByName = new Map(types.map((t) => [t.typename, t.plugintypeid]));

const messageCache = new Map();
async function messageId(name) {
  if (!messageCache.has(name)) {
    const m = (await get(`sdkmessages?$select=sdkmessageid&$filter=name eq ${q(name)}`)).value[0];
    if (!m) throw new Error(`Unknown message ${name}`);
    messageCache.set(name, m.sdkmessageid);
  }
  return messageCache.get(name);
}
async function filterId(message, entity) {
  const mid = await messageId(message);
  const f = (await get(`sdkmessagefilters?$select=sdkmessagefilterid&$filter=_sdkmessageid_value eq ${mid} and primaryobjecttypecode eq ${q(entity)}`)).value[0];
  if (!f) throw new Error(`Message ${message} is not available for table ${entity}`);
  return f.sdkmessagefilterid;
}

const stepName = (s) => `OFS ${s.rule}: ${s.type.split(".").pop()} on ${s.message} of ${s.entity} (${s.stage}${s.mode === "async" ? ", async" : ""})`;

const wanted = new Set();
for (const s of STEPS) {
  const typeId = typeByName.get(s.type);
  if (!typeId) throw new Error(`Plugin type ${s.type} not in the package. Deploy the latest build.`);
  const name = stepName(s);
  wanted.add(name);
  const body = {
    name,
    description: s.description ?? s.rule,
    stage: STAGES[s.stage],
    mode: MODES[s.mode ?? "sync"],
    rank: s.rank ?? 1,
    supporteddeployment: 0,
    asyncautodelete: (s.mode ?? "sync") === "async",
    filteringattributes: s.filteringAttributes ? s.filteringAttributes.join(",") : null,
    configuration: s.configuration ?? null,
    "sdkmessageid@odata.bind": `/sdkmessages(${await messageId(s.message)})`,
    "sdkmessagefilterid@odata.bind": `/sdkmessagefilters(${await filterId(s.message, s.entity)})`,
    "eventhandler_plugintype@odata.bind": `/plugintypes(${typeId})`,
  };
  const existing = (await get(`sdkmessageprocessingsteps?$select=sdkmessageprocessingstepid&$filter=name eq ${q(name)}`)).value[0];
  let stepId;
  if (existing) {
    stepId = existing.sdkmessageprocessingstepid;
    await patch(`sdkmessageprocessingsteps(${stepId})`, body);
    log("Updated", name);
  } else {
    stepId = (await post("sdkmessageprocessingsteps", body, { solution: true })).entityId;
    log("Created", name);
  }

  const images = (await get(`sdkmessageprocessingstepimages?$select=sdkmessageprocessingstepimageid,entityalias&$filter=_sdkmessageprocessingstepid_value eq ${stepId}`)).value;
  const wantedImages = new Set((s.images ?? []).map((i) => i.alias));
  for (const img of images) {
    if (!wantedImages.has(img.entityalias)) { await del(`sdkmessageprocessingstepimages(${img.sdkmessageprocessingstepimageid})`); log("  removed image", img.entityalias); }
  }
  for (const i of s.images ?? []) {
    const imgBody = {
      name: i.alias, entityalias: i.alias, imagetype: IMAGE_TYPES[i.type],
      messagepropertyname: i.property ?? (s.message === "Create" ? "Id" : "Target"), // Create images use "Id"
      attributes: i.attributes ? i.attributes.join(",") : null,
      "sdkmessageprocessingstepid@odata.bind": `/sdkmessageprocessingsteps(${stepId})`,
    };
    const found = images.find((x) => x.entityalias === i.alias);
    if (found) await patch(`sdkmessageprocessingstepimages(${found.sdkmessageprocessingstepimageid})`, imgBody);
    else await post("sdkmessageprocessingstepimages", imgBody, { solution: true });
  }
}

// Custom APIs: created once with their binding and responses; later runs update the plugin
// type, labels and privilege (Dataverse doesn't allow changing the binding afterwards).
for (const api of CUSTOM_APIS) {
  const typeId = typeByName.get(api.type);
  if (!typeId) throw new Error(`Plugin type ${api.type} not in the package. Deploy the latest build.`);
  const labels = { name: api.name, displayname: api.name, description: api.description, executeprivilegename: api.privilege ?? null };
  let found = (await get(`customapis?$select=customapiid&$filter=uniquename eq ${q(api.uniqueName)}`)).value[0];
  let apiId = found?.customapiid;
  if (apiId) {
    await patch(`customapis(${apiId})`, { ...labels, "PluginTypeId@odata.bind": `/plugintypes(${typeId})` });
    log("Updated Custom API", api.uniqueName);
  } else {
    apiId = (await post("customapis", {
      uniquename: api.uniqueName, ...labels,
      bindingtype: api.boundEntity ? 1 : 0, ...(api.boundEntity ? { boundentitylogicalname: api.boundEntity } : {}),
      isfunction: false, isprivate: false, allowedcustomprocessingsteptype: 0,
      "PluginTypeId@odata.bind": `/plugintypes(${typeId})`,
    }, { solution: true })).entityId;
    log("Created Custom API", api.uniqueName);
  }
  const requests = (await get(`customapirequestparameters?$select=customapirequestparameterid,uniquename&$filter=_customapiid_value eq ${apiId}`)).value;
  for (const p of api.parameters ?? []) {
    if (requests.some((x) => x.uniquename === p.uniqueName)) continue;
    await post("customapirequestparameters", {
      uniquename: p.uniqueName, name: p.name, displayname: p.name, description: p.name, type: p.type, isoptional: !!p.optional,
      "CustomAPIId@odata.bind": `/customapis(${apiId})`,
    }, { solution: true });
    log("  + parameter", p.uniqueName);
  }
  const responses = (await get(`customapiresponseproperties?$select=customapiresponsepropertyid,uniquename&$filter=_customapiid_value eq ${apiId}`)).value;
  for (const r of api.responses ?? []) {
    if (responses.some((x) => x.uniquename === r.uniqueName)) continue;
    await post("customapiresponseproperties", {
      uniquename: r.uniqueName, name: r.name, displayname: r.name, description: r.name, type: r.type,
      "CustomAPIId@odata.bind": `/customapis(${apiId})`,
    }, { solution: true });
    log("  + response", r.uniqueName);
  }
}

// Remove steps of our plugin types that are no longer listed.
for (const [typename, typeId] of typeByName) {
  const steps = (await get(`sdkmessageprocessingsteps?$select=sdkmessageprocessingstepid,name,stage&$filter=_eventhandler_value eq ${typeId}`)).value;
  for (const st of steps) {
    if (st.stage === 30) continue; // a Custom API's main operation, which Dataverse manages
    if (!wanted.has(st.name)) { await del(`sdkmessageprocessingsteps(${st.sdkmessageprocessingstepid})`); log("Removed", st.name, `(${typename})`); }
  }
}
log(`Done: ${STEPS.length} step(s) and ${CUSTOM_APIS.length} Custom API(s) registered.`);
