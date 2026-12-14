// The setup flow (D48): a scheduled cloud flow, "Open Field Service - Add starting data after install", that adds the
// starting data when the solution is imported without the package, for example in Power Apps.
// It calls the Custom API ofs_SetUp, which adds the starting data unless Booking Setup Metadata
// exists, and then switches itself off where Open Field Service is a managed solution. It holds
// no other logic. Creates or updates the flow in the solution. Safe to run again.
//
// A scheduled flow runs as soon as it is switched on, so at a company it runs right after the
// import and switches itself off. If that run fails, it tries again every 15 minutes until one
// succeeds. The solution keeps a flow's on or off state from the development environment, so the
// flow must stay on here: in the development environment the solution is unmanaged, and the flow
// never switches itself off.
//
// The flow has a fixed id, so it can switch itself off by its own Dataverse record. It shares the
// agreements clock's connection reference, so an import asks for at most one connection.
//
// Run after ui/deploy-clock.mjs and plugins/register-steps.mjs: node ui/deploy-setup-flow.mjs

import { get, post, patch, q, log } from "../lib/dataverse.mjs";

export const SETUP_FLOW_ID = "6f1a0008-0000-4000-8000-000000000001";
const FLOW_NAME = "Open Field Service - Add starting data after install";
const REFERENCE = "ofs_sharedcommondataserviceforapps_clock";
const CONNECTOR = "/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps";

const reference = (await get(`connectionreferences?$select=connectionreferenceid&$filter=connectionreferencelogicalname eq ${q(REFERENCE)}`)).value[0];
if (!reference) throw new Error(`Connection reference ${REFERENCE} not found: run ui/deploy-clock.mjs first.`);

const dataverse = (operationId, parameters) => ({
  type: "OpenApiConnection",
  inputs: {
    host: { connectionName: "shared_commondataserviceforapps", operationId, apiId: CONNECTOR },
    parameters,
    authentication: "@parameters('$authentication')",
  },
});

const clientdata = {
  properties: {
    connectionReferences: {
      shared_commondataserviceforapps: {
        runtimeSource: "embedded",
        connection: { connectionReferenceLogicalName: REFERENCE },
        api: { name: "shared_commondataserviceforapps" },
      },
    },
    definition: {
      $schema: "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
      contentVersion: "1.0.0.0",
      parameters: {
        $connections: { defaultValue: {}, type: "Object" },
        $authentication: { defaultValue: {}, type: "SecureObject" },
      },
      triggers: {
        Every_15_minutes: { type: "Recurrence", recurrence: { frequency: "Minute", interval: 15 } },
      },
      actions: {
        Add_starting_data: { ...dataverse("PerformUnboundAction", { actionName: "ofs_SetUp" }), runAfter: {} },
        If_Open_Field_Service_is_managed: {
          type: "If",
          runAfter: { Add_starting_data: ["Succeeded"] },
          expression: { and: [{ equals: ["@outputs('Add_starting_data')?['body/Managed']", true] }] },
          actions: {
            Switch_this_flow_off: {
              ...dataverse("UpdateRecord", { entityName: "workflows", recordId: SETUP_FLOW_ID, "item/statecode": 0, "item/statuscode": 1 }),
              runAfter: {},
            },
          },
          else: { actions: {} },
        },
      },
    },
  },
  schemaVersion: "1.0.0.0",
};

const body = {
  name: FLOW_NAME,
  description: "Adds the starting data when Open Field Service was imported without its package, by calling Set Up Open Field Service (ofs_SetUp), then switches itself off. Runs right after the import (D48).",
  clientdata: JSON.stringify(clientdata),
};

const flow = (await get(`workflows?$select=workflowid,statecode&$filter=workflowid eq ${SETUP_FLOW_ID}`)).value[0];
if (flow) {
  if (flow.statecode === 1) await patch(`workflows(${SETUP_FLOW_ID})`, { statecode: 0, statuscode: 1 });
  await patch(`workflows(${SETUP_FLOW_ID})`, body);
  log("updated flow", FLOW_NAME);
} else {
  await post("workflows", { workflowid: SETUP_FLOW_ID, ...body, category: 5, type: 1, primaryentity: "none" }, { solution: true });
  log("created flow", FLOW_NAME);
}
// On, so the solution is exported with the flow on (see above).
await patch(`workflows(${SETUP_FLOW_ID})`, { statecode: 1, statuscode: 2 });
log("switched on", FLOW_NAME);
