/**
 * Shared FuzzGate property runner. Each seed property gets a 60-second budget
 * (`interruptAfterTimeLimit`). Failures write a crash artifact with the shrunk
 * counterexample, property name, and stack trace.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as fc from "fast-check";

export const FUZZGATE_MODULE_BUDGET_MS = 60_000;

const crashDir = process.env.FUZZGATE_CRASH_DIR || "fuzzgate-crashes";

function serialize(value) {
  try {
    return JSON.parse(
      JSON.stringify(value, (_key, inner) => {
        if (typeof inner === "bigint") return inner.toString();
        if (typeof inner === "undefined") return null;
        return inner;
      }),
    );
  } catch {
    return String(value);
  }
}

function writeCrashArtifact(name, result, fallbackError) {
  mkdirSync(crashDir, { recursive: true });
  const safe = name.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const errorInstance = result?.errorInstance ?? fallbackError;
  const artifact = {
    property: name,
    minimalReproducingInput: serialize(result?.counterexample ?? null),
    counterexamplePath: result?.counterexamplePath ?? null,
    stackTrace:
      errorInstance instanceof Error
        ? errorInstance.stack
        : String(errorInstance ?? fallbackError ?? "unknown error"),
    numRuns: result?.numRuns ?? null,
    numShrinks: result?.numShrinks ?? null,
    seed: result?.seed ?? null,
  };
  writeFileSync(join(crashDir, `${safe}.json`), `${JSON.stringify(artifact, null, 2)}\n`);
}

/**
 * @param {string} name
 * @param {import("fast-check").IRawProperty<unknown>} property
 * @param {import("fast-check").Parameters<unknown>} [params]
 */
export async function checkProperty(name, property, params = {}) {
  /** @type {import("fast-check").RunDetails<unknown> | undefined} */
  let details;
  try {
    await fc.assert(property, {
      numRuns: 500,
      ...params,
      plugins: [
        fc.interruptAfterTimeLimit(FUZZGATE_MODULE_BUDGET_MS),
        () => ({
          onAllRunsComplete: (runDetails) => {
            details = runDetails;
          },
        }),
        ...(params.plugins ?? []),
      ],
    });
  } catch (error) {
    writeCrashArtifact(name, details, error);
    if (error instanceof Error) {
      error.message = `${name}: ${error.message}`;
    }
    throw error;
  }
}
