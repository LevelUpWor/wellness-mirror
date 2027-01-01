import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  legacyCallbackPath,
  rewriteLegacyCallbackRequest,
} from "../src/lib/auth/legacy-callback.ts";
import { checkProperty } from "./check-property.mjs";

const providerId = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/);

describe("fuzzgate legacy-callback", () => {
  it("legacy callback rewrite maps onto the core route and is idempotent", async () => {
    await checkProperty(
      "legacyCallback.rewrite-roundtrip-idempotent",
      fc.property(providerId, fc.stringMatching(/^[A-Za-z0-9._~-]{0,24}$/), (id, code) => {
        const search = code ? `?code=${code}` : "";
        const request = new Request(
          `https://app.example/api/auth${legacyCallbackPath(id)}${search}`,
          {
            method: "GET",
            headers: { cookie: "session=1" },
          },
        );
        const rewritten = rewriteLegacyCallbackRequest(request);
        const url = new URL(rewritten.url);
        assert.equal(url.pathname, `/api/auth/callback/${id}`);
        assert.equal(url.search, search);
        assert.equal(rewritten.method, "GET");
        assert.equal(rewritten.headers.get("cookie"), "session=1");
        const again = rewriteLegacyCallbackRequest(rewritten);
        assert.equal(again, rewritten);
      }),
    );
  });
});
