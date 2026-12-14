// Uploads the plugin package (NuGet) to Dataverse, creating it in the solution
// the first time and updating its content afterwards. Then lists its plugin types.
//
// Build first:  dotnet build -c Release  (in src/plugins/OpenFieldService.Plugins)
// Run:          node plugins/deploy-package.mjs

import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { get, post, patch, q, log } from "../lib/dataverse.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const binDir = join(here, "..", "..", "src", "plugins", "OpenFieldService.Plugins", "bin", "Release");

const nupkgs = readdirSync(binDir).filter((f) => f.endsWith(".nupkg"));
if (nupkgs.length !== 1) throw new Error(`Expected one .nupkg in ${binDir}, found: ${nupkgs.join(", ") || "none"}`);
const nupkgPath = join(binDir, nupkgs[0]);

const nuspec = execFileSync("unzip", ["-p", nupkgPath, "*.nuspec"], { encoding: "utf8" });
const packageId = nuspec.match(/<id>([^<]+)<\/id>/)[1];
const version = nuspec.match(/<version>([^<]+)<\/version>/)[1];
const content = readFileSync(nupkgPath).toString("base64");

const existing = (await get(`pluginpackages?$select=pluginpackageid,uniquename,version&$filter=uniquename eq ${q(packageId)}`)).value;
let packageIdGuid;
if (existing.length) {
  packageIdGuid = existing[0].pluginpackageid;
  // Dataverse keeps the version the package was first created with; only the content is replaced.
  await patch(`pluginpackages(${packageIdGuid})`, { content });
  log(`Updated plugin package ${packageId} with build ${version} (record version ${existing[0].version})`);
} else {
  const res = await post("pluginpackages", { name: packageId, uniquename: packageId, version, content }, { solution: true });
  packageIdGuid = res.entityId;
  log(`Created plugin package ${packageId} ${version} (${packageIdGuid})`);
}

const assemblies = (await get(`pluginassemblies?$select=pluginassemblyid,name,version&$filter=_packageid_value eq ${packageIdGuid}`)).value;
for (const a of assemblies) {
  const types = (await get(`plugintypes?$select=typename&$filter=_pluginassemblyid_value eq ${a.pluginassemblyid}&$orderby=typename`)).value;
  log(`Assembly ${a.name} ${a.version}: ${types.map((t) => t.typename).join(", ") || "(no types)"}`);
}
