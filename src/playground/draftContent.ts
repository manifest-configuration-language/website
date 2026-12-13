import type { PlaygroundDatabase } from "./playgroundDatabase";
import type { StoredProject } from "./usePlaygroundPersistence";

// Project files are immutable: selecting another tab retains the file map.
export function sameContent(a: StoredProject | undefined, b: StoredProject) {
  return a?.source === b.source && a.files === b.files;
}

export async function flushBeforeSwitch(
  id: { current: string },
  project: { current: StoredProject },
  save: (id: string, snapshot: StoredProject) => Promise<void>,
) {
  const draftId = id.current;
  const snapshot = project.current;
  await save(draftId, snapshot);
  return id.current === draftId && project.current === snapshot;
}

export class DraftConflictError extends Error {
  readonly draftId: string;
  readonly expectedRevision: number;
  readonly actualRevision: number | undefined;

  constructor(id: string, expected: number, actual?: number) {
    super("The draft changed in another tab.");
    this.name = "DraftConflictError";
    this.draftId = id;
    this.expectedRevision = expected;
    this.actualRevision = actual;
  }
}

// Check the revision and write both records atomically. Notify other tabs only after commit.
export async function persistDraft(
  db: PlaygroundDatabase,
  revisions: Map<string, number>,
  channel: Pick<BroadcastChannel, "postMessage"> | undefined,
  id: string,
  name: string,
  project: StoredProject,
) {
  const revision = await db.transaction("rw", db.drafts, db.projects, async () => {
    const current = await db.drafts.get(id);
    const expected = revisions.get(id);
    if (current?.revision !== expected)
      throw new DraftConflictError(id, expected ?? 0, current?.revision);
    const revision = (expected ?? 0) + 1;
    await db.drafts.put({
      id,
      name: current?.name ?? name,
      updatedAt: Date.now(),
      revision,
    });
    await db.projects.put({ id, project });
    return revision;
  });
  revisions.set(id, revision);
  channel?.postMessage({ type: "draft-saved", draftId: id, revision });
}

export function watchDraftContent(
  current: { current: StoredProject },
  subscribe: (listener: () => void) => () => void,
  onChange: (project: StoredProject) => void,
) {
  let previous = current.current;
  return subscribe(() => {
    if (sameContent(previous, current.current)) return;
    previous = current.current;
    onChange(previous);
  });
}
