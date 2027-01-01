import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  READINESS_PROBE_DELAYS_MS,
  READINESS_PROBE_MAX_TOTAL_MS,
  readinessProbeDelayMs,
  readinessProbeExhausted,
} from "../src/lib/app-data/readiness-schedule.ts";
import { checkProperty } from "./check-property.mjs";

const delaySet = new Set(READINESS_PROBE_DELAYS_MS);
const lastDelay = READINESS_PROBE_DELAYS_MS[READINESS_PROBE_DELAYS_MS.length - 1];
const lastIndex = READINESS_PROBE_DELAYS_MS.length - 1;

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

  it("readinessProbeDelayMs returns the schedule entry for in-range attempts", async () => {
    await checkProperty(
      "readinessProbeDelayMs.in-range-index",
      fc.property(fc.integer({ min: 0, max: lastIndex }), (attempt) => {
        assert.equal(readinessProbeDelayMs(attempt), READINESS_PROBE_DELAYS_MS[attempt]);
      }),
    );
  });

  it("readinessProbeDelayMs holds the last delay after the schedule ends", async () => {
    await checkProperty(
      "readinessProbeDelayMs.holds-last-delay",
      fc.property(fc.integer({ min: lastIndex, max: lastIndex + 10_000 }), (attempt) => {
        assert.equal(readinessProbeDelayMs(attempt), lastDelay);
      }),
    );
  });

  it("readinessProbeExhausted is true iff the total wait budget has elapsed", async () => {
    await checkProperty(
      "readinessProbeExhausted.iff-budget-elapsed",
      fc.property(fc.integer(), fc.integer(), (startedAtMs, nowMs) => {
        assert.equal(
          readinessProbeExhausted(startedAtMs, nowMs),
          nowMs - startedAtMs >= READINESS_PROBE_MAX_TOTAL_MS,
        );
      }),
    );
  });

  it("readinessProbeExhausted stays exhausted as nowMs advances", async () => {
    await checkProperty(
      "readinessProbeExhausted.monotone-in-now",
      fc.property(fc.integer(), fc.integer(), fc.nat(), (startedAtMs, nowMs, extraMs) => {
        if (readinessProbeExhausted(startedAtMs, nowMs)) {
          assert.equal(readinessProbeExhausted(startedAtMs, nowMs + extraMs), true);
        }
      }),
    );
  });
});
