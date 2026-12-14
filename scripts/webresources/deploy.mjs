// Uploads the web resources in src/webresources to Dataverse (in the solution) and
// publishes them. The file path under src/webresources is the web resource name,
// for example ofs_/scripts/workorder.js. Safe to run again: unchanged files are skipped.
//
// Run: node webresources/deploy.mjs [--publish]   (--publish also republishes unchanged files)

import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, extname } from "node:path";
import { get, post, patch, q, log } from "../lib/dataverse.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "src", "webresources");
const TYPES = { ".htm": 1, ".html": 1, ".css": 2, ".js": 3, ".xml": 4, ".png": 5, ".jpg": 6, ".gif": 7, ".xsl": 9, ".ico": 10, ".svg": 11, ".resx": 12 };

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const changed = [];
for (const file of walk(root)) {
  const name = relative(root, file).split("\\").join("/");
  const type = TYPES[extname(file).toLowerCase()];
  if (!type) continue;
  const content = readFileSync(file).toString("base64");
  const existing = (await get(`webresourceset?$select=webresourceid,content&$filter=name eq ${q(name)}`)).value[0];
  if (existing) {
    if (existing.content === content && !process.argv.includes("--publish")) { log("unchanged", name); continue; }
    if (existing.content === content) { changed.push(existing.webresourceid); log("publish  ", name); continue; }
    await patch(`webresourceset(${existing.webresourceid})`, { content });
    changed.push(existing.webresourceid);
    log("updated  ", name);
  } else {
    const res = await post("webresourceset", { name, displayname: name, webresourcetype: type, content }, { solution: true });
    changed.push(res.entityId);
    log("created  ", name);
  }
}
if (changed.length) {
  const xml = `<importexportxml><webresources>${changed.map((id) => `<webresource>{${id}}</webresource>`).join("")}</webresources></importexportxml>`;
  await post("PublishXml", { ParameterXml: xml });
  log(`Published ${changed.length} web resource(s).`);
}
