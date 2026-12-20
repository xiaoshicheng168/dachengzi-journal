import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const target = process.env.PAGES_TARGET ?? "legacy";
if (target !== "legacy" && target !== "root") {
  console.error("Invalid PAGES_TARGET. Expected legacy or root.");
  process.exit(1);
}

const basePath = target === "legacy" ? "/dachengzi-journal" : "";
const require = createRequire(import.meta.url);
const next = require.resolve("next/dist/bin/next");
console.log(`Building GitHub Pages target: ${target}`);
const result = spawnSync(process.execPath, [next, "build", "--webpack"], {
  env: { ...process.env, PAGES_TARGET: target, NEXT_PUBLIC_BASE_PATH: basePath },
  stdio: "inherit",
});

if (result.error) {
  console.error(result.error.message);
}
process.exitCode = result.status ?? 1;
