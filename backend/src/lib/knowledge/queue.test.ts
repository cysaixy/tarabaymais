import { test } from "node:test";
import assert from "node:assert/strict";
import {
  InProcessQueue,
  KnowledgeProcessingError,
  type JobHandler,
  type JobStore,
  type KnowledgeJob,
} from "./queue";

interface Row {
  id: string;
  status: "PENDING" | "PROCESSING" | "REVIEW" | "FAILED";
  attempts: number;
  error?: string;
}

/** In-memory stand-in for jobStore, with the same "only the owner may write" rule. */
function fakeStore(rows: Row[]) {
  const owned = (job: KnowledgeJob) =>
    rows.find(
      (r) => r.id === job.documentId && r.status === "PROCESSING" && r.attempts === job.attempt,
    );
  const store: JobStore = {
    async claimNext() {
      const row = rows.find((r) => r.status === "PENDING");
      if (!row) return null;
      row.status = "PROCESSING";
      row.attempts++;
      return { documentId: row.id, attempt: row.attempts };
    },
    touch: async (job) => owned(job) !== undefined,
    async release(job) {
      const row = owned(job);
      if (row) row.status = "PENDING";
    },
    async fail(job, message) {
      const row = owned(job);
      if (row) Object.assign(row, { status: "FAILED", error: message });
    },
    recoverStuck: async () => undefined,
  };
  return store;
}

const pending = (id: string): Row => ({ id, status: "PENDING", attempts: 0 });

async function until(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 2000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting");
    await new Promise((r) => setTimeout(r, 2));
  }
}

async function withQueue(
  rows: Row[],
  handler: JobHandler,
  body: (queue: InProcessQueue) => Promise<void>,
  timing = {},
  store = fakeStore(rows),
) {
  const queue = new InProcessQueue(store, handler, timing);
  try {
    await body(queue);
  } finally {
    await queue.stop();
  }
}

test("processes leftover and new documents in order, one at a time", async () => {
  const rows = [pending("a"), pending("b")];
  const order: string[] = [];
  let active = 0;
  await withQueue(
    rows,
    async (job) => {
      assert.equal(++active, 1);
      await job.setStage("EXTRACTING");
      await new Promise((r) => setTimeout(r, 5));
      order.push(job.documentId);
      rows.find((r) => r.id === job.documentId)!.status = "REVIEW";
      active--;
    },
    async (queue) => {
      queue.start();
      rows.push(pending("c"));
      await queue.enqueue("c");
      await until(() => order.length === 3);
      rows.push(pending("d"));
      await queue.enqueue("d");
      await until(() => order.length === 4);
    },
  );
  assert.deepEqual(order, ["a", "b", "c", "d"]);
});

test("failures are saved, internal details are not shown, and the queue goes on", async () => {
  const rows = [pending("known"), pending("unexpected"), pending("ok")];
  await withQueue(
    rows,
    async (job) => {
      if (job.documentId === "known") throw new KnowledgeProcessingError("Sira ang dokumento.");
      if (job.documentId === "unexpected") throw new Error("postgres://user:secret@host");
      rows[2]!.status = "REVIEW";
    },
    async (queue) => {
      queue.start();
      await until(() => rows[2]!.status === "REVIEW");
    },
  );
  assert.equal(rows[0]!.error, "Sira ang dokumento.");
  assert.equal(rows[1]!.status, "FAILED");
  assert.doesNotMatch(rows[1]!.error!, /secret/);
});

test("stopping puts the unfinished document back in the queue", async () => {
  const rows = [pending("a")];
  const started: AbortSignal[] = [];
  await withQueue(
    rows,
    (job) => {
      started.push(job.signal);
      return new Promise(() => undefined);
    },
    async (queue) => {
      queue.start();
      await until(() => started.length === 1);
      await queue.stop();
    },
  );
  assert.equal(started[0]!.aborted, true);
  assert.equal(rows[0]!.status, "PENDING");
  assert.equal(rows[0]!.error, undefined);
});

test("a deleted document stops its run without an error", async () => {
  const rows = [pending("a")];
  let reached = false;
  let finished = false;
  await withQueue(
    rows,
    async (job) => {
      rows.length = 0; // the officer deletes it
      try {
        await job.setStage("CLEANING");
        reached = true;
      } finally {
        finished = true;
      }
    },
    async (queue) => {
      queue.start();
      await until(() => finished);
    },
  );
  assert.equal(reached, false);
});

test("a hung step fails after the time limit and does not block the next document", async () => {
  const rows = [pending("hung"), pending("next")];
  await withQueue(
    rows,
    async (job) => {
      if (job.documentId === "hung") await new Promise(() => undefined);
      rows[1]!.status = "REVIEW";
    },
    async (queue) => {
      queue.start();
      await until(() => rows[1]!.status === "REVIEW");
    },
    { maxRunMs: 20 },
  );
  assert.equal(rows[0]!.status, "FAILED");
});

test("a database error is survived and retried", async () => {
  const rows = [pending("a")];
  const store = fakeStore(rows);
  let failures = 2;
  const recover = store.recoverStuck;
  store.recoverStuck = async () => {
    if (failures-- > 0) throw new Error("table does not exist");
    await recover();
  };
  await withQueue(
    rows,
    async () => {
      rows[0]!.status = "REVIEW";
    },
    async (queue) => {
      queue.start();
      await until(() => rows[0]!.status === "REVIEW");
    },
    { pollMs: 5 },
    store,
  );
});
