import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { escapeHtml } from "../scripts/grok-pwa-shared.mjs";
import { checkProperty } from "./check-property.mjs";

const ENTITY = /&(?:amp|lt|gt|quot|#39);/g;
const SPECIAL = /[<>"'&]/;
const safeString = fc.stringMatching(/^[A-Za-z0-9 _.,:;!?+-]{0,40}$/);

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

  it("escapeHtml is the identity on strings with no HTML specials", async () => {
    await checkProperty(
      "escapeHtml.identity-on-safe-strings",
      fc.property(safeString, (value) => {
        assert.equal(escapeHtml(value), value);
      }),
    );
  });

  it("escapeHtml never shortens its input", async () => {
    await checkProperty(
      "escapeHtml.length-nondecreasing",
      fc.property(fc.string(), (value) => {
        assert.ok(escapeHtml(value).length >= value.length);
      }),
    );
  });

  it("escapeHtml emits one entity per original special character", async () => {
    await checkProperty(
      "escapeHtml.one-entity-per-special",
      fc.property(fc.string(), (value) => {
        const escaped = escapeHtml(value);
        const specials = [...value].filter((ch) => SPECIAL.test(ch)).length;
        const entities = escaped.match(ENTITY) ?? [];
        assert.equal(entities.length, specials);
      }),
    );
  });

  it("escapeHtml encodes a raw string the same way as String(value)", async () => {
    await checkProperty(
      "escapeHtml.string-coercion",
      fc.property(fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null)), (value) => {
        assert.equal(escapeHtml(value), escapeHtml(String(value)));
      }),
    );
  });
});
