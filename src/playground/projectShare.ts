import { projectSnapshotError } from "./projectValidation.js";
import { validateSharedProjectDTO } from "@mcl-website/shared";
import type { ProjectFile } from "./types";

type SharedProject = { source: string; files: Record<string, ProjectFile>; activePath?: string };
export type SharedProjectPayload = {
  version: 1;
  source: string;
  files: Record<string, { encoding: "utf8" | "binary"; content: string }>;
  activePath?: string;
};

const maxFragmentURLLength = 4_096;
const maxFragmentExpandedBytes = 256 * 1024;
type CompressionTransform = {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
};
type StreamTransformConstructor = new (format: "gzip") => CompressionTransform;

function compressionTransform(kind: "CompressionStream" | "DecompressionStream") {
  const Constructor = (globalThis as typeof globalThis & Record<string, unknown>)[kind] as
    | StreamTransformConstructor
    | undefined;
  if (!Constructor) throw new Error("Compressed project links are not supported in this browser");
  return new Constructor("gzip");
}

function encodeBase64Url(bytes: Uint8Array): string {
  return bytes.toBase64({ alphabet: "base64url", omitPadding: true });
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) {
    throw new Error("Invalid shared project encoding");
  }
  return Uint8Array.fromBase64(value, { alphabet: "base64url", lastChunkHandling: "loose" });
}

async function readLimitedStream(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > limit) throw new Error("Shared project is too large");
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function createProjectFragmentURL(payload: SharedProjectPayload, baseURL: URL) {
  const serialized = JSON.stringify(payload);
  if (new TextEncoder().encode(serialized).byteLength > maxFragmentExpandedBytes)
    throw new Error("Shared project is too large for a URL link");
  const compressed = await readLimitedStream(
    new Blob([serialized]).stream().pipeThrough(compressionTransform("CompressionStream")),
    maxFragmentExpandedBytes,
  );
  const shareURL = new URL(baseURL);
  shareURL.pathname = "/playground/";
  shareURL.search = "";
  shareURL.hash = `project=${encodeBase64Url(compressed)}`;
  if (shareURL.href.length > maxFragmentURLLength)
    throw new Error("Shared project is too large for a URL link");
  return shareURL;
}

export async function parseProjectFragment(hash: string): Promise<SharedProject> {
  if (!hash.startsWith("#project=")) throw new Error("Invalid project link");
  const encoded = hash.slice("#project=".length);
  if (encoded.length === 0 || encoded.length > maxFragmentURLLength)
    throw new Error("Invalid project link");
  const compressed = decodeBase64Url(encoded);
  const compressedBytes = new Uint8Array(compressed.byteLength);
  compressedBytes.set(compressed);
  const expanded = await readLimitedStream(
    new Blob([compressedBytes.buffer])
      .stream()
      .pipeThrough(compressionTransform("DecompressionStream")),
    maxFragmentExpandedBytes,
  );
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(expanded));
  } catch {
    throw new Error("Invalid project link");
  }
  return parseSharedProjectPayload(value);
}

export function createSharedProjectPayload(
  project: SharedProject,
  excluded: ReadonlySet<string> = new Set(),
): SharedProjectPayload {
  const snapshotError = projectSnapshotError(project);
  if (snapshotError) throw new Error(snapshotError);
  const entries = Object.entries(project.files);
  const files: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [path, file] of entries) {
    if (excluded.has(path)) continue;
    if (file?.encoding === "utf8" && typeof file.content === "string") {
      files[path] = { encoding: "utf8", content: file.content };
    } else if (file?.encoding === "binary" && file.bytes instanceof Uint8Array) {
      files[path] = { encoding: "binary", content: encodeBase64Url(file.bytes) };
    } else throw new Error("Invalid project file");
  }
  return {
    version: 1,
    source: project.source,
    files: files as SharedProjectPayload["files"],
    ...(project.activePath === undefined
      ? {}
      : { activePath: excluded.has(project.activePath) ? "main.mcl" : project.activePath }),
  };
}

export function parseSharedProjectPayload(decoded: unknown): SharedProject {
  const { snapshot } = validateSharedProjectDTO(decoded);
  const record = snapshot as SharedProjectPayload;
  const entries = Object.entries(record.files);
  const files: Record<string, ProjectFile> = Object.create(null) as Record<string, ProjectFile>;
  for (const [path, item] of entries) {
    if (item.encoding === "utf8") files[path] = { encoding: "utf8", content: item.content };
    else files[path] = { encoding: "binary", bytes: decodeBase64Url(item.content) };
  }
  const project = {
    source: record.source,
    files,
    ...(typeof record.activePath === "string" ? { activePath: record.activePath } : {}),
  };
  return project;
}
