// Lets Node run the TypeScript tests: resolves extensionless relative imports to .ts files.
// Run tests with: node --import ./src/controls/shared/test-resolve.mjs --test src/controls/shared/*.test.ts
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
  import { existsSync } from "node:fs";
  import { fileURLToPath } from "node:url";
  export async function resolve(specifier, context, next) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\\.[cm]?[jt]s$/.test(specifier) && context.parentURL) {
      const url = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, context);
    }
    return next(specifier, context);
  }
`));
