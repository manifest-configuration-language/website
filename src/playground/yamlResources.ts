import { isScalar, parseAllDocuments } from "yaml";
import { Text } from "@codemirror/state";
import type { YamlResource } from "./PlaygroundYamlResultView";

export function parseYamlResources(
  text: string,
  fallbackDocumentLabel: (number: number) => string,
  documentText = Text.of(text.split("\n")),
): YamlResource[] {
  let documents;
  try {
    documents = parseAllDocuments(text, {
      schema: "core",
      stringKeys: true,
      uniqueKeys: true,
    });
  } catch {
    return [];
  }

  const occurrences = new Map<string, number>();
  return documents.flatMap((document, index) => {
    if (
      document.errors.length > 0 ||
      document.contents === null ||
      (isScalar(document.contents) && document.contents.source === "")
    )
      return [];

    const kind = document.get("kind");
    const name = document.getIn(["metadata", "name"]);
    const apiVersion = document.get("apiVersion");
    const namespace = document.getIn(["metadata", "namespace"]);
    const identity =
      typeof kind === "string" && typeof name === "string"
        ? JSON.stringify([apiVersion ?? "", kind, namespace ?? "", name])
        : `document:${index}`;
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    const label =
      typeof kind === "string" && kind.length > 0
        ? typeof name === "string" && name.length > 0
          ? `${kind}/${name}`
          : kind
        : fallbackDocumentLabel(index + 1);
    const start = document.range?.[0] ?? 0;
    const end = document.range?.[1] ?? text.length;
    const rawYaml = text.slice(start, end);
    const outputStartOffset = start + rawYaml.length - rawYaml.trimStart().length;
    const outputEndOffset = Math.max(
      outputStartOffset,
      end - (rawYaml.length - rawYaml.trimEnd().length),
    );
    const line = documentText.lineAt(start).number - 1;
    const yaml = text.slice(outputStartOffset, outputEndOffset);

    return [
      {
        key: `${identity}#${occurrence}`,
        label,
        kind: typeof kind === "string" && kind ? kind : undefined,
        apiVersion: typeof apiVersion === "string" ? apiVersion : undefined,
        namespace: typeof namespace === "string" ? namespace : undefined,
        line,
        yaml: yaml ? `${yaml}\n` : "",
        outputStartOffset,
        outputEndOffset,
      },
    ];
  });
}

export function mergeResourceLists(
  previous: YamlResource[],
  current: YamlResource[],
): YamlResource[] {
  const previousByKey = new Map(previous.map((resource) => [resource.key, resource]));
  const currentByKey = new Map(current.map((resource) => [resource.key, resource]));
  const keys = previous.map((resource) => resource.key);
  for (const resource of current) if (!previousByKey.has(resource.key)) keys.push(resource.key);

  return keys.flatMap((key) => {
    const before = previousByKey.get(key);
    const after = currentByKey.get(key);
    const resource = after ?? before;
    return resource ? [{ ...resource, previous: before, current: after }] : [];
  });
}
