import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { prefixRewrite } from "../src/lib/preview-path-prefix.ts";
import { checkProperty } from "./check-property.mjs";

const PORT = "/hds-up68yqz8egcm-6014-7b575";
const ORIGIN = "https://preview.grokgsac.com";

const segment = fc.stringMatching(/^[A-Za-z0-9_-]{1,16}$/);
const appPath = fc.oneof(
  fc.constant("/"),
  fc.array(segment, { minLength: 1, maxLength: 6 }).map((parts) => `/${parts.join("/")}`),
);

function rewritePath(fn, pathname) {
  const url = new URL(pathname, ORIGIN);
  const next = fn?.({ url });
  return new URL(String(next ?? url), ORIGIN).pathname;
}

describe("fuzzgate preview-path-prefix", () => {
  it("prefixRewrite output then input restores an unprefixed app path", async () => {
    const rewrite = prefixRewrite(PORT);
    await checkProperty(
      "prefixRewrite.output-input-roundtrip",
      fc.property(appPath, (pathname) => {
        fc.pre(!pathname.startsWith(`${PORT}/`) && pathname !== PORT);
        const prefixed = rewritePath(rewrite.output, pathname);
        assert.equal(prefixed, pathname === "/" ? `${PORT}/` : `${PORT}${pathname}`);
        const restored = rewritePath(rewrite.input, prefixed);
        assert.equal(restored, pathname);
      }),
    );
  });
});
