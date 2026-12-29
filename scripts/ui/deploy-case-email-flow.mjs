// Email to cases (D53, BL22.10–BL22.11): a cloud flow, "Open Field Service - Create cases from email",
// that runs for each email Dataverse receives and calls the Custom API ofs_ProcessCaseEmail. The Custom
// API decides everything: email to a queue without Create Cases is left alone. When it has written an
// acknowledgement, the flow sends it in a second step, so a failed send shows in the flow's run history
// and never undoes the case. Holds no logic of its own.
//
// It uses the "Open Field Service - Dataverse" connection reference of the clock (ui/deploy-clock.mjs).
// The flow ships switched off: a company that uses email to cases turns it on
// (docs/administrator-guide.md, "Cases"). Leave it off in the development environment before exporting.
//
// Run: node ui/deploy-case-email-flow.mjs

import { get, post, patch, q, log } from "../lib/dataverse.mjs";

const FLOW_NAME = "Open Field Service - Create cases from email";
const REFERENCE = "ofs_sharedcommondataserviceforapps_clock";
const CONNECTOR = "/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps";
const NO_ID = "00000000-0000-0000-0000-000000000000";

const reference = (await get(`connectionreferences?$select=connectionreferenceid&$filter=connectionreferencelogicalname eq ${q(REFERENCE)}`)).value[0];
if (!reference) throw new Error(`Connection reference ${REFERENCE} not found: run ui/deploy-clock.mjs first.`);

const host = (operationId) => ({ connectionName: "shared_commondataserviceforapps", operationId, apiId: CONNECTOR });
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
        // Dataverse's "When a row is added, modified or deleted": message 1 Added, scope 4 Organization, received email only.
        When_an_email_is_received: {
          type: "OpenApiConnectionWebhook",
          inputs: {
            host: host("SubscribeWebhookTrigger"),
            parameters: {
              "subscriptionRequest/message": 1,
              "subscriptionRequest/entityname": "email",
              "subscriptionRequest/scope": 4,
              "subscriptionRequest/filterexpression": "directioncode eq false",
            },
            authentication: "@parameters('$authentication')",
          },
        },
      },
      actions: {
        Process_case_email: {
          type: "OpenApiConnection",
          runAfter: {},
          inputs: {
            host: host("PerformUnboundAction"),
            parameters: { actionName: "ofs_ProcessCaseEmail", "item/EmailId": "@triggerOutputs()?['body/activityid']" },
            authentication: "@parameters('$authentication')",
          },
        },
        Acknowledgement_to_send: {
          type: "If",
          runAfter: { Process_case_email: ["Succeeded"] },
          expression: { and: [{ not: { equals: [`@coalesce(outputs('Process_case_email')?['body/AcknowledgementId'], '${NO_ID}')`, NO_ID] } }] },
          actions: {
            Send_acknowledgement: {
              type: "OpenApiConnection",
              runAfter: {},
              inputs: {
                host: host("PerformBoundAction"),
                parameters: { entityName: "emails", actionName: "Microsoft.Dynamics.CRM.SendEmail", recordId: "@outputs('Process_case_email')?['body/AcknowledgementId']", "item/IssueSend": true },
                authentication: "@parameters('$authentication')",
              },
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
  description: "For each received email, calls Process Case Email (ofs_ProcessCaseEmail), which links it to its case or makes a new case when it was sent to a queue with Create Cases, then sends the acknowledgement it wrote. Holds no logic. Turn it on to use email to cases (D53, BL22.10).",
  clientdata: JSON.stringify(clientdata),
};
const flow = (await get(`workflows?$select=workflowid,statecode&$filter=category eq 5 and name eq ${q(FLOW_NAME)}`)).value[0];
if (flow) {
  if (flow.statecode === 1) log("The flow is on; leaving its definition alone. Turn it off to update it.");
  else { await patch(`workflows(${flow.workflowid})`, body); log("updated flow", FLOW_NAME); }
} else {
  await post("workflows", { ...body, category: 5, type: 1, primaryentity: "none" }, { solution: true });
  log("created flow", FLOW_NAME, "(off: a company turns it on to use email to cases)");
}
