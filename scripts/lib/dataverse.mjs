// Shared Dataverse Web API helper for the Open Field Service build scripts.
//
// Environment URL: the OFS_ENV_URL environment variable, or "url" in
// scripts/env.local.json (ignored by Git). Sign-in: the Azure CLI (`az login`),
// so no secrets are stored in the repository.

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

export const SOLUTION = "OpenFieldService";
export const PREFIX = "ofs";

function readEnvUrl() {
  if (process.env.OFS_ENV_URL) return process.env.OFS_ENV_URL;
  const local = join(here, "..", "env.local.json");
  if (existsSync(local)) return JSON.parse(readFileSync(local, "utf8")).url;
  throw new Error("Set OFS_ENV_URL or create scripts/env.local.json with {\"url\": \"https://<org>.crm4.dynamics.com\"}.");
}

export const ENV_URL = readEnvUrl().replace(/\/+$/, "");
export const API = `${ENV_URL}/api/data/v9.2`;

let token = null;
let tokenExpires = 0;

function getToken() {
  const now = Date.now();
  if (token && now < tokenExpires - 5 * 60 * 1000) return token;
  const out = execFileSync("az", [
    "account", "get-access-token", "--resource", ENV_URL,
    "--query", "{t:accessToken,e:expires_on}", "-o", "json",
  ], { encoding: "utf8" });
  const parsed = JSON.parse(out);
  token = parsed.t;
  tokenExpires = Number(parsed.e) * 1000;
  return token;
}

export class DataverseError extends Error {
  constructor(status, body, method, path) {
    const msg = body?.error?.message ?? JSON.stringify(body);
    super(`${method} ${path} → ${status}: ${msg}`);
    this.status = status;
    this.body = body;
    this.code = body?.error?.code;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// request("GET", "accounts?$top=1") or request("POST", "EntityDefinitions", body, { solution: true })
export async function request(method, path, body, opts = {}) {
  const url = path.startsWith("http") ? path : `${API}/${path}`;
  const headers = {
    Authorization: `Bearer ${getToken()}`,
    Accept: "application/json",
    "OData-MaxVersion": "4.0",
    "OData-Version": "4.0",
    "Content-Type": "application/json; charset=utf-8",
    ...(opts.solution ? { "MSCRM.SolutionUniqueName": SOLUTION } : {}),
    ...(opts.returnRepresentation ? { Prefer: "return=representation" } : {}),
    ...(opts.headers ?? {}),
  };
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.status === 429 || res.status === 503 || res.status === 502) {
      if (attempt >= 8) throw new DataverseError(res.status, await safeJson(res), method, path);
      const retryAfter = Number(res.headers.get("Retry-After")) || 2 ** attempt;
      await sleep(Math.min(retryAfter, 60) * 1000);
      continue;
    }
    const data = await safeJson(res);
    if (!res.ok) throw new DataverseError(res.status, data, method, path);
    if (data === null) {
      const id = res.headers.get("OData-EntityId");
      return id ? { entityId: id.match(/\(([^)]+)\)$/)?.[1] } : {};
    }
    return data;
  }
}

async function safeJson(res) {
  const text = await res.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

export const get = (path, opts) => request("GET", path, undefined, opts);
export const post = (path, body, opts) => request("POST", path, body, opts);
export const patch = (path, body, opts) => request("PATCH", path, body, opts);
export const del = (path, opts) => request("DELETE", path, undefined, opts);

// All pages of a collection query.
export async function getAll(path) {
  let out = [];
  let next = path;
  while (next) {
    const page = await get(next, { headers: { Prefer: "odata.maxpagesize=5000" } });
    out = out.concat(page.value ?? []);
    next = page["@odata.nextLink"] ?? null;
  }
  return out;
}

export const label = (text) => ({
  "@odata.type": "Microsoft.Dynamics.CRM.Label",
  LocalizedLabels: [{ "@odata.type": "Microsoft.Dynamics.CRM.LocalizedLabel", Label: text, LanguageCode: 1033 }],
});

export const q = (value) => `'${String(value).replace(/'/g, "''")}'`;

export async function publishAll() {
  await post("PublishAllXml", {});
}

export function log(...args) {
  console.log(new Date().toISOString().slice(11, 19), ...args);
}

// Metadata lookups for writing records: entity set names and lookup navigation names.
const setNames = new Map();
export async function entitySet(logical) {
  if (!setNames.has(logical)) setNames.set(logical, (await get(`EntityDefinitions(LogicalName=${q(logical)})?$select=EntitySetName`)).EntitySetName);
  return setNames.get(logical);
}
const navNames = new Map();
export async function navName(table, lookup, target) {
  const key = `${table}.${lookup}.${target ?? ""}`;
  if (!navNames.has(key)) {
    const rels = (await get(`EntityDefinitions(LogicalName=${q(table)})/ManyToOneRelationships?$select=ReferencingAttribute,ReferencedEntity,ReferencingEntityNavigationPropertyName`)).value;
    const r = rels.find((x) => x.ReferencingAttribute === lookup && (!target || x.ReferencedEntity === target));
    if (!r) throw new Error(`No lookup ${table}.${lookup}${target ? " → " + target : ""}`);
    navNames.set(key, { nav: r.ReferencingEntityNavigationPropertyName, target: r.ReferencedEntity });
  }
  return navNames.get(key);
}
// { "Nav@odata.bind": "/sets(id)" } for a lookup value.
export async function bind(table, lookup, id, target) {
  const { nav, target: t } = await navName(table, lookup, target);
  return { [`${nav}@odata.bind`]: `/${await entitySet(t)}(${id})` };
}

// ---------- Organization service (SOAP) ----------
// A few messages can't be sent correctly through the Web API. AddAppComponents with tables is one:
// the Web API stores the "entity" table itself for every table component. The SOAP endpoint takes
// proper table references and accepts the same Azure CLI token.

const xmlEscape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Sends an OrganizationRequest whose parameters are given as raw XML <a:KeyValuePairOfstringanyType> items. */
export async function soapExecute(requestName, requestType, parametersXml) {
  const envelope = `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>
<Execute xmlns="http://schemas.microsoft.com/xrm/2011/Contracts/Services" xmlns:i="http://www.w3.org/2001/XMLSchema-instance">
<request i:type="b:${requestType}" xmlns:a="http://schemas.microsoft.com/xrm/2011/Contracts" xmlns:b="http://schemas.microsoft.com/crm/2011/Contracts">
<a:Parameters xmlns:c="http://schemas.datacontract.org/2004/07/System.Collections.Generic">${parametersXml}</a:Parameters>
<a:RequestId i:nil="true" /><a:RequestName>${requestName}</a:RequestName>
</request></Execute></s:Body></s:Envelope>`;
  const res = await fetch(`${ENV_URL}/XRMServices/2011/Organization.svc/web`, {
    method: "POST",
    headers: { Authorization: `Bearer ${getToken()}`, "Content-Type": "text/xml; charset=utf-8", SOAPAction: "http://schemas.microsoft.com/xrm/2011/Contracts/Services/IOrganizationService/Execute" },
    body: envelope,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`SOAP ${requestName} → ${res.status}: ${(/<faultstring[^>]*>([\s\S]*?)<\/faultstring>/.exec(text)?.[1] ?? text).slice(0, 400)}`);
  return text;
}

/** AddAppComponents with table, form, view or site map references: [{ logicalName: "entity", id: metadataId }, …]. */
export async function addAppComponents(appId, refs) {
  const items = refs.map((r) => `<a:EntityReference><a:Id>${xmlEscape(r.id)}</a:Id><a:KeyAttributes xmlns:d="http://schemas.microsoft.com/xrm/7.1/Contracts" /><a:LogicalName>${xmlEscape(r.logicalName)}</a:LogicalName><a:Name i:nil="true" /><a:RowVersion i:nil="true" /></a:EntityReference>`).join("");
  const params = `<a:KeyValuePairOfstringanyType><c:key>AppId</c:key><c:value i:type="d:guid" xmlns:d="http://schemas.microsoft.com/2003/10/Serialization/">${xmlEscape(appId)}</c:value></a:KeyValuePairOfstringanyType>`
    + `<a:KeyValuePairOfstringanyType><c:key>Components</c:key><c:value i:type="a:EntityReferenceCollection">${items}</c:value></a:KeyValuePairOfstringanyType>`;
  return soapExecute("AddAppComponents", "AddAppComponentsRequest", params);
}

/** RemoveAppComponents with the same kind of references. */
export async function removeAppComponents(appId, refs) {
  const items = refs.map((r) => `<a:EntityReference><a:Id>${xmlEscape(r.id)}</a:Id><a:KeyAttributes xmlns:d="http://schemas.microsoft.com/xrm/7.1/Contracts" /><a:LogicalName>${xmlEscape(r.logicalName)}</a:LogicalName><a:Name i:nil="true" /><a:RowVersion i:nil="true" /></a:EntityReference>`).join("");
  const params = `<a:KeyValuePairOfstringanyType><c:key>AppId</c:key><c:value i:type="d:guid" xmlns:d="http://schemas.microsoft.com/2003/10/Serialization/">${xmlEscape(appId)}</c:value></a:KeyValuePairOfstringanyType>`
    + `<a:KeyValuePairOfstringanyType><c:key>Components</c:key><c:value i:type="a:EntityReferenceCollection">${items}</c:value></a:KeyValuePairOfstringanyType>`;
  return soapExecute("RemoveAppComponents", "RemoveAppComponentsRequest", params);
}
