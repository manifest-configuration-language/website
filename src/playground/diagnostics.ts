import type { PlaygroundReply } from "./types";

export function executionDiagnostics({ diagnostics = [], error }: PlaygroundReply) {
  if (!error) return diagnostics;
  const duplicate = diagnostics.findIndex(
    (item) =>
      item.code === error.code &&
      item.message === error.message &&
      (item.path ?? "main.mcl") === (error.path ?? "main.mcl") &&
      item.line === error.line &&
      item.column === error.column &&
      item.endLine === error.endLine &&
      item.endColumn === error.endColumn,
  );
  if (duplicate < 0) return [error, ...diagnostics];
  return diagnostics.map((item, i) =>
    i === duplicate
      ? {
          ...item,
          ...error,
          actions: item.actions ?? error.actions,
          related: error.related ?? item.related,
        }
      : item,
  );
}
