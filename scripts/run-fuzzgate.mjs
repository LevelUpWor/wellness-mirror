#!/usr/bin/env node
/**
 * Run each FuzzGate property-test module with a 60-second budget.
 * Crash artifacts are written by fuzzgate/check-property.mjs on failure.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FUZZ_DIR = join(ROOT, "fuzzgate");
const CRASH_DIR = process.env.FUZZGATE_CRASH_DIR || join(ROOT, "fuzzgate-crashes");
const MODULE_TIMEOUT_MS = 60_000;

mkdirSync(CRASH_DIR, { recursive: true });

const modules = readdirSync(FUZZ_DIR)
  .filter((name) => name.endsWith(".property.test.mjs"))
  .sort();

if (modules.length === 0) {
  console.error("[fuzzgate] no property test modules found");
  process.exit(1);
}

let failed = 0;
for (const name of modules) {
  const file = join(FUZZ_DIR, name);
  console.log(`[fuzzgate] module ${name} (budget ${MODULE_TIMEOUT_MS}ms)`);
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--test", "--test-timeout", String(MODULE_TIMEOUT_MS), file],
    {
      cwd: ROOT,
      env: { ...process.env, FUZZGATE_CRASH_DIR: CRASH_DIR },
      stdio: "inherit",
      timeout: MODULE_TIMEOUT_MS + 5_000,
    },
  );
  if (result.status !== 0) {
    failed += 1;
    console.error(`[fuzzgate] FAIL ${name} (status ${result.status ?? "timeout"})`);
  } else {
    console.log(`[fuzzgate] PASS ${name}`);
  }
}

if (failed > 0) {
  console.error(`[fuzzgate] ${failed}/${modules.length} modules failed`);
  process.exit(1);
}

console.log(`[fuzzgate] ${modules.length} modules passed`);
