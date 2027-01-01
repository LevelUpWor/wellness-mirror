import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { prefixRewrite, previewPathPrefix } from "../src/lib/preview-path-prefix.ts";
import { checkProperty } from "./check-property.mjs";

const PORT = "/hds-up68yqz8egcm-6014-7b575";
const ORIGIN = "https://preview.grokgsac.com";
const PREVIEW_HOSTS = ["preview.grok.genai.mil", "preview.grok.mil", "preview.grokgsac.com"];

const segment = fc.stringMatching(/^[A-Za-z0-9_-]{1,16}$/);
const appPath = fc.oneof(
  fc.constant("/"),
  fc.array(segment, { minLength: 1, maxLength: 6 }).map((parts) => `/${parts.join("/")}`),
);
const portId = fc
  .tuple(
    fc.stringMatching(/^[a-z0-9]{1,12}$/),
    fc.integer({ min: 1, max: 99999 }),
    fc.stringMatching(/^[a-z0-9]{1,12}$/),
  )
  .map(([a, n, b]) => `/hds-${a}-${n}-${b}`);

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

  it("prefixRewrite input then output restores a prefixed browser path", async () => {
    const rewrite = prefixRewrite(PORT);
    await checkProperty(
      "prefixRewrite.input-output-roundtrip",
      fc.property(appPath, (pathname) => {
        const browserPath = pathname === "/" ? `${PORT}/` : `${PORT}${pathname}`;
        const stripped = rewritePath(rewrite.input, browserPath);
        assert.equal(stripped, pathname);
        const restored = rewritePath(rewrite.output, stripped);
        assert.equal(restored, browserPath);
      }),
    );
  });

  it("prefixRewrite input leaves paths that do not carry the prefix unchanged", async () => {
    const rewrite = prefixRewrite(PORT);
    await checkProperty(
      "prefixRewrite.input-noop-without-prefix",
      fc.property(appPath, (pathname) => {
        fc.pre(pathname !== PORT && !pathname.startsWith(`${PORT}/`));
        assert.equal(rewritePath(rewrite.input, pathname), pathname);
      }),
    );
  });

  it("previewPathPrefix reads a port-id segment only on path-based preview hosts", async () => {
    await checkProperty(
      "previewPathPrefix.host-and-port-contract",
      fc.property(
        fc.constantFrom(...PREVIEW_HOSTS),
        fc.constantFrom("localhost", "example.com", "abc.grok-sandbox.com"),
        portId,
        appPath,
        (previewHost, otherHost, prefix, rest) => {
          const browserPath = rest === "/" ? `${prefix}/` : `${prefix}${rest}`;
          assert.equal(previewPathPrefix(previewHost, browserPath), prefix);
          assert.equal(previewPathPrefix(otherHost, browserPath), undefined);
          assert.equal(previewPathPrefix(previewHost, rest === "/" ? "/about" : rest), undefined);
        },
      ),
    );
  });

  it("previewPathPrefix treats the hostname as case-insensitive", async () => {
    await checkProperty(
      "previewPathPrefix.hostname-case-insensitive",
      fc.property(fc.constantFrom(...PREVIEW_HOSTS), portId, (host, prefix) => {
        assert.equal(previewPathPrefix(host.toUpperCase(), `${prefix}/about`), prefix);
        assert.equal(previewPathPrefix(host, `${prefix}/about`), prefix);
      }),
    );
  });
});
