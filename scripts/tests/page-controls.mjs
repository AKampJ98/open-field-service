// Before a release: checks that each custom page carries the version of our code components
// that src/controls builds. A custom page keeps its own copy of a code component, taken when the
// page was last saved in Power Apps Studio, and runs that copy: pushing a new control version
// changes nothing on the page until it is opened in Studio, the component update accepted, and
// the page saved and published (scripts README). Found 12 December 2026, when the Book dialog fix
// in Schedule Board 1.0.27 shipped in 1.0.7.0 while both board pages still ran 1.0.26. Run it
// after `pac solution sync`, before the release commit:
//
//   node tests/page-controls.mjs

import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const pages = join(root, "src/solution/src/CanvasApps");
const controls = join(root, "src/controls");

// The version each control builds, by its full name, for example OpenFieldService.ScheduleBoard.
const built = new Map();
for (const project of readdirSync(controls)) {
  const dir = join(controls, project);
  for (const sub of existsSync(dir) ? readdirSync(dir) : []) {
    const manifest = join(dir, sub, "ControlManifest.Input.xml");
    if (!existsSync(manifest)) continue;
    const xml = readFileSync(manifest, "utf8");
    const m = xml.match(/<control\b[^>]*\bnamespace="([^"]+)"[^>]*\bconstructor="([^"]+)"[^>]*\bversion="([^"]+)"/);
    if (m) built.set(`${m[1]}.${m[2]}`, m[3]);
  }
}

const unzip = (file, ...args) => execFileSync("unzip", [...args, file], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });

let failed = 0;
let checked = 0;
for (const file of readdirSync(pages).filter((f) => f.endsWith(".msapp"))) {
  const msapp = join(pages, file);
  const page = file.replace(/_DocumentUri\.msapp$/, "");
  // A page's controls are in Controls/<n>.json. The package uses backslashes in its paths, which
  // unzip reads as escapes in a name, so they are doubled.
  const entries = unzip(msapp, "-Z1").split("\n").filter((e) => /^Controls[\\/]\d+\.json$/.test(e));
  for (const entry of entries) {
    const text = execFileSync("unzip", ["-p", msapp, entry.replace(/\\/g, "\\\\")], { encoding: "utf8", maxBuffer: 64 << 20 });
    for (const m of text.matchAll(/"Id":\s*"http:\/\/microsoft\.com\/appmagic\/powercontrol\/[a-z]+_([^"]+)",\s*"Version":\s*"([^"]+)"/g)) {
      const [, name, version] = m;
      const want = built.get(name);
      if (!want) continue; // Not one of ours.
      checked++;
      if (version === want) console.log(`✓ ${page}: ${name} ${version}`);
      else {
        failed++;
        console.log(`✗ ${page}: ${name} ${version} on the page, ${want} built. Open the page in Power Apps Studio, accept the code component update, save and publish it, then sync the solution again.`);
      }
    }
  }
}

if (!checked) {
  console.log("✗ No code component of ours found on any custom page: the check is out of date.");
  process.exit(1);
}
console.log(failed ? `\n${failed} of ${checked} page controls are out of date.` : `\n✓ ${checked} page controls match the controls we build.`);
process.exit(failed ? 1 : 0);
