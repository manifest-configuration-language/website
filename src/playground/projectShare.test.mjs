import assert from "node:assert/strict";
import { it } from "node:test";
import {
  createProjectFragmentURL,
  createSharedProjectPayload,
  parseProjectFragment,
} from "./projectShare.ts";
import { createShortShare, ShareSizeError } from "./projectShareApi.ts";

if (!Uint8Array.prototype.toBase64) {
  Object.defineProperty(Uint8Array.prototype, "toBase64", {
    value({ alphabet = "base64", omitPadding = false } = {}) {
      const encoded = Buffer.from(this).toString(alphabet);
      return omitPadding ? encoded.replace(/=+$/, "") : encoded;
    },
  });
}

if (!Uint8Array.fromBase64) {
  Object.defineProperty(Uint8Array, "fromBase64", {
    value(value, { alphabet = "base64" } = {}) {
      return new Uint8Array(Buffer.from(value, alphabet));
    },
  });
}

it("round-trips UTF-8 and binary project files through a bounded fragment URL", async () => {
  const project = {
    source: 'import "modules/app.mcl"\nemit app',
    files: {
      "modules/app.mcl": { encoding: "utf8", content: "let app = 1" },
      "charts/chart.tgz": { encoding: "binary", bytes: new Uint8Array([0, 1, 127, 255]) },
    },
    activePath: "modules/app.mcl",
  };
  const baseURL = new URL("https://mcl.walnuts.dev/playground/?example=ignored#old");
  const url = await createProjectFragmentURL(createSharedProjectPayload(project), baseURL);

  assert.equal(url.pathname, "/playground/");
  assert.equal(url.search, "");
  assert.ok(url.href.length <= 4_096);
  const restored = await parseProjectFragment(url.hash);
  assert.deepEqual(
    { ...restored, files: Object.fromEntries(Object.entries(restored.files)) },
    project,
  );
});

it("rejects fragment projects above the expanded payload limit", async () => {
  const payload = {
    version: 1,
    source: "x".repeat(256 * 1024),
    files: {},
  };

  await assert.rejects(
    createProjectFragmentURL(payload, new URL("https://mcl.walnuts.dev/playground/")),
    /too large for a URL link/,
  );
});

it("rejects fragments that do not use the project payload format", async () => {
  await assert.rejects(
    parseProjectFragment("#project=not-base64!"),
    /Invalid shared project encoding/,
  );
});

it("rejects an oversized encoded request before calling fetch", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("fetch should not run");
  };
  try {
    await assert.rejects(
      createShortShare(
        {
          source: "",
          files: {
            "assets/data.txt": {
              encoding: "utf8",
              content: "\0".repeat(8 * 1024 * 1024),
            },
          },
        },
        (key) => key,
      ),
      ShareSizeError,
    );
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

it("excludes explicit text and binary paths from both share transports", async () => {
  const project = {
    source: "emit 1",
    activePath: "credentials.txt",
    files: {
      "credentials.txt": { encoding: "utf8", content: "not part of this share" },
      "opaque.bin": { encoding: "binary", bytes: Uint8Array.of(1, 2, 3) },
      "public.txt": { encoding: "utf8", content: "public" },
    },
  };
  const payload = createSharedProjectPayload(project, new Set(["credentials.txt", "opaque.bin"]));
  assert.equal(payload.activePath, "main.mcl");
  assert.deepEqual(Object.keys(payload.files), ["public.txt"]);
  const url = await createProjectFragmentURL(payload, new URL("https://example.org"));
  assert.deepEqual(Object.keys((await parseProjectFragment(url.hash)).files), ["public.txt"]);
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (_, options) => {
      assert.deepEqual(Object.keys(JSON.parse(options.body).files), ["public.txt"]);
      return Response.json({ id: "a".repeat(22), expiresAt: "2099-10-12T00:00:00Z" });
    };
    await createShortShare(payload, String);
  } finally {
    globalThis.fetch = original;
  }
});
