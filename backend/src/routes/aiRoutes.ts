import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate } from "../middlewares/authMiddleware";
import { authorize } from "../middlewares/rbacMiddleware";
import { upload } from "../middlewares/uploadMiddleware";
import { requireAi } from "../lib/features";
import {
  scanCropHealth,
  listScansForReview,
  reviewScan,
  getAiAccuracy,
} from "../controllers/aiController";
import {
  handleRagChat,
  getChatHistory,
  clearChatHistory,
} from "../controllers/ragController";
import {
  getChatAccuracy,
  listChatReviewQueue,
  reviewChatAnswer,
} from "../controllers/chatReviewController";

const router = Router();

// Every AI call needs a synchronized profile (not just a Firebase token),
// so quota can be counted per user.
router.use(authenticate);

const ALL_ROLES = [Role.FARMER, Role.TECHNICIAN, Role.OFFICER];
const STAFF = [Role.TECHNICIAN, Role.OFFICER];

// Leaf photo scan (daily per-user limit: AI_DAILY_SCAN_LIMIT)
router.post("/scan", authorize(ALL_ROLES), requireAi, upload.single("image"), scanCropHealth);

// Grounded RAG chat (daily per-user limit: AI_DAILY_CHAT_LIMIT)
router.post("/chat", authorize(ALL_ROLES), requireAi, handleRagChat);
router.get("/chat/history", authorize(ALL_ROLES), getChatHistory);

// Technician checks of Maisy's answers; everyone may see the resulting accuracy
router.get("/chat/accuracy", authorize(ALL_ROLES), getChatAccuracy);
router.get("/chat/review-queue", authorize(STAFF), listChatReviewQueue);
router.patch("/chat/:messageId/review", authorize(STAFF), reviewChatAnswer);
router.delete("/chat/history", authorize([Role.FARMER]), clearChatHistory);

// Technician feedback on AI diagnoses
router.get("/scans/review-queue", authorize(STAFF), listScansForReview);
router.get("/scans/accuracy", authorize(STAFF), getAiAccuracy);
router.patch("/scans/:scanId/review", authorize(STAFF), reviewScan);

export default router;
