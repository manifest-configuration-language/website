import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { syncDirectory, syncFileIfChanged, withContentLock } from "./content-helpers.mjs";

const websiteRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(await readFile(join(websiteRoot, "package.json"), "utf8"));
const sharedPackageJson = JSON.parse(
  await readFile(join(websiteRoot, "packages/shared/package.json"), "utf8"),
);
const version = packageJson.dependencies?.["@manifest-configuration-language/language"];
if (typeof version !== "string" || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  throw new Error("The pinned Language package version must be an exact semantic version.");
}
if (
  packageJson.dependencies?.["@manifest-configuration-language/browser"] !== version ||
  sharedPackageJson.dependencies?.["@manifest-configuration-language/browser"] !== version
) {
  throw new Error("The MCL Browser and Language package versions must match.");
}

const sourceRoot = join(
  websiteRoot,
  "node_modules/@manifest-configuration-language/language/reference",
);
const sourceCli = join(sourceRoot, "cli");
const referenceEntries = await readdir(sourceRoot, { withFileTypes: true });
const unexpectedReferenceEntries = referenceEntries
  .filter(
    (entry) =>
      !(
        (entry.isDirectory() && entry.name === "cli") ||
        (entry.isFile() && entry.name === "stdlib-functions.md")
      ),
  )
  .map((entry) => entry.name);
if (unexpectedReferenceEntries.length > 0 || referenceEntries.length !== 2) {
  throw new Error(
    `Unexpected Language reference entries: ${unexpectedReferenceEntries.join(", ") || "expected cli/ and stdlib-functions.md"}`,
  );
}

const cliEntries = await readdir(sourceCli, { withFileTypes: true });
const invalidCliEntries = cliEntries.filter(
  (entry) => !entry.isFile() || !/^(?:mcl|mcl_[a-z0-9]+(?:_[a-z0-9]+)*)\.md$/.test(entry.name),
);
if (invalidCliEntries.length > 0) {
  throw new Error(
    `Unexpected CLI reference entries: ${invalidCliEntries.map((entry) => entry.name).join(", ")}`,
  );
}
const commandFiles = cliEntries.map((entry) => entry.name).sort();
if (!commandFiles.includes("mcl.md"))
  throw new Error("The Reference package is missing reference/cli/mcl.md.");
const functionsFile = join(sourceRoot, "stdlib-functions.md");
if (!(await stat(functionsFile)).isFile())
  throw new Error("The Language package is missing reference/stdlib-functions.md.");

const cliOutputs = new Map();
const commandLinks = commandFiles.map((basename) => {
  const slug = basename.slice(0, -3);
  const label =
    basename === "mcl.md" ? "mcl" : `mcl ${slug.slice("mcl_".length).replaceAll("_", " ")}`;
  return `- [\`${label}\`](./${slug}/)`;
});
cliOutputs.set(
  "index.md",
  `---\ntitle: "CLIコマンド"\n---\n\n# CLIコマンド\n\nこのCLIリファレンスはPlaygroundに同梱するMCL Language package version \`${version}\`から生成しています。現在の安定版CLIの動作と仕様は[CLIガイド](../cli/)を参照してください。\n\n${commandLinks.join("\n")}\n`,
);
for (const basename of commandFiles) {
  const content = (await readFile(join(sourceCli, basename), "utf8")).replaceAll(
    /\]\(((?:mcl|mcl_[a-z0-9]+(?:_[a-z0-9]+)*))\.md\)/g,
    "](../$1/)",
  );
  const title =
    basename === "mcl.md" ? "mcl" : `mcl ${basename.slice("mcl_".length, -3).replaceAll("_", " ")}`;
  cliOutputs.set(basename, `---\ntitle: "${title}"\n---\n\n${content}`);
}

const functionsContent = (await readFile(functionsFile, "utf8")).replace(
  /^MCL version: `[^`]+`\n\n/m,
  "",
);
const functionsOutput = `---\ntitle: "標準関数一覧"\n---\n\nこの標準関数一覧はPlaygroundに同梱するMCL Language package version \`${version}\`から生成しています。現在の標準関数の仕様は[標準関数ガイド](../functions/)を参照してください。\n\n${functionsContent}`;

const docsRoot = join(websiteRoot, "src/content/docs/reference");
const generatedCli = join(docsRoot, "cli-commands");
const generatedFunctions = join(docsRoot, "stdlib-functions.md");

await withContentLock(websiteRoot, "prepare-content", async () => {
  await syncDirectory(generatedCli, cliOutputs);
  await syncFileIfChanged(generatedFunctions, functionsOutput);
});
console.log(`Generated CLI and standard-library references for MCL ${version}.`);
