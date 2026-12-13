import { strict as assert } from "node:assert";
import { it } from "node:test";
import { executionDiagnostics } from "./diagnostics.ts";
import { flushBeforeSwitch, sameContent } from "./draftContent.ts";
import { parseYamlResources, mergeResourceLists } from "./yamlResources.ts";
import { readProject } from "./projectFiles.js";
import { writeProjectArchive, readProjectArchive } from "./projectZip.ts";

it("includes render errors in Problems even when lint returns an empty list", () => {
  const error = {
    code: "MCL-EVAL",
    message: "division by zero",
    line: 1,
    column: 6,
    severity: "error",
  };
  const warning = { ...error, code: "MCL-LINT", severity: "warning" };
  assert.deepEqual(executionDiagnostics({ diagnostics: [], error }), [error]);
  assert.deepEqual(executionDiagnostics({ error }), [error]);
  assert.deepEqual(executionDiagnostics({ diagnostics: [warning], error }), [error, warning]);
  const action = { title: "Fix" };
  const [item, ...rest] = executionDiagnostics({
    diagnostics: [{ ...error, actions: [action] }],
    error,
  });
  assert.deepEqual(rest, []);
  assert.deepEqual(item.actions, [action]);
  assert.deepEqual(executionDiagnostics({ diagnostics: [] }), []);
});

it("never replaces the editor if the old snapshot could not be saved or changed while saving", async () => {
  const id = { current: "draft" };
  const project = { current: { source: "draft", files: {}, activePath: "a.mcl" } };
  const fail = async () => {
    throw new Error("quota");
  };
  await assert.rejects(flushBeforeSwitch(id, project, fail), /quota/);
  assert.equal(sameContent(project.current, { ...project.current, activePath: "b.mcl" }), true);
  assert.equal(sameContent(project.current, { ...project.current, source: "new" }), false);
  assert.equal(
    await flushBeforeSwitch(id, project, async () => {
      project.current = { ...project.current, source: "edited" };
    }),
    false,
  );
  assert.equal(
    await flushBeforeSwitch(id, project, async () => {
      id.current = "changed";
    }),
    false,
  );
  assert.equal(await flushBeforeSwitch(id, project, async () => {}), true);
});

it("keeps document positions, repeated identities, empty documents and diff keys stable", () => {
  const before = "kind: Service\nmetadata: {name: svc}\n---\nkind: Service\nmetadata: {name: svc}";
  const after = before + "\n---\n";
  const left = parseYamlResources(before, String);
  const right = parseYamlResources(after, String);
  assert.deepEqual(
    left.map(({ line }) => line),
    [0, 2],
  );
  assert.equal(left[0].kind, "Service");
  assert.notEqual(left[0].key, left[1].key);
  assert.equal(
    before.slice(left[1].outputStartOffset, left[1].outputEndOffset),
    left[1].yaml.trimEnd(),
  );
  const diff = mergeResourceLists(left, right);
  assert.equal(diff.length, 2);
  assert.equal(diff[1].previous.yaml, diff[1].current.yaml);
  assert.deepEqual(parseYamlResources("", String), []);
});

it("preserves uploaded bytes through the folder and ZIP import/export paths", async () => {
  const cases = {
    "main.mcl": new TextEncoder().encode("emit 1\r\n"),
    "bom.txt": Uint8Array.of(239, 187, 191, 97, 13, 10),
    "bad.txt": Uint8Array.of(97, 255, 98),
    "ok.txt": new TextEncoder().encode("a�b"),
    "a.bin": Uint8Array.of(0, 255, 2),
  };
  const selected = Object.entries(cases).map(([name, data]) => new File([data], name));
  const project = await readProject(selected);
  assert.equal(project.files["bad.txt"].encoding, "binary");
  assert.equal(project.files["ok.txt"].encoding, "utf8");
  assert.equal(project.files["bom.txt"].content, "\ufeffa\r\n");
  const archive = await writeProjectArchive(project, String);
  const files = await readProjectArchive(new File([archive], "test.zip"), String);
  for (const file of files)
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), cases[file.name]);
  assert.deepEqual((await readProject(files)).files, project.files);
  await assert.rejects(
    readProject([new File([cases["bad.txt"]], "main.mcl")]),
    /main.mcl: invalid UTF-8/,
  );
});
