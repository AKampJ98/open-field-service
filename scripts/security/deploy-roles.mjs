// Creates or updates the Open Field Service security roles in the root business
// unit and the solution, replacing each role's privileges with exactly those in roles.mjs.
//
// Run: node security/deploy-roles.mjs

import { get, post, patch, getAll, q, log } from "../lib/dataverse.mjs";
import { ROLES, FIELD_SECURITY_PROFILES, accessFor } from "./roles.mjs";

const DEPTH = { user: "Basic", org: "Global" };
const RANK = { Basic: 0, Local: 1, Deep: 2, Global: 3 };

const rootBu = (await get("businessunits?$select=businessunitid&$filter=_parentbusinessunitid_value eq null")).value[0].businessunitid;
const privs = new Map((await getAll("privileges?$select=privilegeid,name")).map((p) => [p.name.toLowerCase(), p.privilegeid]));
const schemaNames = new Map();
async function schema(table) {
  if (!schemaNames.has(table)) schemaNames.set(table, (await get(`EntityDefinitions(LogicalName=${q(table)})?$select=SchemaName,OwnershipType`)));
  return schemaNames.get(table);
}

function add(list, name, depth) {
  const id = privs.get(name.toLowerCase());
  if (!id) return false;
  const existing = list.find((p) => p.PrivilegeId === id);
  if (existing) { if (RANK[depth] > RANK[existing.Depth]) existing.Depth = depth; }
  else list.push({ PrivilegeId: id, Depth: depth, BusinessUnitId: rootBu });
  return true;
}

for (const role of ROLES) {
  const list = [];
  const access = accessFor(role.column);
  for (const [table, a] of Object.entries(access)) {
    const { SchemaName, OwnershipType } = await schema(table);
    // Notes, activities and email templates have privileges named differently from their tables.
    const privName = { annotation: "Note", activitypointer: "Activity", template: "EmailTemplate" }[table] ?? SchemaName;
    const orgOwned = OwnershipType === "OrganizationOwned";
    const depth = (d) => (orgOwned ? "Global" : DEPTH[d]);
    const maxDepth = ["org", "user"].find((d) => Object.values(a).includes(d));
    for (const [right, prefix] of [["create", "prvCreate"], ["read", "prvRead"], ["write", "prvWrite"], ["delete", "prvDelete"]]) {
      if (a[right] && !add(list, prefix + privName, depth(a[right]))) throw new Error(`No privilege ${prefix + privName}`);
    }
    if (a.read) add(list, "prvAppendTo" + privName, depth(a.read)); // others may link to rows the role can read
    if (a.create || a.write) add(list, "prvAppend" + privName, depth(a.write ?? a.create));
    if (role.assignShare && a.write && !orgOwned) { add(list, "prvAssign" + privName, depth(a.write)); add(list, "prvShare" + privName, depth(a.write)); }
    void maxDepth;
  }
  if (role.savedViews) for (const p of ["prvCreateUserQuery", "prvReadUserQuery", "prvWriteUserQuery", "prvDeleteUserQuery", "prvShareUserQuery", "prvAssignUserQuery"]) add(list, p, "Basic");

  let existing = (await get(`roles?$select=roleid&$filter=name eq ${q(role.name)} and _businessunitid_value eq ${rootBu}`)).value[0];
  let roleId = existing?.roleid;
  if (!roleId) {
    roleId = (await post("roles", { name: role.name, description: role.description, "businessunitid@odata.bind": `/businessunits(${rootBu})` }, { solution: true })).entityId;
    log("Created role", role.name);
  }
  await post(`roles(${roleId})/Microsoft.Dynamics.CRM.ReplacePrivilegesRole`, { Privileges: list });
  log(`Set ${list.length} privileges on`, role.name);
}

// Column security profiles (D52): created in the solution with exactly the permissions in roles.mjs.
// Users or teams are added to a profile by an administrator, in Settings › Security › Column security profiles.
const ALLOWED = 4, NOT_ALLOWED = 0;
for (const fp of FIELD_SECURITY_PROFILES) {
  let profile = (await get(`fieldsecurityprofiles?$select=fieldsecurityprofileid&$filter=name eq ${q(fp.name)}`)).value[0];
  let profileId = profile?.fieldsecurityprofileid;
  if (!profileId) {
    profileId = (await post("fieldsecurityprofiles", { name: fp.name, description: fp.description }, { solution: true })).entityId;
    log("Created column security profile", fp.name);
  }
  for (const c of fp.columns) {
    const body = { entityname: c.table, attributelogicalname: c.column, canread: c.read ? ALLOWED : NOT_ALLOWED, canupdate: c.update ? ALLOWED : NOT_ALLOWED, cancreate: c.create ? ALLOWED : NOT_ALLOWED };
    const have = (await get(`fieldpermissions?$select=fieldpermissionid&$filter=_fieldsecurityprofileid_value eq ${profileId} and entityname eq ${q(c.table)} and attributelogicalname eq ${q(c.column)}`)).value[0];
    if (have) await patch(`fieldpermissions(${have.fieldpermissionid})`, body);
    else await post("fieldpermissions", { ...body, "fieldsecurityprofileid@odata.bind": `/fieldsecurityprofiles(${profileId})` }, { solution: true });
  }
  log(`Set ${fp.columns.length} column permission(s) on`, fp.name);
}
