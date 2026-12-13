import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { it } from "node:test";

const { default: Dexie } = await import("dexie");
const { PlaygroundDatabase } = await import("./playgroundDatabase.ts");

function deleteDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Database deletion was blocked: ${name}`));
  });
}

it("adds revision metadata while preserving existing drafts and project data", async () => {
  const legacy = new Dexie("mcl-playground");
  legacy.version(1).stores({
    drafts: "id, updatedAt, name",
    projects: "id",
    settings: "key",
  });

  await deleteDatabase("mcl-playground");
  try {
    await legacy.open();
    await legacy.table("drafts").bulkPut([
      { id: "legacy", name: "Legacy", updatedAt: 1 },
      { id: "revisioned", name: "Revisioned", updatedAt: 2, revision: 4 },
    ]);
    await legacy.table("projects").put({ id: "legacy", project: { source: "emit 1" } });
    await legacy.table("settings").put({ key: "active-draft", value: "legacy" });
  } finally {
    legacy.close();
  }

  const database = new PlaygroundDatabase();
  try {
    await database.open();

    assert.deepEqual(await database.drafts.orderBy("id").toArray(), [
      { id: "legacy", name: "Legacy", updatedAt: 1, revision: 0 },
      { id: "revisioned", name: "Revisioned", updatedAt: 2, revision: 4 },
    ]);
    assert.deepEqual(await database.projects.get("legacy"), {
      id: "legacy",
      project: { source: "emit 1" },
    });
    assert.deepEqual(await database.settings.get("active-draft"), {
      key: "active-draft",
      value: "legacy",
    });
  } finally {
    database.close();
    await deleteDatabase("mcl-playground");
  }
});

it("keeps restoration and file navigation read-only in two tabs; conflicts never overwrite edits", async (t) => {
  const { persistDraft, DraftConflictError, watchDraftContent } = await import("./draftContent.ts");
  const db = new PlaygroundDatabase();
  const notifications = [];
  const channel = {
    postMessage(message) {
      notifications.push(message);
    },
  };
  const initial = {
    source: "emit 1",
    files: { "lib.mcl": { encoding: "utf8", content: "export let n = 1" } },
    activePath: "main.mcl",
  };
  const save = (versions, snapshot) => persistDraft(db, versions, channel, "a", "Draft", snapshot);
  await deleteDatabase("mcl-playground");
  t.after(() => db.delete());
  await save(new Map(), initial);
  assert.deepEqual(notifications, [{ type: "draft-saved", draftId: "a", revision: 1 }]);
  notifications.length = 0;
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const queued = [];
  async function restore() {
    const project = { current: (await db.projects.get("a")).project };
    const versions = new Map([["a", (await db.drafts.get("a")).revision]]);
    let notify;
    const unsubscribe = watchDraftContent(
      project,
      (callback) => {
        notify = callback;
        return () => {
          notify = undefined;
        };
      },
      (next) => setTimeout(() => queued.push(() => save(versions, next)), 300),
    );
    return {
      change(partial) {
        project.current = { ...project.current, ...partial };
        notify();
      },
      unsubscribe,
    };
  }
  const first = await restore();
  const second = await restore();
  first.change({ activePath: "lib.mcl" });
  second.change({ activePath: "lib.mcl" });
  second.change({ activePath: "main.mcl" });
  first.unsubscribe();
  const reloaded = await restore();
  t.mock.timers.tick(600);
  assert.equal(queued.length, 0);
  assert.deepEqual(notifications, []);
  assert.equal((await db.drafts.get("a")).revision, 1);
  second.change({ source: "emit 2" });
  reloaded.change({ source: "emit 3" });
  t.mock.timers.tick(300);
  assert.equal(queued.length, 2);
  t.mock.timers.reset();
  await queued[0]();
  await assert.rejects(queued[1](), DraftConflictError);
  assert.equal((await db.projects.get("a")).project.source, "emit 2");
  assert.deepEqual(notifications, [{ type: "draft-saved", draftId: "a", revision: 2 }]);
  reloaded.unsubscribe();
  second.unsubscribe();
});

it("rolls back both draft records on quota failure and saves the current generation on retry", async (t) => {
  const { persistDraft, flushBeforeSwitch } = await import("./draftContent.ts");
  const db = new PlaygroundDatabase();
  await deleteDatabase("mcl-playground");
  t.after(() => db.delete());
  const messages = [];
  const revisions = new Map();
  const id = { current: "working" };
  const project = { current: { source: "emit 1", files: {} } };
  const save = (key, value) =>
    persistDraft(
      db,
      revisions,
      { postMessage: (message) => messages.push(message) },
      key,
      "draft",
      value,
    );
  await save(id.current, project.current);
  project.current = { source: "emit 2", files: {} };
  const failure = () => {
    throw new DOMException("quota", "QuotaExceededError");
  };
  db.projects.hook("updating", failure);
  await assert.rejects(flushBeforeSwitch(id, project, save), /quota/);
  assert.equal((await db.drafts.get(id.current)).revision, 1);
  assert.equal((await db.projects.get(id.current)).project.source, "emit 1");
  assert.equal(messages.length, 1);
  assert.equal(project.current.source, "emit 2");
  db.projects.hook("updating").unsubscribe(failure);
  const delayed = Promise.withResolvers();
  const pending = flushBeforeSwitch(id, project, async (key, value) => {
    await delayed.promise;
    await save(key, value);
  });
  project.current = { source: "emit 3", files: {} };
  delayed.resolve();
  assert.equal(await pending, false);
  assert.equal((await db.projects.get(id.current)).project.source, "emit 2");
  assert.equal(await flushBeforeSwitch(id, project, save), true);
  assert.equal((await db.projects.get(id.current)).project.source, "emit 3");
  assert.deepEqual(
    messages.map(({ revision }) => revision),
    [1, 2, 3],
  );
});
