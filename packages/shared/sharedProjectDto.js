import {
  isValidProjectFileSet,
  isValidProjectPath,
  maxProjectBytes,
  maxProjectFileBytes,
  maxProjectFiles,
  maxSourceBytes,
} from "@manifest-configuration-language/browser";

export const maximumSnapshotBytes = Math.min(maxProjectBytes, 32 * 1024 * 1024);
export const maximumRequestBytes = Math.ceil((maximumSnapshotBytes * 4) / 3) + 1024 * 1024;

const encoder = new TextEncoder();
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const invalid = () => new Error("Invalid shared project");

function binaryContentBytes(content) {
  if (!/^[A-Za-z0-9_-]*$/.test(content)) throw invalid();
  if (content.length === 0) return 0;
  const remainder = content.length % 4;
  if (remainder === 1) throw invalid();
  const finalValue = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".indexOf(
    content.at(-1),
  );
  if (
    (remainder === 2 && (finalValue & 0b1111) !== 0) ||
    (remainder === 3 && (finalValue & 0b11) !== 0)
  )
    throw invalid();
  return Math.floor((content.length * 3) / 4);
}

export function validateSharedProjectDTO(value) {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.source !== "string" ||
    !isRecord(value.files) ||
    (value.activePath !== undefined && typeof value.activePath !== "string")
  )
    throw invalid();

  const entries = Object.entries(value.files);
  const paths = ["main.mcl", ...entries.map(([path]) => path)];
  if (
    paths.length > maxProjectFiles ||
    entries.some(([path]) => !isValidProjectPath(path) || path === "main.mcl") ||
    !isValidProjectFileSet(paths)
  )
    throw invalid();

  let contentBytes = encoder.encode(value.source).byteLength;
  if (contentBytes > maxSourceBytes || contentBytes > maximumSnapshotBytes) throw invalid();
  const files = Object.create(null);
  for (const [path, file] of entries) {
    if (!isRecord(file) || typeof file.content !== "string") throw invalid();
    const size =
      file.encoding === "utf8"
        ? encoder.encode(file.content).byteLength
        : file.encoding === "binary"
          ? binaryContentBytes(file.content)
          : -1;
    if (size < 0 || size > maxProjectFileBytes) throw invalid();
    contentBytes += size;
    if (contentBytes > maximumSnapshotBytes) throw invalid();
    files[path] = { encoding: file.encoding, content: file.content };
  }
  if (
    value.activePath !== undefined &&
    (!isValidProjectPath(value.activePath) ||
      (value.activePath !== "main.mcl" && files[value.activePath]?.encoding !== "utf8"))
  )
    throw invalid();

  const snapshot = {
    version: 1,
    source: value.source,
    files,
    ...(value.activePath === undefined ? {} : { activePath: value.activePath }),
  };
  return { snapshot, contentBytes };
}

export function serializeSharedProjectDTO(value) {
  const result = validateSharedProjectDTO(value);
  const serialized = JSON.stringify(result.snapshot);
  const requestBytes = encoder.encode(serialized).byteLength;
  if (requestBytes > maximumRequestBytes) throw invalid();
  return { ...result, serialized, requestBytes };
}
