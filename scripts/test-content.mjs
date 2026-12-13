import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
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
  "include-worker": {
    "worker.mcl": await read(docs + "/examples/projects/include-and-patch/worker.mcl"),
  },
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

async function verifyProjectGuide() {
  const guide = fromMarkdown(await read(join(docs, "guide/project-configuration.md")));
  const directory = await mkdtemp(join(tmpdir(), "mcl-project-guide-"));
  const run = (...args) => execFileSync(cli, args, { cwd: directory, encoding: "utf8" });
  try {
    await mkdir(join(directory, "apps/worker"), { recursive: true });
    for (const path of ["mcl.toml", "apps/worker/app.json", "apps/worker/main.mcl"]) {
      const block = guide.children.find(
        (node) => node.type === "code" && node.meta === "project=" + path,
      );
      assert.ok(block, "Missing project guide example for " + path);
      await writeFile(join(directory, path), block.value + "\n");
    }
    const entries = JSON.parse(run("entries", "--all", "--format", "json"));
    assert.deepEqual(
      entries.map((entry) => entry.variant),
      ["east", "west"],
    );
    run("update", "--all");
    run("fetch", "--all", "--locked");
    run("check", "--all");
    run("render", "--all", "--variant", "west", "--output-dir", "out");
    const [config] = parseAllDocuments(
      await read(join(directory, "out/west/apps/worker/main.yaml")),
    );
    assert.deepEqual(config.errors, []);
    assert.equal(config.getIn(["data", "location"]), "Osaka");
    assert.equal(config.getIn(["metadata", "name"]), "west");
    assert.equal(config.hasIn(["metadata", "namespace"]), false);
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

await verifyProjectGuide();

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
    if (slug === "projects/include-and-patch") {
      assert.deepEqual(
        result.map((item) => item.kind),
        ["ConfigMap", "Service"],
      );
      assert.equal(result[1].metadata.name, result[0].metadata.name);
      assert.deepEqual(
        result[1].spec.ports.map((item) => item.port),
        [8080, 9090],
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
