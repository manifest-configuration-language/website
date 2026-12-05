import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ProjectDropError, readProjectDrop } from "./projectDrop.ts";

function makeFileEntry(name, content = "emit {}\n") {
  return {
    name,
    isFile: true,
    isDirectory: false,
    file(success) {
      success(new File([content], name, { type: "text/plain" }));
    },
  };
}

function makeDirectoryEntry(name, batches, stats) {
  let readerCalls = 0;
  return {
    name,
    isFile: false,
    isDirectory: true,
    createReader() {
      readerCalls += 1;
      stats.readerCounts.set(name, readerCalls);
      let index = 0;
      return {
        readEntries(success) {
          const batch = batches[index] ?? [];
          index += 1;
          success(batch);
        },
      };
    },
  };
}

function makeDropTransfer(entries) {
  return {
    files: [],
    items: entries.map((entry) => ({
      kind: "file",
      getAsFile: () => null,
      webkitGetAsEntry: () => entry,
    })),
  };
}

describe("readProjectDrop", () => {
  it("imports a single dropped file", async () => {
    const stats = { readerCounts: new Map() };
    const result = await readProjectDrop(makeDropTransfer([makeFileEntry("main.mcl")]), 10);
    assert.equal(result.archive, false);
    assert.equal(result.files.length, 1);
    assert.equal(result.files[0].webkitRelativePath, "main.mcl");
    assert.equal(stats.readerCounts.size, 0);
  });

  it("reuses a single DirectoryReader per directory across 101+ batched entries without duplicates", async () => {
    const stats = { readerCounts: new Map() };
    const batch1 = Array.from({ length: 100 }, (_, i) => makeFileEntry(`file-${i}.mcl`));
    const batch2 = [makeFileEntry("file-100.mcl")];
    const root = makeDirectoryEntry("project", [batch1, batch2, []], stats);

    const result = await readProjectDrop(makeDropTransfer([root]), 200);
    assert.equal(stats.readerCounts.get("project"), 1);
    assert.equal(result.files.length, 101);
    const paths = new Set(result.files.map((file) => file.webkitRelativePath));
    assert.equal(paths.size, 101);
    assert.ok(paths.has("project/file-0.mcl"));
    assert.ok(paths.has("project/file-100.mcl"));
  });

  it("creates separate readers for nested folders and handles empty folders", async () => {
    const stats = { readerCounts: new Map() };
    const emptyDir = makeDirectoryEntry("empty", [[]], stats);
    const nestedDir = makeDirectoryEntry("nested", [[makeFileEntry("sub.mcl")], []], stats);
    const root = makeDirectoryEntry(
      "root",
      [[emptyDir, nestedDir, makeFileEntry("main.mcl")], []],
      stats,
    );

    const result = await readProjectDrop(makeDropTransfer([root]), 10);
    assert.equal(stats.readerCounts.get("root"), 1);
    assert.equal(stats.readerCounts.get("empty"), 1);
    assert.equal(stats.readerCounts.get("nested"), 1);
    assert.deepEqual(
      result.files.map((file) => file.webkitRelativePath),
      ["root/nested/sub.mcl", "root/main.mcl"],
    );
  });

  it("rejects drops containing only empty folders", async () => {
    const stats = { readerCounts: new Map() };
    const emptyDir = makeDirectoryEntry("empty", [[]], stats);
    await assert.rejects(
      readProjectDrop(makeDropTransfer([emptyDir]), 10),
      (error) => error instanceof ProjectDropError && error.code === "empty",
    );
    assert.equal(stats.readerCounts.get("empty"), 1);
  });

  it("rejects without partial results when file limit is exceeded", async () => {
    const stats = { readerCounts: new Map() };
    const root = makeDirectoryEntry(
      "root",
      [[makeFileEntry("a.mcl"), makeFileEntry("b.mcl"), makeFileEntry("c.mcl")], []],
      stats,
    );
    await assert.rejects(
      readProjectDrop(makeDropTransfer([root]), 2),
      (error) => error instanceof ProjectDropError && error.code === "tooManyFiles",
    );
  });

  it("bounds traversal of large trees containing only empty directories", async () => {
    const stats = { readerCounts: new Map() };
    const emptyChildren = Array.from({ length: 4097 }, (_, i) =>
      makeDirectoryEntry(`dir-${i}`, [[]], stats),
    );
    const root = makeDirectoryEntry("huge", [emptyChildren, []], stats);
    await assert.rejects(readProjectDrop(makeDropTransfer([root]), 10), /too many entries/);
  });

  it("propagates readEntries errors", async () => {
    const failingDir = {
      name: "broken",
      isFile: false,
      isDirectory: true,
      createReader() {
        return {
          readEntries(_success, error) {
            error(new Error("read failed"));
          },
        };
      },
    };
    await assert.rejects(readProjectDrop(makeDropTransfer([failingDir]), 10), /read failed/);
  });
});
