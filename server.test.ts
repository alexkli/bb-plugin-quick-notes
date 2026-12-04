import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createFakePluginHost, makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import plugin from "./server";

async function load() {
  const { bb, harness } = createFakePluginHost({ pluginId: "thread-notes" });
  await plugin(bb);
  return harness;
}

test("a thread without notes reads as empty", async () => {
  const harness = await load();
  assert.deepEqual(await harness.callRpc("notes_get", { threadId: "thr_a" }), {
    body: "",
    updatedAt: null,
  });
});

test("notes round-trip per thread and announce the change", async () => {
  const harness = await load();
  const saved = (await harness.callRpc("notes_set", {
    threadId: "thr_a",
    body: "- [ ] ship it",
    origin: "tab1",
  })) as { updatedAt: string };

  assert.deepEqual(await harness.callRpc("notes_get", { threadId: "thr_a" }), {
    body: "- [ ] ship it",
    updatedAt: saved.updatedAt,
  });
  assert.equal(
    ((await harness.callRpc("notes_get", { threadId: "thr_b" })) as { body: string }).body,
    "",
  );
  assert.deepEqual(harness.realtimeSignals.at(-1), {
    channel: "notes-changed",
    payload: { threadId: "thr_a", origin: "tab1", updatedAt: saved.updatedAt },
  });
});

test("clearing the notes deletes them", async () => {
  const harness = await load();
  await harness.callRpc("notes_set", { threadId: "thr_a", body: "x", origin: "o" });
  await harness.callRpc("notes_set", { threadId: "thr_a", body: "  \n", origin: "o" });
  assert.deepEqual(await harness.callRpc("notes_get", { threadId: "thr_a" }), {
    body: "",
    updatedAt: null,
  });
});

test("deleting a thread deletes its notes", async () => {
  const harness = await load();
  await harness.callRpc("notes_set", { threadId: "thr_a", body: "x", origin: "o" });
  const { errors } = await harness.emitThreadEvent("thread.deleted", {
    thread: makeThreadResponse({ id: "thr_a" }),
  });
  assert.deepEqual(errors, []);
  assert.equal(
    ((await harness.callRpc("notes_get", { threadId: "thr_a" })) as { body: string }).body,
    "",
  );
});

test("rejects bodies over the size cap", async () => {
  const harness = await load();
  await assert.rejects(
    harness.callRpc("notes_set", { threadId: "thr_a", body: "x".repeat(200_001), origin: "o" }),
  );
});
