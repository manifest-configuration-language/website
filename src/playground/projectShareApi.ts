import type { TFunction } from "i18next";
import type { SharedProjectDTO } from "../shared/sharedProjectDto.js";
import {
  maximumRequestBytes,
  serializeSharedProjectDTO,
  validateSharedProjectDTO,
} from "../shared/sharedProjectDto.js";

export type CreatedShortShare = {
  id: string;
  expiresAt: string;
};

const endpoint = "/api/playground/snippets";
const shareIDPattern = /^[A-Za-z0-9_-]{22}$/;

export class ShareAPIError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ShareAPIError";
    this.status = status;
  }
}

export class ShareSizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShareSizeError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readJSON(response: Response, t: TFunction<"starlight">): Promise<unknown> {
  const contentType = response.headers.get("content-type");
  if (!contentType?.toLowerCase().includes("application/json"))
    throw new Error(t("shareResponseNotJSON"));
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maximumRequestBytes)
    throw new Error(t("shareResponseTooLarge"));
  if (!response.body) throw new Error(t("shareResponseUnreadable"));

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maximumRequestBytes) {
      await reader.cancel();
      throw new Error(t("shareResponseTooLarge"));
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
}

export async function createShortShare(
  snapshot: Omit<SharedProjectDTO, "version">,
  t: TFunction<"starlight">,
  signal?: AbortSignal,
): Promise<CreatedShortShare> {
  let body: string;
  try {
    body = serializeSharedProjectDTO({ version: 1, ...snapshot }).serialized;
  } catch {
    throw new ShareSizeError(t("shareSizeLimit"));
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body,
    signal,
  });
  if (!response.ok) {
    if (response.status === 429) throw new ShareAPIError(t("shareRateLimit"), 429);
    throw new ShareAPIError(t("shareCreateFailed", { status: response.status }), response.status);
  }

  const result: unknown = await readJSON(response, t);
  if (
    !isRecord(result) ||
    typeof result.id !== "string" ||
    !shareIDPattern.test(result.id) ||
    typeof result.expiresAt !== "string" ||
    !Number.isFinite(Date.parse(result.expiresAt))
  )
    throw new Error(t("shareResponseInvalid"));

  return { id: result.id, expiresAt: result.expiresAt };
}

export async function loadShortShare(
  id: string,
  t: TFunction<"starlight">,
  signal?: AbortSignal,
): Promise<SharedProjectDTO> {
  if (!shareIDPattern.test(id)) throw new Error(t("shareIDInvalid"));

  const response = await fetch(`${endpoint}/${encodeURIComponent(id)}`, {
    headers: { accept: "application/json" },
    signal,
  });
  if (response.status === 404) throw new Error(t("shareNotFound"));
  if (!response.ok)
    throw new ShareAPIError(t("shareLoadFailed", { status: response.status }), response.status);
  const value = await readJSON(response, t);
  try {
    return validateSharedProjectDTO(value).snapshot;
  } catch {
    throw new Error(t("shareSnapshotInvalid"));
  }
}
