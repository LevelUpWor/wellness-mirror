import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  legacyCallbackPath,
  rewriteLegacyCallbackRequest,
} from "../src/lib/auth/legacy-callback.ts";
import { checkProperty } from "./check-property.mjs";

const providerId = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/);
const otherPath = fc.constantFrom(
  "/api/auth/callback/grok-x",
  "/api/auth/sign-in/social",
  "/api/auth/get-session",
  "/login",
  "/api/stripe/webhook",
);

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

  it("legacyCallbackPath prefixes the broker callback segment with the provider id", async () => {
    await checkProperty(
      "legacyCallbackPath.prefix-and-id",
      fc.property(providerId, (id) => {
        const path = legacyCallbackPath(id);
        assert.equal(path, `/oauth2/callback/${id}`);
        assert.equal(path.startsWith("/oauth2/callback/"), true);
        assert.equal(path.endsWith(id), true);
      }),
    );
  });

  it("rewriteLegacyCallbackRequest returns the same Request for non-legacy paths", async () => {
    await checkProperty(
      "legacyCallback.leaves-other-paths-untouched",
      fc.property(otherPath, (pathname) => {
        const request = new Request(`https://app.example${pathname}`);
        assert.equal(rewriteLegacyCallbackRequest(request), request);
      }),
    );
  });

  it("rewriteLegacyCallbackRequest leaves empty or nested callback ids untouched", async () => {
    await checkProperty(
      "legacyCallback.rejects-empty-or-nested-id",
      fc.property(providerId, providerId, (a, b) => {
        const empty = new Request("https://app.example/api/auth/oauth2/callback/");
        const nested = new Request(`https://app.example/api/auth/oauth2/callback/${a}/${b}`);
        assert.equal(rewriteLegacyCallbackRequest(empty), empty);
        assert.equal(rewriteLegacyCallbackRequest(nested), nested);
      }),
    );
  });

  it("rewriteLegacyCallbackRequest preserves method and headers on a successful rewrite", async () => {
    await checkProperty(
      "legacyCallback.preserves-method-and-headers",
      fc.property(providerId, fc.constantFrom("GET", "POST"), (id, method) => {
        const request = new Request(`https://app.example/api/auth${legacyCallbackPath(id)}`, {
          method,
          headers: { cookie: "a=b", "x-request-id": "rid-1" },
        });
        const rewritten = rewriteLegacyCallbackRequest(request);
        assert.notEqual(rewritten, request);
        assert.equal(rewritten.method, method);
        assert.equal(rewritten.headers.get("cookie"), "a=b");
        assert.equal(rewritten.headers.get("x-request-id"), "rid-1");
      }),
    );
  });
});
