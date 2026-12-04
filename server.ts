// bb-plugin-thread-notes — backend.
//
// One markdown note per thread, stored in bb.storage.kv under
// `notes:<threadId>`. The frontend reads and writes it over RPC; every write
// publishes a realtime signal so another open window adopts the new text.
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

/** kv values are capped at 256 KB; leave headroom for the JSON envelope. */
const MAX_BODY_CHARS = 200_000;

const threadIdSchema = z.string().trim().min(1).max(200);

const notesSchema = z.object({
  body: z.string(),
  updatedAt: z.string().nullable(),
});
export type Notes = z.infer<typeof notesSchema>;

export const rpcContract = defineRpcContract({
  notes_get: {
    input: z.object({ threadId: threadIdSchema }),
    output: notesSchema,
  },
  notes_set: {
    input: z.object({
      threadId: threadIdSchema,
      body: z.string().max(MAX_BODY_CHARS),
      /** Random per-editor id, echoed in the realtime signal. */
      origin: z.string().max(64),
    }),
    output: z.object({ updatedAt: z.string() }),
  },
});

/** Realtime channel app.tsx listens on. */
export const NOTES_CHANGED = "notes-changed";
export interface NotesChanged {
  threadId: string;
  origin: string;
  updatedAt: string;
}

const storedSchema = z.object({ body: z.string(), updatedAt: z.string() });

export default async function plugin(bb: BbPluginApi) {
  const key = (threadId: string) => `notes:${threadId}`;

  bb.rpc.register(rpcContract, {
    notes_get: async ({ threadId }) => {
      const parsed = storedSchema.safeParse(await bb.storage.kv.get(key(threadId)));
      return parsed.success ? parsed.data : { body: "", updatedAt: null };
    },
    notes_set: async ({ threadId, body, origin }) => {
      const updatedAt = new Date().toISOString();
      if (body.trim() === "") {
        await bb.storage.kv.delete(key(threadId));
      } else {
        await bb.storage.kv.set(key(threadId), { body, updatedAt });
      }
      const signal: NotesChanged = { threadId, origin, updatedAt };
      bb.realtime.publish(NOTES_CHANGED, signal);
      return { updatedAt };
    },
  });

  // Deleting a thread deletes its notes. Archiving keeps it.
  bb.events.on("thread.deleted", async ({ thread }) => {
    await bb.storage.kv.delete(key(thread.id));
  });
}
