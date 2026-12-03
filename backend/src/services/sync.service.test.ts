import { test } from "node:test";
import assert from "node:assert/strict";
import type { SyncAction } from "./sync.service";

// A tiny in-memory database: "ana" owns farm-a and cycle-a, "ben" owns farm-b and cycle-b.
const owner: Record<string, string> = { "farm-a": "ana", "cycle-a": "ana", "farm-b": "ben", "cycle-b": "ben" };
const created: string[] = [];
const create = (kind: string) => async ({ data }: { data: Record<string, unknown> }) => {
  created.push(kind);
  return { id: `new-${kind}`, ...data };
};
(global as unknown as { prisma: unknown }).prisma = {
  farm: {
    findFirst: async ({ where }: { where: { id: string; farmerId: string } }) =>
      owner[where.id] === where.farmerId ? { id: where.id, name: "Bukid", barangay: "X", municipality: "Alcala" } : null,
  },
  cropCycle: {
    findFirst: async ({ where }: { where: { id: string; farm: { farmerId: string } } }) =>
      owner[where.id] === where.farm.farmerId ? { id: where.id } : null,
  },
  observation: { create: create("observation") },
  cropActivity: { create: create("activity") },
  disasterReport: { create: create("report") },
  user: {
    findMany: async () => {
      created.push("alert");
      return [];
    },
  },
};

const actions = (side: string): SyncAction[] => [
  { clientRefId: "1", actionType: "CREATE_OBSERVATION", payload: { cropCycleId: `cycle-${side}`, title: "t", severity: "LOW" } },
  { clientRefId: "2", actionType: "CREATE_CROP_ACTIVITY", payload: { cropCycleId: `cycle-${side}`, activityType: "OTHER" } },
  { clientRefId: "3", actionType: "CREATE_DISASTER_REPORT", payload: { farmId: `farm-${side}`, disasterType: "FLOOD", damagePercentage: 10 } },
];

test("offline records are saved to the farmer's own farm only", async () => {
  const { SyncService } = await import("./sync.service");

  const others = await SyncService.processBatch("ana", actions("b"));
  assert.deepEqual(others.results.map((r) => r.status), ["ORPHANED", "ORPHANED", "ORPHANED"]);
  assert.deepEqual(created, []); // nothing saved, nobody alerted

  const noId = await SyncService.processBatch("ana", [
    { clientRefId: "4", actionType: "CREATE_DISASTER_REPORT", payload: { disasterType: "FLOOD", damagePercentage: 10 } },
  ]);
  assert.equal(noId.results[0]?.status, "ORPHANED");

  const own = await SyncService.processBatch("ana", actions("a"));
  assert.deepEqual(own.results.map((r) => r.status), ["SUCCESS", "SUCCESS", "SUCCESS"]);
  assert.deepEqual(created, ["observation", "activity", "report", "alert"]);
});
