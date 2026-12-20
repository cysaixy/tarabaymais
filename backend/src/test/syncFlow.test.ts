// Harness first: it isolates the environment before any app code loads.
import { db, makeUser, startTestApp, type TestApp } from "./harness";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Role } from "@prisma/client";
import { SYNC_SERVER_ERROR } from "../services/sync.service";

/**
 * POST /api/v1/sync: the offline queue a farmer's phone sends when it is back
 * online. Ana owns cycle-ana on a farm in Alcala; Ben owns cycle-ben.
 */
const CYCLE_OWNER: Record<string, string> = { "cycle-ana": "ana", "cycle-ben": "ben" };

let app: TestApp;

before(async () => {
  makeUser("ana", Role.FARMER);
  makeUser("ben", Role.FARMER);
  makeUser("tech-alcala", Role.TECHNICIAN, { municipality: "Alcala" });
  app = await startTestApp();
});
after(() => app.close());

beforeEach(() => {
  db.reset();
  db.on("cropCycle.findFirst", ({ where }: { where: { id: string; farm: { farmerId: string } } }) =>
    CYCLE_OWNER[where.id] === where.farm.farmerId ? { id: where.id } : null,
  );
  db.on("cropCycle.findUnique", () => ({ farm: { municipality: "Alcala" } }));
  db.on("user.findMany", () => [
    { id: "tech-alcala", role: Role.TECHNICIAN, municipality: "Alcala" },
  ]);
});

const sync = (as: string, actions: unknown[]) =>
  app.call("POST", "/api/v1/sync", { as, json: { actions } });

const observation = (clientRefId: string, payload: Record<string, unknown>) => ({
  clientRefId,
  actionType: "CREATE_OBSERVATION",
  payload: { cropCycleId: "cycle-ana", title: "Butas ang dahon", ...payload },
});

test("a malformed batch is refused with 400 and nothing is saved", async () => {
  assert.equal((await sync("ana", [])).status, 400);
  assert.equal((await sync("ana", [{ clientRefId: "1", actionType: "DELETE_FARM", payload: {} }])).status, 400);
  assert.equal(db.callsTo("observation.create").length, 0);
});

test("an offline observation and activity are saved to the farmer's own crop cycle", async () => {
  const res = await sync("ana", [
    observation("o1", { severity: "LOW" }),
    {
      clientRefId: "a1",
      actionType: "CREATE_CROP_ACTIVITY",
      payload: { cropCycleId: "cycle-ana", activityType: "FERTILIZER", costAmount: "350" },
      clientTimestamp: "2026-12-01T08:00:00.000Z",
    },
  ]);
  assert.equal(res.status, 200);
  assert.deepEqual(
    res.body.data.results.map((r: { status: string }) => r.status),
    ["SUCCESS", "SUCCESS"],
  );

  const [obs] = db.created("observation");
  assert.equal(obs?.farmerId, "ana");
  assert.equal(obs?.cropCycleId, "cycle-ana");
  assert.equal(obs?.severity, "LOW");

  const [activity] = db.created("cropActivity");
  assert.equal(activity?.cropCycleId, "cycle-ana");
  assert.equal(activity?.costAmount, 350);
  // With no performedAt, the time the farmer logged it offline is kept.
  assert.equal((activity?.performedAt as Date).toISOString(), "2026-12-01T08:00:00.000Z");
});

test("records aimed at another farmer's crop cycle are not saved", async () => {
  const res = await sync("ana", [
    observation("o1", { cropCycleId: "cycle-ben" }),
    { clientRefId: "a1", actionType: "CREATE_CROP_ACTIVITY", payload: { cropCycleId: "cycle-ben", activityType: "OTHER" } },
  ]);
  assert.deepEqual(
    res.body.data.results.map((r: { status: string }) => r.status),
    ["ORPHANED", "ORPHANED"],
  );
  assert.equal(db.created("observation").length, 0);
  assert.equal(db.created("cropActivity").length, 0);
});

test("a HIGH or CRITICAL offline observation opens an expert case and alerts the technician", async () => {
  await sync("ana", [observation("o1", { severity: "HIGH" }), observation("o2", { severity: "CRITICAL" })]);

  const cases = db.created("expertRequest");
  assert.equal(cases.length, 2);
  assert.ok(cases.every((c) => c.status === "SUBMITTED" && typeof c.observationId === "string"));

  const events = db.created("caseEvent");
  assert.equal(events.length, 2);
  assert.ok(events.every((e) => e.caseType === "EXPERT_REQUEST" && e.action === "CREATED" && e.actorId === "ana"));

  const alerts = db.created("notification");
  assert.equal(alerts.length, 2);
  assert.ok(alerts.every((n) => n.userId === "tech-alcala" && n.type === "EXPERT_DISPATCH"));
});

test("a LOW or MEDIUM offline observation does not open a case", async () => {
  await sync("ana", [observation("o1", { severity: "LOW" }), observation("o2", { severity: "MEDIUM" })]);
  assert.equal(db.created("observation").length, 2);
  assert.equal(db.created("expertRequest").length, 0);
});

test("one action that fails does not stop the rest of the batch", async () => {
  let first = true;
  db.on("observation.create", ({ data }: { data: Record<string, unknown> }) => {
    if (first) {
      first = false;
      throw new Error("database hiccup");
    }
    return { id: "obs-ok", ...data };
  });
  const res = await sync("ana", [observation("o1", {}), observation("o2", {})]);
  assert.deepEqual(
    res.body.data.results.map((r: { status: string }) => r.status),
    ["FAILED", "SUCCESS"],
  );
  assert.equal(res.body.data.failed, 1);
});

// The Sync Queue screen shows this message to the farmer ("Dahilan: ..."), so an
// unexpected error must not reach them as raw database text with server paths.
test("an unexpected error reaches the phone as a short Filipino message", async () => {
  db.on("observation.create", () => {
    throw new Error("Invalid `prisma.observation.create()` invocation in C:\\server\\dist\\sync.service.js:59:80");
  });
  const res = await sync("ana", [observation("o1", {})]);
  const [result] = res.body.data.results;
  assert.equal(result.status, "FAILED");
  assert.equal(result.error, SYNC_SERVER_ERROR);
  assert.doesNotMatch(JSON.stringify(res.body), /prisma|sync\.service|\\server/i);
});

/** Saves observations in memory so a repeated sync can find the first copy. */
function rememberObservations(): void {
  const saved: Record<string, unknown>[] = [];
  db.on("observation.create", ({ data }: { data: Record<string, unknown> }) => {
    const row = { id: `obs-${saved.length + 1}`, ...data };
    saved.push(row);
    return row;
  });
  db.on("observation.findFirst", ({ where }: { where: { idempotencyKey?: string; farmerId: string } }) =>
    saved.find((o) => o.idempotencyKey === where.idempotencyKey && o.farmerId === where.farmerId) ?? null,
  );
}

test("resending a batch with the same idempotency key in the payload saves it once", async () => {
  rememberObservations();
  const batch = [observation("o1", { severity: "HIGH", idempotencyKey: "idem-1" })];
  const first = await sync("ana", batch);
  const again = await sync("ana", batch);

  assert.equal(db.created("observation").length, 1);
  assert.equal(db.created("expertRequest").length, 1);
  assert.equal(again.body.data.results[0].serverId, first.body.data.results[0].serverId);
});

// Bug B1: the app puts idempotencyKey on the action, not in the payload.
test("resending a batch the way the app queues it (key on the action) saves it once", async () => {
  rememberObservations();
  const batch = [{ ...observation("o1", { severity: "HIGH" }), idempotencyKey: "idem-2" }];
  const first = await sync("ana", batch);
  const again = await sync("ana", batch);

  assert.equal(db.created("observation").length, 1);
  assert.equal(db.created("observation")[0]!.idempotencyKey, "idem-2");
  assert.equal(db.created("expertRequest").length, 1);
  assert.equal(again.body.data.results[0].status, "SUCCESS");
  assert.equal(again.body.data.results[0].serverId, first.body.data.results[0].serverId);
});

test("the same key from another farmer does not return the first farmer's record", async () => {
  rememberObservations();
  await sync("ana", [{ ...observation("o1", {}), idempotencyKey: "idem-3" }]);
  const other = await sync("ben", [{ ...observation("o1", { cropCycleId: "cycle-ben" }), idempotencyKey: "idem-3" }]);

  // ben's lookup is scoped to ben, so it is treated as new (the DB's unique
  // index would then refuse it, and the app keeps it queued; keys are UUIDs).
  const lookup = db.callsTo("observation.findFirst").at(-1)!.args as { where: { farmerId: string } };
  assert.equal(lookup.where.farmerId, "ben");
  assert.notEqual(other.body.data.results[0].serverId, "obs-1");
});

// Bug B2: crop activities and damage reports had no retry key, so a resent
// batch saved them (and, for a damage report, its case and alert) twice.
const FARM_OWNER: Record<string, string> = { "farm-ana": "ana", "farm-ben": "ben" };

/** Saves activities and damage reports in memory so a resend can find them. */
function rememberActivitiesAndReports(): void {
  const activities: Record<string, unknown>[] = [];
  const reports: Record<string, unknown>[] = [];
  db.on("cropActivity.create", ({ data }: { data: Record<string, unknown> }) => {
    const row = { id: `act-${activities.length + 1}`, ...data };
    activities.push(row);
    return row;
  });
  db.on(
    "cropActivity.findFirst",
    ({ where }: { where: { idempotencyKey: string; cropCycle: { farm: { farmerId: string } } } }) =>
      activities.find(
        (a) =>
          a.idempotencyKey === where.idempotencyKey &&
          CYCLE_OWNER[a.cropCycleId as string] === where.cropCycle.farm.farmerId,
      ) ?? null,
  );
  db.on("farm.findFirst", ({ where }: { where: { id: string; farmerId: string } }) =>
    FARM_OWNER[where.id] === where.farmerId
      ? { id: where.id, farmerId: where.farmerId, name: "Bukid ni Ana", municipality: "Alcala" }
      : null,
  );
  db.on("disasterReport.create", ({ data }: { data: Record<string, unknown> }) => {
    const row = { id: `rep-${reports.length + 1}`, createdAt: new Date(), ...data };
    reports.push(row);
    return row;
  });
  db.on(
    "disasterReport.findFirst",
    ({ where }: { where: { idempotencyKey: string; farm: { farmerId: string } } }) =>
      reports.find(
        (r) => r.idempotencyKey === where.idempotencyKey && FARM_OWNER[r.farmId as string] === where.farm.farmerId,
      ) ?? null,
  );
}

const activity = (idempotencyKey: string, cropCycleId = "cycle-ana") => ({
  clientRefId: "a1",
  actionType: "CREATE_CROP_ACTIVITY",
  idempotencyKey,
  payload: { cropCycleId, activityType: "FERTILIZER", description: "Abono", costAmount: "350" },
});

const damageReport = (idempotencyKey: string, farmId = "farm-ana") => ({
  clientRefId: "d1",
  actionType: "CREATE_DISASTER_REPORT",
  idempotencyKey,
  payload: { farmId, disasterType: "TYPHOON", damagePercentage: 40 },
});

test("resending an offline activity with the same key saves it once (B2)", async () => {
  rememberActivitiesAndReports();
  const first = await sync("ana", [activity("idem-act-1")]);
  const again = await sync("ana", [activity("idem-act-1")]);

  assert.equal(db.created("cropActivity").length, 1);
  assert.equal(db.created("cropActivity")[0]!.idempotencyKey, "idem-act-1");
  assert.equal(again.body.data.results[0].status, "SUCCESS");
  assert.equal(again.body.data.results[0].serverId, first.body.data.results[0].serverId);
});

test("resending an offline damage report with the same key saves it and alerts once (B2)", async () => {
  rememberActivitiesAndReports();
  const first = await sync("ana", [damageReport("idem-rep-1")]);
  const again = await sync("ana", [damageReport("idem-rep-1")]);

  assert.equal(db.created("disasterReport").length, 1);
  assert.equal(db.created("disasterReport")[0]!.idempotencyKey, "idem-rep-1");
  assert.equal(db.created("notification").filter((n) => n.type === "DISASTER_REPORT").length, 1);
  assert.equal(again.body.data.results[0].status, "SUCCESS");
  assert.equal(again.body.data.results[0].serverId, first.body.data.results[0].serverId);
});

test("an activity or report without a key is still saved each time, as before", async () => {
  rememberActivitiesAndReports();
  const noKey = <T extends { idempotencyKey?: string }>(a: T) => ({ ...a, idempotencyKey: undefined });
  await sync("ana", [noKey(activity("x")), noKey(damageReport("x"))]);
  await sync("ana", [noKey(activity("x")), noKey(damageReport("x"))]);
  assert.equal(db.created("cropActivity").length, 2);
  assert.equal(db.created("disasterReport").length, 2);
  assert.equal(db.callsTo("cropActivity.findFirst").length, 0);
});

test("another farmer's key is never matched to the first farmer's activity or report (B2)", async () => {
  rememberActivitiesAndReports();
  await sync("ana", [activity("idem-shared"), damageReport("idem-shared-r")]);
  await sync("ben", [activity("idem-shared", "cycle-ben"), damageReport("idem-shared-r", "farm-ben")]);

  const actLookup = db.callsTo("cropActivity.findFirst").at(-1)!.args as {
    where: { cropCycle: { farm: { farmerId: string } } };
  };
  const repLookup = db.callsTo("disasterReport.findFirst").at(-1)!.args as {
    where: { farm: { farmerId: string } };
  };
  assert.equal(actLookup.where.cropCycle.farm.farmerId, "ben");
  assert.equal(repLookup.where.farm.farmerId, "ben");
});

// L11: the online endpoints save a missing description as "" (the column is
// required); /sync now does the same for older clients that leave it out.
test("an offline observation or activity with no description is saved with an empty one", async () => {
  const res = await sync("ana", [
    observation("o1", {}),
    { clientRefId: "a1", actionType: "CREATE_CROP_ACTIVITY", payload: { cropCycleId: "cycle-ana", activityType: "OTHER" } },
  ]);
  assert.equal(res.status, 200);
  assert.equal(db.created("observation")[0]?.description, "");
  assert.equal(db.created("cropActivity")[0]?.description, "");
});
