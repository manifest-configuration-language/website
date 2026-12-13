import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";
import { parseAllDocuments } from "yaml";

const read = (file) => readFile(file, "utf8");
const sdk = new URL("./", import.meta.resolve("@manifest-configuration-language/browser"));
const version = JSON.parse(await read(new URL("../package.json", sdk))).version;
const cli = process.env.MCL_CLI || "mcl";
const docs = "src/content/docs";
const examples = JSON.parse(await read("src/playground/generatedExamples.json"));
const fixtures = {
  "modules-container": {
    "components/container.mcl":
      "export let container =\n  securityContext:\n    allowPrivilegeEscalation: false\n",
  },
  "module-type-annotation": {
    "types.mcl": "export type Container =\n  name: String\n  image: String\n",
  },
  "spec-defaults": {
    "defaults.mcl":
      'export let service =\n  apiVersion: "v1"\n  kind: "Service"\n  metadata:\n    name: "default"\n',
  },
  "manifest-load": {
    "resources.yaml": "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: catalog\n",
  },
  "schema-deployment": {
    "schemas/deployment.json": JSON.stringify({
      type: "object",
      required: ["spec"],
      properties: {
        spec: {
          type: "object",
          required: ["replicas"],
          properties: { replicas: { type: "integer" } },
        },
      },
    }),
  },
  "kustomize-local": {
    "k8s/base/Kustomization":
      "apiVersion: kustomize.config.k8s.io/v1beta1\nkind: Kustomization\nresources: [example.yaml]\n",
    "k8s/base/example.yaml": "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: example\n",
  },
  "helm-local": {
    "charts/api/Chart.yaml": "apiVersion: v2\nname: api\nversion: 1.0.0\n",
    "charts/api/templates/config.yaml":
      'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: api\ndata:\n  image-tag: "{{ .Values.image.tag }}"\n',
  },
};

await import(new URL("./wasm_exec.js", sdk));
const go = new globalThis.Go();
const wasm = await WebAssembly.instantiate(
  await readFile(new URL("./mcl.wasm", sdk)),
  go.importObject,
);
const ready = new Promise((resolve) =>
  Object.defineProperty(globalThis, "mclWasmReady", { configurable: true, set: resolve }),
);
await Promise.race([
  ready,
  go.run(wasm.instance).then(() => {
    throw new Error("WASM exited unexpectedly");
  }),
]);

function render(source, inputs) {
  const files = Object.fromEntries(
    Object.entries(inputs).map(([path, content]) => [path, { encoding: "utf8", content }]),
  );
  const reply = JSON.parse(
    globalThis.mclWasm.run(JSON.stringify({ requestId: 1, operation: "render", source, files })),
  );
  if (!reply.ok) throw new Error(JSON.stringify(reply.error));
  return parseAllDocuments(reply.result.yaml).map((document) => {
    assert.deepEqual(document.errors, []);
    return document.toJS();
  });
}

async function lifecycle(source) {
  const directory = await mkdtemp(join(tmpdir(), "mcl-docs-"));
  try {
    const actual = execFileSync(cli, ["version"], { encoding: "utf8" }).split(" ")[1];
    assert.equal(actual, version, "Install the same CLI version as the pinned Browser SDK");
    await writeFile(join(directory, "main.mcl"), source);
    execFileSync(cli, ["render", "main.mcl", "--operation", "create", "--output-dir", "out"], {
      cwd: directory,
    });
    return JSON.parse(await read(join(directory, "out", "lifecycle.json")));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function* blocks(node) {
  if (node.type === "code" && node.lang === "mcl" && node.meta?.startsWith("verify")) yield node;
  for (const child of node.children ?? []) yield* blocks(child);
}

const snapshots = new Set();
async function verify({ meta, value }) {
  const match = /^verify snapshot=([\w-]+)(?: fixture=([\w-]+))? expect=(\S+)$/.exec(meta);
  assert.ok(match, "Unsupported verification metadata: " + meta);
  const [, name, fixture, expected] = match;
  assert.ok(!snapshots.has(name), "Duplicate snapshot: " + name);
  snapshots.add(name);
  if (fixture) assert.ok(Object.hasOwn(fixtures, fixture), "Unknown fixture: " + fixture);
  const docs = render(value + "\n", fixture ? fixtures[fixture] : {});
  const result = { ...docs };
  if (expected.includes("lifecycle.")) result.lifecycle = await lifecycle(value + "\n");
  for (const assertion of expected.split(",")) {
    if (assertion === "empty") {
      assert.equal(docs.length, 0);
      continue;
    }
    const entry = /^([\w.-]+)=(.+)$/.exec(assertion);
    assert.ok(entry, "Unsupported expectation: " + assertion);
    const [, path, literal] = entry;
    const received = path.split(".").reduce((obj, key) => {
      assert.ok(obj != null && Object.hasOwn(obj, key), "Unknown output path: " + path);
      return obj[key];
    }, result);
    const wanted = /^(?:true|false|null|-?\d+|\{\}|".*")$/.test(literal)
      ? JSON.parse(literal)
      : literal;
    assert.deepEqual(received, wanted, assertion);
  }
}

let failures = 0;
for (const { slug, asset } of examples) {
  const { files } = JSON.parse(await read("public" + asset));
  const { ["main.mcl"]: source, ...other } = files;
  try {
    const result = render(source, other);
    if (slug === "composition/merge-lists-by-key") {
      assert.deepEqual(
        result.map((item) => item.name),
        ["api", "worker", "metrics"],
      );
      assert.deepEqual(result[0].resources.requests, { cpu: "100m", memory: "128Mi" });
      assert.match(result[0].image, /:v2$/);
      assert.match(result[1].image, /:v1$/);
      const unknownOverride =
        'import "std:list" as lists\nlet extras =\n  - name: "metrics"\nemit each lists.mergeByKey([], extras, "name")\n';
      assert.throws(
        () => render(unknownOverride, {}),
        /mergeByKey override has no matching base item/,
      );
    }
    if (slug === "projects/complete-application")
      assert.deepEqual(
        result.map((item) => item.kind),
        ["ConfigMap", "Deployment", "Service"],
      );
  } catch (error) {
    failures++;
    console.error(slug, error);
  }
}
for (const file of await readdir(docs, { recursive: true })) {
  if (!file.endsWith(".md") || file.startsWith("reference/cli-commands/")) continue;
  for (const block of blocks(fromMarkdown(await read(join(docs, file))))) {
    try {
      await verify(block);
    } catch (error) {
      failures++;
      console.error(file + ":" + block.position.start.line, block.meta, error);
    }
  }
}
assert.ok(examples.length && snapshots.size, "No content found");
console.log(
  "MCL " +
    version +
    ": " +
    examples.length +
    " examples, " +
    snapshots.size +
    " verified blocks, " +
    failures +
    " unexpected failures.",
);
process.exitCode = failures ? 1 : 0;
