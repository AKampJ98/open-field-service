// Before a release: checks that no element of our forms changed its id since the last release.
// A company's own changes to a managed form are stored against these ids, so an upgrade that
// brings an element back under another id drops them (lib/form-ids.mjs). Run it after
// `pac solution sync`, before the release commit:
//
//   node tests/form-ids.mjs [git ref of the last release, default HEAD]
//
// It compares every form in src/solution/src/Entities/*/FormXml with the same file at that ref.
// Elements added or removed are fine; an element in both with another id fails the check.

import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { changedIds, formIds } from "../lib/form-ids.mjs";

const ref = process.argv[2] ?? "HEAD";
const root = fileURLToPath(new URL("../..", import.meta.url));
const entities = join(root, "src/solution/src/Entities");

const forms = [];
for (const table of readdirSync(entities)) {
  const dir = join(entities, table, "FormXml");
  if (!existsSync(dir)) continue;
  for (const type of readdirSync(dir)) for (const file of readdirSync(join(dir, type))) {
    // The _managed copy is the same form; checking one is enough.
    if (file.endsWith(".xml") && !file.endsWith("_managed.xml")) forms.push(join(dir, type, file));
  }
}

let failed = 0;
let compared = 0;
for (const path of forms) {
  const rel = relative(root, path);
  let before;
  try {
    before = execFileSync("git", ["show", `${ref}:${rel}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    continue; // A form that is new since then.
  }
  const after = readFileSync(path, "utf8");
  const name = /<LocalizedName description="([^"]*)"/.exec(after)?.[1] ?? rel;
  const changed = changedIds(before, after);
  compared++;
  if (!changed.length) continue;
  failed++;
  console.log(`✗ ${table(rel)} "${name}": ${changed.length} of ${formIds(before).size} element ids changed, such as ${changed.slice(0, 3).map((c) => c.key).join(", ")}`);
}

function table(rel) { return rel.split("/")[4]; }

if (failed) {
  console.log(`\n${failed} of ${compared} forms changed element ids since ${ref}. A company's changes to them would be lost in the upgrade: build the forms with ui/deploy-forms.mjs, which keeps the ids, and don't edit ids by hand.`);
  process.exit(1);
}
console.log(`✓ ${compared} forms keep their element ids since ${ref}.`);
