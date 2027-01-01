import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { escapeHtml } from "../scripts/grok-pwa-shared.mjs";
import { checkProperty } from "./check-property.mjs";

const ENTITY = /&(?:amp|lt|gt|quot|#39);/g;

describe("fuzzgate html-escape", () => {
  it("escapeHtml leaves no raw HTML special characters", async () => {
    await checkProperty(
      "escapeHtml.no-raw-specials",
      fc.property(fc.string(), (value) => {
        const escaped = escapeHtml(value);
        const withoutEntities = escaped.replace(ENTITY, "");
        assert.equal(/[<>"'&]/.test(withoutEntities), false);
        assert.equal(escapeHtml(escaped).includes("<"), false);
        assert.equal(escapeHtml(escaped).includes(">"), false);
      }),
    );
  });
});
