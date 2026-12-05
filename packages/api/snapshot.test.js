import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  maximumRequestBytes,
  maximumSnapshotBytes,
  serializeSharedProjectDTO,
  validateSnapshot,
} from "./snapshot.js";

describe("validateSnapshot", () => {
  it("normalizes a multi-file project and counts UTF-8 and binary content bytes", () => {
    const result = validateSnapshot({
      version: 1,
      source: "main 🐈",
      activePath: "schemas/config.json",
      files: {
        "schemas/config.json": { encoding: "utf8", content: "{}" },
        "charts/chart.tgz": { encoding: "binary", content: "AAEC_w" },
      },
    });

    assert.equal(result.snapshot.activePath, "schemas/config.json");
    assert.equal(result.contentBytes, Buffer.byteLength("main 🐈") + 2 + 4);
    assert.deepEqual(Object.keys(result.snapshot.files), [
      "schemas/config.json",
      "charts/chart.tgz",
    ]);
    assert.equal(JSON.parse(result.serialized.toString("utf8")).version, 1);
  });

  it("rejects paths that escape the project root", () => {
    assert.throws(
      () =>
        validateSnapshot({
          version: 1,
          source: "",
          files: { "../secret": { encoding: "utf8", content: "x" } },
        }),
      /Invalid shared project/,
    );
  });

  it("rejects malformed binary content and binary active files", () => {
    assert.throws(
      () =>
        validateSnapshot({
          version: 1,
          source: "",
          files: { "assets/file.bin": { encoding: "binary", content: "abc=" } },
        }),
      /Invalid shared project/,
    );
    assert.throws(
      () =>
        validateSnapshot({
          version: 1,
          source: "",
          activePath: "assets/file.bin",
          files: { "assets/file.bin": { encoding: "binary", content: "AA" } },
        }),
      /Invalid shared project/,
    );
  });

  it("rejects snapshots that exceed the project byte limit", () => {
    assert.throws(
      () =>
        validateSnapshot({
          version: 1,
          source: "x".repeat(maximumSnapshotBytes + 1),
          files: {},
        }),
      /Invalid shared project/,
    );
  });

  it("rejects JSON escaping that exceeds the shared HTTP limit despite valid logical bytes", () => {
    const content = "\0".repeat(8 * 1024 * 1024);
    assert.equal(Buffer.byteLength(content, "utf8"), 8 * 1024 * 1024);
    assert.ok(content.length < maximumSnapshotBytes);
    assert.ok(Buffer.byteLength(JSON.stringify({ content }), "utf8") > maximumRequestBytes);
    assert.throws(
      () =>
        validateSnapshot({
          version: 1,
          source: "",
          files: { "assets/data.txt": { encoding: "utf8", content } },
        }),
      /Invalid shared project/,
    );
  });

  it("rejects noncanonical base64url and invalid paths through the shared validator", () => {
    for (const [path, content] of [
      ["assets/data.bin", "AB"],
      ["../data.bin", "AA"],
    ]) {
      assert.throws(
        () =>
          validateSnapshot({
            version: 1,
            source: "",
            files: { [path]: { encoding: "binary", content } },
          }),
        /Invalid shared project/,
      );
    }
  });

  it("accepts the inclusive HTTP byte limit and rejects the next byte", () => {
    const dto = {
      version: 1,
      source: "",
      files: { "assets/data.txt": { encoding: "utf8", content: "" } },
    };
    const emptyBytes = Buffer.byteLength(JSON.stringify(dto), "utf8");
    const difference = maximumRequestBytes - emptyBytes;
    const nulCount = Math.floor(difference / 6);
    const asciiCount = difference - nulCount * 6;
    dto.files["assets/data.txt"].content = "\0".repeat(nulCount) + "x".repeat(asciiCount);

    const result = serializeSharedProjectDTO(dto);
    assert.equal(result.requestBytes, maximumRequestBytes);
    assert.throws(
      () =>
        serializeSharedProjectDTO({
          ...dto,
          files: {
            "assets/data.txt": {
              ...dto.files["assets/data.txt"],
              content: `${dto.files["assets/data.txt"].content}x`,
            },
          },
        }),
      /Invalid shared project/,
    );
  });
});
