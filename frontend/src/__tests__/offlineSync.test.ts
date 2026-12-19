/**
 * The farmer's offline queue (services/sync.service.ts): records saved while
 * offline, then sent when the phone is back online. IndexedDB and the API are
 * replaced with in-memory fakes.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncActionItem } from "../services/sync.service";

let queue: SyncActionItem[] = [];
vi.mock("../lib/offlineQueue", () => ({
  idbGetQueue: vi.fn(async () => [...queue]),
  idbAddItem: vi.fn(async (item: SyncActionItem) => {
    queue.push(item);
  }),
  idbClearQueue: vi.fn(async () => {
    queue = [];
  }),
  idbRemoveItems: vi.fn(async (ids: string[]) => {
    queue = queue.filter((item) => !ids.includes(item.clientRefId));
  }),
  notifyQueueUpdated: vi.fn(),
}));

const post = vi.fn();
vi.mock("../lib/api", () => ({ api: { post: (...args: unknown[]) => post(...args) } }));

const createObservation = vi.fn();
vi.mock("../services/observation.service", () => ({
  createObservation: (...args: unknown[]) => createObservation(...args),
}));
vi.mock("../services/farm.service", () => ({ createFarm: vi.fn() }));

const { queueOfflineAction, syncPendingOfflineActions } = await import("../services/sync.service");
const { notifyQueueUpdated } = await import("../lib/offlineQueue");

/** The server's answer to POST /sync, one status per action in order. */
const serverAnswers = (...statuses: string[]) =>
  post.mockImplementation(async (_url: string, body: { actions: SyncActionItem[] }) => ({
    data: {
      data: {
        results: body.actions.map((a, i) => ({ clientRefId: a.clientRefId, status: statuses[i] })),
      },
    },
  }));

const observation = (title: string) =>
  queueOfflineAction({
    actionType: "CREATE_OBSERVATION",
    payload: { cropCycleId: "cycle-ana", title, severity: "LOW" },
  });

beforeEach(() => {
  queue = [];
  post.mockReset();
  createObservation.mockReset();
  vi.mocked(notifyQueueUpdated).mockClear();
});

describe("saving while offline", () => {
  it("stores the record with its own id, time and idempotency key", async () => {
    const item = await observation("Butas ang dahon");

    expect(queue).toHaveLength(1);
    expect(item.clientRefId).toMatch(/^temp-/);
    expect(item.idempotencyKey).toMatch(/^idem-/);
    expect(Number.isNaN(Date.parse(item.clientTimestamp ?? ""))).toBe(false);
    expect(notifyQueueUpdated).toHaveBeenCalled();
  });

  it("gives every queued record a different idempotency key", async () => {
    const a = await observation("Una");
    const b = await observation("Pangalawa");
    expect(a.idempotencyKey).not.toBe(b.idempotencyKey);
    expect(a.clientRefId).not.toBe(b.clientRefId);
  });
});

describe("syncing when back online", () => {
  it("does nothing when the queue is empty", async () => {
    const result = await syncPendingOfflineActions();
    expect(result.total).toBe(0);
    expect(post).not.toHaveBeenCalled();
  });

  it("sends observations and activities to POST /sync in one batch", async () => {
    await observation("Butas ang dahon");
    await queueOfflineAction({
      actionType: "CREATE_CROP_ACTIVITY",
      payload: { cropCycleId: "cycle-ana", activityType: "FERTILIZER" },
    });
    serverAnswers("SUCCESS", "SUCCESS");

    const result = await syncPendingOfflineActions();

    expect(post).toHaveBeenCalledTimes(1);
    const [url, body] = post.mock.calls[0] as [string, { actions: SyncActionItem[] }];
    expect(url).toBe("/sync");
    expect(body.actions.map((a) => a.actionType)).toEqual(["CREATE_OBSERVATION", "CREATE_CROP_ACTIVITY"]);
    expect(result.processed).toBe(2);
    expect(queue).toHaveLength(0);
  });

  it("removes only what the server saved and keeps failures for the next try", async () => {
    await observation("Saved");
    await observation("Failed");
    serverAnswers("SUCCESS", "FAILED");

    const result = await syncPendingOfflineActions();

    expect(result.failed).toBe(1);
    expect(queue.map((i) => i.payload.title)).toEqual(["Failed"]);
  });

  it("keeps the whole queue when the connection drops during sync", async () => {
    await observation("Una");
    await observation("Pangalawa");
    post.mockRejectedValue(new Error("Network Error"));

    await expect(syncPendingOfflineActions()).rejects.toThrow("Network Error");
    expect(queue).toHaveLength(2);
  });

  it("uploads an offline photo observation on its own, with its idempotency key", async () => {
    const item = await queueOfflineAction({
      actionType: "CREATE_OBSERVATION",
      payload: {
        cropCycleId: "cycle-ana",
        title: "May litrato",
        severity: "HIGH",
        imageBase64: "data:image/jpeg;base64,/9j/2Q==",
        imageFileName: "dahon.jpg",
        imageMimeType: "image/jpeg",
      },
    });
    createObservation.mockResolvedValue({});

    const result = await syncPendingOfflineActions();

    expect(post).not.toHaveBeenCalled();
    expect(createObservation).toHaveBeenCalledTimes(1);
    const params = createObservation.mock.calls[0]![0] as {
      image: File;
      severity: string;
      idempotencyKey: string;
    };
    expect(params.image).toBeInstanceOf(File);
    expect(params.image.name).toBe("dahon.jpg");
    expect(params.severity).toBe("HIGH");
    expect(params.idempotencyKey).toBe(item.idempotencyKey);
    expect(result.processed).toBe(1);
    expect(queue).toHaveLength(0);
  });

  it("keeps a photo observation queued when its upload fails", async () => {
    await queueOfflineAction({
      actionType: "CREATE_OBSERVATION",
      payload: { cropCycleId: "cycle-ana", title: "May litrato", imageBase64: "data:image/jpeg;base64,/9j/2Q==" },
    });
    createObservation.mockRejectedValue(new Error("Upload failed"));

    const result = await syncPendingOfflineActions();

    expect(result.failed).toBe(1);
    expect(queue).toHaveLength(1);
  });
});
