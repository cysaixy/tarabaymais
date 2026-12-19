// Harness first: it isolates the environment before any app code loads.
import { db, fakeGemini, makeUser, startTestApp, type TestApp } from "./harness";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Role } from "@prisma/client";

/**
 * The farmer's main safety path: photo scan (POST /ai/scan) → saved as an
 * observation (POST /observations/:cropCycleId) → a HIGH/CRITICAL one becomes
 * an expert case for the town's technician. Gemini is faked; nothing leaves
 * the machine.
 */
const CYCLE_OWNER: Record<string, string> = { "cycle-ana": "ana", "cycle-ben": "ben" };
const SCAN_OWNER: Record<string, string> = { "scan-ana": "ana", "scan-ben": "ben" };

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
  fakeGemini(null);
  db.on("cropCycle.findFirst", ({ where }: { where: { id: string; farm: { farmerId: string } } }) =>
    CYCLE_OWNER[where.id] === where.farm.farmerId ? { id: where.id } : null,
  );
  db.on("plantScan.findFirst", ({ where }: { where: { id: string; farmerId: string } }) =>
    SCAN_OWNER[where.id] === where.farmerId ? { id: where.id } : null,
  );
  db.on("cropCycle.findUnique", () => ({ farm: { municipality: "Alcala" } }));
  db.on("user.findMany", () => [
    { id: "tech-alcala", role: Role.TECHNICIAN, municipality: "Alcala" },
  ]);
});

/** A tiny JPEG-typed upload; the fake Gemini never looks at the bytes. */
function photo(): FormData {
  const form = new FormData();
  form.append("image", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }), "leaf.jpg");
  return form;
}

const diagnosis = (extra: Record<string, unknown>) =>
  JSON.stringify({
    isCornPlant: true,
    diseaseDetected: "Fall Armyworm",
    diseaseNameFil: "Harabas",
    severity: "HIGH",
    confidence: 0.86,
    description: "May butas at dumi ng uod sa dahon.",
    recommendedAction: "Suriin ang buong bukid at kumonsulta sa technician.",
    possibleLookalikes: [],
    ...extra,
  });

test("a scan that finds a problem is saved as FLAGGED with its severity", async () => {
  fakeGemini(() => diagnosis({}));
  const res = await app.call("POST", "/api/v1/ai/scan", { as: "ana", form: photo() });

  assert.equal(res.status, 200);
  assert.equal(typeof res.body.data.scanId, "string");
  assert.equal(res.body.data.diagnosis.diseaseDetected, "Fall Armyworm");

  const [scan] = db.created("plantScan");
  assert.equal(scan?.farmerId, "ana");
  assert.equal(scan?.verdict, "FLAGGED");
  assert.equal(scan?.severity, "HIGH");
});

test("a healthy scan is saved as HEALTHY with LOW severity", async () => {
  fakeGemini(() => diagnosis({ diseaseDetected: "None", severity: "LOW" }));
  const res = await app.call("POST", "/api/v1/ai/scan", { as: "ana", form: photo() });
  assert.equal(res.status, 200);
  const [scan] = db.created("plantScan");
  assert.equal(scan?.verdict, "HEALTHY");
  assert.equal(scan?.severity, "LOW");
});

test("a photo that is not a corn plant is answered but not saved", async () => {
  fakeGemini(() => diagnosis({ isCornPlant: false }));
  const res = await app.call("POST", "/api/v1/ai/scan", { as: "ana", form: photo() });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.diagnosis.isCornPlant, false);
  assert.equal(db.created("plantScan").length, 0);
});

test("a scan without a photo is refused with 400", async () => {
  const res = await app.call("POST", "/api/v1/ai/scan", { as: "ana", form: new FormData() });
  assert.equal(res.status, 400);
});

test("saving a HIGH scan as an observation links the scan and opens an expert case", async () => {
  const res = await app.call("POST", "/api/v1/observations/cycle-ana", {
    as: "ana",
    json: { title: "Harabas sa mais", severity: "HIGH", scanId: "scan-ana", aiDiagnosis: { diseaseDetected: "Fall Armyworm" } },
  });
  assert.equal(res.status, 201);

  const [obs] = db.created("observation");
  assert.equal(obs?.scanId, "scan-ana");
  assert.equal(obs?.farmerId, "ana");

  const [expertCase] = db.created("expertRequest");
  assert.equal(expertCase?.status, "SUBMITTED");
  assert.equal(expertCase?.observationId, res.body.data.observation.id);
  assert.ok(res.body.data.autoEscalatedCase, "the response tells the app a case was opened");

  const [event] = db.created("caseEvent");
  assert.equal(event?.action, "CREATED");
  assert.equal(event?.toStatus, "SUBMITTED");

  const [alert] = db.created("notification");
  assert.equal(alert?.userId, "tech-alcala");
  assert.equal(alert?.type, "EXPERT_DISPATCH");
});

test("a LOW or MEDIUM observation is saved without opening a case", async () => {
  for (const severity of ["LOW", "MEDIUM"]) {
    const res = await app.call("POST", "/api/v1/observations/cycle-ana", {
      as: "ana",
      json: { title: "Bahagyang dilaw", severity },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.autoEscalatedCase, null);
  }
  assert.equal(db.created("expertRequest").length, 0);
});

test("another farmer's scan is not linked to the observation", async () => {
  await app.call("POST", "/api/v1/observations/cycle-ana", {
    as: "ana",
    json: { title: "Harabas", severity: "LOW", scanId: "scan-ben" },
  });
  const [obs] = db.created("observation");
  assert.equal(obs?.scanId, undefined);
});

test("an observation on another farmer's crop cycle is refused with 404", async () => {
  const res = await app.call("POST", "/api/v1/observations/cycle-ben", {
    as: "ana",
    json: { title: "Harabas", severity: "CRITICAL" },
  });
  assert.equal(res.status, 404);
  assert.equal(db.created("observation").length, 0);
  assert.equal(db.created("expertRequest").length, 0);
});

test("an observation with a missing title or unknown severity is refused with 400", async () => {
  for (const body of [{ severity: "HIGH" }, { title: "x", severity: "SEVERE" }]) {
    const res = await app.call("POST", "/api/v1/observations/cycle-ana", { as: "ana", json: body });
    assert.equal(res.status, 400);
  }
  assert.equal(db.created("observation").length, 0);
});

// Bug B1: the offline queue sends idempotencyKey as a form field.
test("an offline photo observation sent twice with the same idempotency key is saved once", async () => {
  const saved: Record<string, unknown>[] = [];
  db.on("observation.create", ({ data }: { data: Record<string, unknown> }) => {
    const row = { id: `obs-${saved.length + 1}`, ...data };
    saved.push(row);
    return row;
  });
  db.on("expertRequest.create", ({ data }: { data: Record<string, unknown> }) => {
    const row = { id: "case-1", ...data };
    const obs = saved.find((o) => o.id === data.observationId);
    if (obs) obs.expertRequest = row;
    return row;
  });
  db.on("observation.findFirst", ({ where }: { where: { idempotencyKey: string; farmerId: string } }) => {
    const row = saved.find((o) => o.idempotencyKey === where.idempotencyKey && o.farmerId === where.farmerId);
    return row ? { expertRequest: null, ...row } : null;
  });

  const send = () => {
    const form = new FormData();
    form.append("title", "Harabas");
    form.append("severity", "HIGH");
    form.append("idempotencyKey", "idem-photo-1");
    return app.call("POST", "/api/v1/observations/cycle-ana", { as: "ana", form });
  };
  const first = await send();
  const again = await send();

  assert.equal(first.status, 201);
  assert.equal(again.status, 201);
  assert.equal(db.created("observation").length, 1);
  assert.equal(db.created("expertRequest").length, 1);
  assert.equal(db.created("notification").length, 1);
  assert.equal(again.body.data.observation.id, first.body.data.observation.id);
  assert.equal(again.body.data.autoEscalatedCase.id, first.body.data.autoEscalatedCase.id);
  assert.equal(again.body.data.observation.expertRequest, undefined);
});

test("an idempotency key longer than the database column is refused with 400", async () => {
  const res = await app.call("POST", "/api/v1/observations/cycle-ana", {
    as: "ana",
    json: { title: "x", severity: "LOW", idempotencyKey: "k".repeat(129) },
  });
  assert.equal(res.status, 400);
  assert.equal(db.created("observation").length, 0);
});
