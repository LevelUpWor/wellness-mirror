import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  READINESS_PROBE_DELAYS_MS,
  readinessProbeDelayMs,
} from "../src/lib/app-data/readiness-schedule.ts";
import { checkProperty } from "./check-property.mjs";

const delaySet = new Set(READINESS_PROBE_DELAYS_MS);

describe("fuzzgate readiness-schedule", () => {
  it("readinessProbeDelayMs is monotone and clamped to the schedule", async () => {
    await checkProperty(
      "readinessProbeDelayMs.monotone-clamped",
      fc.property(fc.integer(), fc.integer(), (a, b) => {
        const delayA = readinessProbeDelayMs(a);
        const delayB = readinessProbeDelayMs(b);
        assert.equal(delaySet.has(delayA), true);
        assert.equal(delaySet.has(delayB), true);
        if (a < 0) {
          assert.equal(delayA, READINESS_PROBE_DELAYS_MS[0]);
        }
        if (a <= b) {
          assert.ok(delayA <= delayB);
        }
      }),
    );
  });
});
