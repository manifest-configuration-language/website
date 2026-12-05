import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";

const lockStaleMs = 120_000;
const lockRetryDelayMs = 25;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

async function tryBreakStaleLock(lockDir) {
  try {
    const ownerPath = join(lockDir, "owner.json");
    const info = await stat(lockDir);
    if (Date.now() - info.mtimeMs < lockStaleMs) return false;
    try {
      const owner = JSON.parse(await readFile(ownerPath, "utf8"));
      if (isProcessAlive(owner?.pid)) return false;
    } catch {
      // Missing or invalid owner metadata on an expired lock can be recovered.
    }
    await rm(lockDir, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

export async function withContentLock(websiteRoot, lockName, task) {
  const lockBase = join(websiteRoot, ".build");
  const lockDir = join(lockBase, `${lockName}.lock`);
  await mkdir(lockBase, { recursive: true });
  while (true) {
    try {
      await mkdir(lockDir);
      await writeFile(join(lockDir, "owner.json"), `${JSON.stringify({ pid: process.pid })}\n`);
      break;
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      if (await tryBreakStaleLock(lockDir)) continue;
      await sleep(lockRetryDelayMs);
    }
  }
  try {
    return await task();
  } finally {
    await rm(lockDir, { recursive: true, force: true });
  }
}

export async function syncFileIfChanged(targetPath, content) {
  try {
    const existing = await readFile(targetPath, "utf8");
    if (existing === content) return false;
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const parent = dirname(targetPath);
  await mkdir(parent, { recursive: true });
  const tempPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await writeFile(tempPath, content, "utf8");
    await rename(tempPath, targetPath);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
  return true;
}

async function listExistingFiles(directory, root = directory, files = []) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error?.code === "ENOENT") return files;
    throw error;
  }
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      await listExistingFiles(fullPath, root, files);
    } else if (entry.isFile() && !entry.name.includes(".tmp-")) {
      files.push(relative(root, fullPath).split(sep).join("/"));
    }
  }
  return files;
}

async function pruneEmptyDirectories(directory, keepRoot = true) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) await pruneEmptyDirectories(join(directory, entry.name), false);
  }
  if (!keepRoot && (await readdir(directory)).length === 0)
    await rm(directory, { recursive: true });
}

export async function syncDirectory(targetDir, desiredFiles) {
  await mkdir(targetDir, { recursive: true });
  for (const [relativePath, content] of desiredFiles) {
    await syncFileIfChanged(join(targetDir, relativePath), content);
  }
  for (const existingPath of await listExistingFiles(targetDir)) {
    if (!desiredFiles.has(existingPath)) {
      await rm(join(targetDir, existingPath), { force: true });
    }
  }
  await pruneEmptyDirectories(targetDir, true);
}
