import { Router } from "express";
import { authenticate } from "../middlewares/authMiddleware";
import { authorize } from "../middlewares/rbacMiddleware";
import {
  getUnifiedCases,
  updateCaseStatus,
  createDisasterReport,
  resolveExpertCase,
  uploadDisasterPhotos,
  getCaseThread,
  postCaseMessage,
} from "../controllers/caseController";
import { upload } from "../middlewares/uploadMiddleware";
import { Role } from "@prisma/client";

const router = Router();

router.use(authenticate);

const ALL_ROLES = [Role.FARMER, Role.TECHNICIAN, Role.OFFICER];
const STAFF = [Role.TECHNICIAN, Role.OFFICER];

// Unified Case Tracker (farmers: own cases; staff: their municipality)
router.get("/pipeline", authorize(ALL_ROLES), getUnifiedCases);

router.patch("/pipeline/:caseId", authorize(STAFF), updateCaseStatus);

// Farmer submits disaster claim
router.post(
  "/disaster-report/:farmId",
  authorize([Role.FARMER]),
  createDisasterReport,
);

// Upload inspection / farmer-evidence photos (up to 3) for a disaster report
router.post(
  "/disaster-report/:caseId/photos",
  authorize(ALL_ROLES),
  upload.array("photos", 3),
  uploadDisasterPhotos,
);

// Technician/Officer resolves an expert request with diagnostic notes
router.patch(
  "/expert-requests/:caseId/resolve",
  authorize(STAFF),
  resolveExpertCase,
);

// Two-way conversation + audit history on one case
// :caseType is EXPERT_REQUEST or DISASTER_REPORT
router.get("/:caseType/:caseId/thread", authorize(ALL_ROLES), getCaseThread);
router.post("/:caseType/:caseId/messages", authorize(ALL_ROLES), postCaseMessage);

export default router;
