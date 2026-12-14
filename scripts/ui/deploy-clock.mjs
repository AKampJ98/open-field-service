// The agreements clock (D41, BL16.7): a scheduled cloud flow, "Open Field Service - Process
// agreements", that runs every hour and only calls the Custom API ofs_ProcessAgreements. It
// holds no logic. Creates or updates the flow and its Dataverse connection reference in the
// solution. Safe to run again.
//
// The flow is created switched off here; in the development environment a person sets a Dataverse
// connection on the connection reference in the solution (not in the flow designer, which makes a
// second connection reference) and turns the flow on. The solution keeps that state, so at a
// company the import switches the clock on (docs/administrator-guide.md, "Agreements").
//
// Run: node ui/deploy-clock.mjs

import { get, post, patch, q, log } from "../lib/dataverse.mjs";

const FLOW_NAME = "Open Field Service - Process agreements";
const REFERENCE = "ofs_sharedcommondataserviceforapps_clock";
const CONNECTOR = "/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps";

// The setup flow (D48, ui/deploy-setup-flow.mjs) uses the same connection reference.
const referenceLabels = {
  connectionreferencedisplayname: "Open Field Service - Dataverse",
  description: "The Dataverse connection the agreements clock (D41, BL16.7) and the setup flow (D48) run with.",
};
let reference = (await get(`connectionreferences?$select=connectionreferenceid,connectionreferencedisplayname&$filter=connectionreferencelogicalname eq ${q(REFERENCE)}`)).value[0];
if (!reference) {
  await post("connectionreferences", { connectionreferencelogicalname: REFERENCE, ...referenceLabels, connectorid: CONNECTOR }, { solution: true });
  log("created connection reference", REFERENCE);
} else if (reference.connectionreferencedisplayname !== referenceLabels.connectionreferencedisplayname) {
  await patch(`connectionreferences(${reference.connectionreferenceid})`, referenceLabels);
  log("renamed connection reference", REFERENCE);
} else log("exists  connection reference", REFERENCE);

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
        Every_hour: { type: "Recurrence", recurrence: { frequency: "Hour", interval: 1 } },
      },
      actions: {
        Process_agreements: {
          type: "OpenApiConnection",
          runAfter: {},
          inputs: {
            host: { connectionName: "shared_commondataserviceforapps", operationId: "PerformUnboundAction", apiId: CONNECTOR },
            parameters: { actionName: "ofs_ProcessAgreements" },
            authentication: "@parameters('$authentication')",
          },
        },
      },
    },
  },
  schemaVersion: "1.0.0.0",
};

const body = {
  name: FLOW_NAME,
  description: "Every hour, calls Process Agreements (ofs_ProcessAgreements), which expires agreements, tops up booking dates and hands due booking dates to their background jobs. Holds no logic (D41, BL16.7).",
  clientdata: JSON.stringify(clientdata),
};
const flow = (await get(`workflows?$select=workflowid,statecode&$filter=category eq 5 and name eq ${q(FLOW_NAME)}`)).value[0];
if (flow) {
  if (flow.statecode === 1) log("The flow is on; leaving its definition alone. Turn it off to update it.");
  else { await patch(`workflows(${flow.workflowid})`, body); log("updated flow", FLOW_NAME); }
} else {
  await post("workflows", { ...body, category: 5, type: 1, primaryentity: "none" }, { solution: true });
  log("created flow", FLOW_NAME, "(off: connect it and turn it on)");
}
