import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import { serve } from "@hono/node-server";
import { maximumRequestBytes } from "./snapshot.js";
import { createApp } from "./server.js";

function createStorage() {
  const snapshots = new Map();
  return {
    allowRequest: async () => true,
    allowUploadBytes: async () => true,
    async createShare({ id, serialized }) {
      const expiresAt = new Date(Date.now() + 60_000).toISOString();
      snapshots.set(id, {
        snapshot: JSON.parse(serialized.toString("utf8")),
        runtimeVersion: "0.3.12",
      });
      return { id, expiresAt };
    },
    async getShare(id) {
      return snapshots.get(id);
    },
    snapshots,
  };
}

const headers = { "content-type": "application/json" };
const endpoint = "/api/playground/snippets";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function within(promise, description) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out waiting for ${description}`)), 2_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

describe("Playground share API", () => {
  it("keeps rate-limit keys stable across fixed-window boundaries", async (testContext) => {
    const storage = createStorage();
    const requestLimits = [];
    const uploadLimits = [];
    let now = 3_599_999;
    testContext.mock.method(Date, "now", () => now);
    storage.allowRequest = async (...args) => {
      requestLimits.push(args);
      return true;
    };
    storage.allowUploadBytes = async (...args) => {
      uploadLimits.push(args);
      return true;
    };
    const app = createApp(storage, { rateLimitSecret: "test-secret" });
    const snapshot = { version: 1, source: "", files: {} };
    const requestHeaders = { ...headers, "cf-connecting-ip": "192.0.2.1" };

    for (const timestamp of [3_599_999, 3_600_000]) {
      now = timestamp;
      const response = await app.request("/api/playground/snippets", {
        method: "POST",
        headers: requestHeaders,
        body: JSON.stringify(snapshot),
      });
      assert.equal(response.status, 201);
    }
    for (const timestamp of [86_399_999, 86_400_000]) {
      now = timestamp;
      const response = await app.request("/api/playground/snippets/not-a-share-id", {
        headers: requestHeaders,
      });
      assert.equal(response.status, 404);
    }

    const postLimits = requestLimits.filter(([, limit]) => limit === 6);
    const getLimits = requestLimits.filter(([, limit]) => limit === 120);
    assert.equal(postLimits[0][0], postLimits[1][0]);
    assert.deepEqual(postLimits[0].slice(1), [6, 60 * 60]);
    assert.equal(getLimits[0][0], getLimits[1][0]);
    assert.deepEqual(getLimits[0].slice(1), [120, 60]);
    assert.equal(uploadLimits[0][0], uploadLimits[1][0]);
  });

  it("creates an immutable short link for a multi-file project and returns its snapshot", async () => {
    const storage = createStorage();
    const app = createApp(storage, { rateLimitSecret: "test-secret" });
    const snapshot = {
      version: 1,
      source: 'import "modules/app.mcl"\nemit app\n',
      activePath: "modules/app.mcl",
      files: {
        "modules/app.mcl": { encoding: "utf8", content: 'let app = "demo"\n' },
        "charts/demo.tgz": { encoding: "binary", content: "AAEC_w" },
      },
    };

    const created = await app.request("/api/playground/snippets", {
      method: "POST",
      headers,
      body: JSON.stringify(snapshot),
    });
    assert.equal(created.status, 201);
    assert.equal(created.headers.get("cache-control"), "no-store");
    assert.equal(created.headers.get("x-content-type-options"), "nosniff");
    assert.equal(created.headers.get("referrer-policy"), "no-referrer");

    const link = await created.json();
    assert.match(link.id, /^[A-Za-z0-9_-]{22}$/);
    assert.ok(Number.isFinite(Date.parse(link.expiresAt)));

    const retrieved = await app.request(`/api/playground/snippets/${link.id}`);
    assert.equal(retrieved.status, 200);
    assert.equal(retrieved.headers.get("x-mcl-runtime-version"), "0.3.12");
    assert.deepEqual(await retrieved.json(), snapshot);

    const update = await app.request(`/api/playground/snippets/${link.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ ...snapshot, source: "emit changed" }),
    });
    assert.equal(update.status, 404);
    assert.deepEqual(storage.snapshots.get(link.id).snapshot, snapshot);
  });

  it("rejects malformed projects and share IDs", async () => {
    const storage = createStorage();
    const app = createApp(storage, { rateLimitSecret: "test-secret" });

    const invalidProject = await app.request("/api/playground/snippets", {
      method: "POST",
      headers,
      body: JSON.stringify({ version: 1, source: "", files: { "../secret": "x" } }),
    });
    assert.equal(invalidProject.status, 400);
    assert.deepEqual(await invalidProject.json(), { error: "Invalid shared project" });
    assert.equal(storage.snapshots.size, 0);

    const invalidID = await app.request("/api/playground/snippets/not-a-share-id");
    assert.equal(invalidID.status, 404);
    assert.deepEqual(await invalidID.json(), { error: "Not found" });
    assert.equal(storage.snapshots.size, 0);
  });

  it("reserves the upload slot before reading request bodies", async () => {
    const storage = createStorage();
    const app = createApp(storage, { rateLimitSecret: "test-secret" });
    const enteredFirstPull = deferred();
    const releaseFirstPull = deferred();
    let secondPulls = 0;
    const pendingBody = new ReadableStream(
      {
        async pull(controller) {
          enteredFirstPull.resolve();
          await releaseFirstPull.promise;
          controller.enqueue(new TextEncoder().encode('{"version":1,"source":"","files":{}}'));
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    const firstRequest = app.request(endpoint, {
      method: "POST",
      headers,
      body: pendingBody,
      duplex: "half",
    });
    let firstResponse;
    try {
      await within(enteredFirstPull.promise, "the admitted request body read");
      const secondBody = new ReadableStream(
        {
          pull(controller) {
            secondPulls += 1;
            controller.close();
          },
        },
        { highWaterMark: 0 },
      );
      const secondRequest = app.request(endpoint, {
        method: "POST",
        headers,
        body: secondBody,
        duplex: "half",
      });
      const secondResponse = await within(secondRequest, "the rejected concurrent request");
      assert.equal(secondResponse.status, 503);
      assert.equal(secondPulls, 0);
    } finally {
      releaseFirstPull.resolve();
      firstResponse = await within(firstRequest, "the admitted upload response").catch(
        () => undefined,
      );
    }
    assert.equal(firstResponse?.status, 201);
  });

  it("releases the upload slot after storage failure", async () => {
    const storage = createStorage();
    const app = createApp(storage, { rateLimitSecret: "test-secret" });
    storage.createShare = async () => {
      throw new Error("storage unavailable");
    };
    const failedSave = await within(
      app.request(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ version: 1, source: "", files: {} }),
      }),
      "the failed storage request",
    );
    assert.equal(failedSave.status, 500);
    storage.createShare = async ({ id }) => ({ id, expiresAt: new Date().toISOString() });
    const afterFailure = await within(
      app.request(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ version: 1, source: "", files: {} }),
      }),
      "the upload after storage failure",
    );
    assert.equal(afterFailure.status, 201);
  });

  it("releases the upload slot after an oversized normal request", async () => {
    const storage = createStorage();
    const app = createApp(storage, { rateLimitSecret: "test-secret" });
    const tooLarge = await within(
      app.request(endpoint, {
        method: "POST",
        headers,
        body: " ".repeat(maximumRequestBytes + 1),
      }),
      "the oversized request",
    );
    assert.equal(tooLarge.status, 413);
    const afterOversize = await within(
      app.request(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ version: 1, source: "", files: {} }),
      }),
      "the upload after the oversized request",
    );
    assert.equal(afterOversize.status, 201);
  });

  it("releases the upload slot when the request stream rejects", async () => {
    const storage = createStorage();
    const app = createApp(storage, { rateLimitSecret: "test-secret" });
    const rejectedBody = new ReadableStream({
      start(controller) {
        controller.error(new Error("stream cancelled"));
      },
    });
    const rejected = await within(
      app.request(endpoint, {
        method: "POST",
        headers,
        body: rejectedBody,
        duplex: "half",
      }),
      "the rejected stream response",
    );
    assert.equal(rejected.status, 500);
    const afterRejection = await within(
      app.request(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ version: 1, source: "", files: {} }),
      }),
      "the upload after stream rejection",
    );
    assert.equal(afterRejection.status, 201);
  });

  it("releases the upload slot when an HTTP client disconnects mid-body or sends oversized Content-Length", async () => {
    const storage = createStorage();
    const app = createApp(storage, { rateLimitSecret: "test-secret" });
    const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
    try {
      await new Promise((resolve) => server.once("listening", resolve));
      const { port } = server.address();
      const baseURL = `http://127.0.0.1:${port}${endpoint}`;

      // 1. Client starts chunked POST and aborts mid-body
      await new Promise((resolve) => {
        const req = http.request(baseURL, {
          method: "POST",
          headers: { "content-type": "application/json", "transfer-encoding": "chunked" },
        });
        req.on("error", () => resolve());
        req.write('{"version":1,');
        setTimeout(() => {
          req.destroy(new Error("client aborted"));
          resolve();
        }, 30);
      });
      await new Promise((resolve) => setTimeout(resolve, 30));

      const afterDisconnect = await fetch(baseURL, {
        method: "POST",
        headers,
        body: JSON.stringify({ version: 1, source: "", files: {} }),
      });
      assert.equal(afterDisconnect.status, 201);

      // 2. Client sends Content-Length above maximumRequestBytes
      const oversizedStatus = await new Promise((resolve) => {
        const req = http.request(
          baseURL,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "content-length": String(maximumRequestBytes + 1),
            },
          },
          (res) => {
            res.resume();
            res.on("end", () => resolve(res.statusCode));
          },
        );
        req.on("error", () => resolve(413));
        req.end();
      });
      assert.equal(oversizedStatus, 413);

      const afterOversize = await fetch(baseURL, {
        method: "POST",
        headers,
        body: JSON.stringify({ version: 1, source: "", files: {} }),
      });
      assert.equal(afterOversize.status, 201);
    } finally {
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });
});
