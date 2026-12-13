import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { Readable } from "node:stream";
import { describe, it } from "node:test";
import { createShareCollector, decodeShareObject, readStoredObject } from "./storage.js";
import { validateSnapshot } from "./snapshot.js";

function storedShare(project) {
  const validated = validateSnapshot(project);
  const compressed = gzipSync(validated.serialized);
  return {
    compressed,
    storedBytes: compressed.byteLength,
    contentBytes: validated.contentBytes,
    contentSha256: createHash("sha256").update(validated.serialized).digest("hex"),
    serializedBytes: validated.serialized.byteLength,
    snapshot: validated.snapshot,
  };
}

const project = {
  version: 1,
  source: ['let app = "雪"', "emit app", ""].join("\n"),
  files: {
    "modules/app.mcl": { encoding: "utf8", content: ['let name = "demo"', ""].join("\n") },
    "charts/demo.tgz": { encoding: "binary", content: "AAEC_w" },
  },
};

describe("decodeShareObject", () => {
  it("validates a compressed multi-file snapshot using its original content byte count", async () => {
    const share = storedShare(project);
    assert.notEqual(share.serializedBytes, share.contentBytes);

    const decoded = await decodeShareObject(share);

    assert.deepEqual(decoded, share.snapshot);
  });

  it("rejects compressed objects whose content metadata does not match the snapshot", async () => {
    const share = storedShare(project);

    await assert.rejects(decodeShareObject({ ...share, contentBytes: share.contentBytes + 1 }), {
      message: "Share object is corrupt",
    });
  });

  it("rejects compressed objects whose integrity digest does not match", async () => {
    const share = storedShare(project);

    await assert.rejects(decodeShareObject({ ...share, contentSha256: "0".repeat(64) }), {
      message: "Share object is corrupt",
    });
  });

  it("rejects corrupt gzip data", async () => {
    const share = storedShare(project);
    await assert.rejects(
      decodeShareObject({ ...share, compressed: Buffer.from("not gzip"), storedBytes: 8 }),
      { message: "Share object is corrupt" },
    );
  });
});

describe("readStoredObject", () => {
  it("reads a stream exactly at its expected boundary", async () => {
    const result = await readStoredObject(Readable.from([Buffer.from("ab"), Buffer.from("cd")]), 4);
    assert.equal(result.toString(), "abcd");
  });

  it("rejects the first byte beyond the expected boundary", async () => {
    const stream = Readable.from([Buffer.from("abcde")]);
    await assert.rejects(readStoredObject(stream, 4), { message: "Share object is corrupt" });
    assert.equal(stream.destroyed, true);
  });

  it("rejects a stream that ends before the expected boundary", async () => {
    await assert.rejects(readStoredObject(Readable.from([Buffer.from("abc")]), 4), {
      message: "Share object is corrupt",
    });
  });

  it("destroys a response with a mismatched content length before reading", async () => {
    let read = false;
    const stream = Readable.from(
      (function* () {
        read = true;
        yield Buffer.from("abcd");
      })(),
    );
    await assert.rejects(readStoredObject(stream, 4, 5), { message: "Share object is corrupt" });
    assert.equal(read, false);
    assert.equal(stream.destroyed, true);
  });
});

it("rotates past failed shares and frees storage only once per successful removal", async () => {
  // Equal timestamps exercise the stable id cursor, including the failed first page.
  const now = 1000;
  const rows = new Map(
    ["a", "b", "c", "d", "e"].map((id) => [id, { id, expiresAt: now - 1, bytes: 10 }]),
  );
  rows.set("f", { id: "f", expiresAt: now + 1, bytes: 20 });
  rows.set("g", { id: "g", pending: true, createdAt: now, bytes: 30 });
  const reserved = () => [...rows.values()].reduce((total, row) => total + row.bytes, 0);
  let offline = true;
  const collect = createShareCollector(
    (cursor, count) =>
      [...rows.values()]
        .filter(
          (row) =>
            row.id > cursor && (row.pending ? row.createdAt <= now - 900 : row.expiresAt <= now),
        )
        .slice(0, count),
    async ({ id }) => {
      if (offline && id <= "b") throw new Error("unavailable");
      assert.ok(rows.delete(id));
    },
  );
  const first = collect(2);
  assert.equal(first, collect(2));
  assert.deepEqual(await first, { selected: 2, deleted: 0, failed: 2 });
  assert.equal(reserved(), 100);
  assert.equal((await collect(2)).deleted, 2);
  assert.equal((await collect(2)).deleted, 1);
  assert.deepEqual([...rows.keys()], ["a", "b", "f", "g"]);
  assert.equal(reserved(), 70);
  offline = false;
  assert.equal((await collect(2)).deleted, 2);
  assert.deepEqual([...rows.keys()], ["f", "g"]);
  assert.equal(reserved(), 50);
});
