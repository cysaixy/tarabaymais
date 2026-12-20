import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate } from "../middlewares/authMiddleware";
import { authorize } from "../middlewares/rbacMiddleware";
import { uploadDocument } from "../middlewares/uploadMiddleware";
import { requireAi, requireStorage } from "../lib/features";
import {
  approveDocument,
  createDocument,
  deleteDocument,
  getDocument,
  listDocumentChunks,
  listDocuments,
  rejectDocument,
  reprocessDocument,
} from "../controllers/knowledgeController";

const router = Router();

// The knowledge base is shared by every farmer, so only officers (admins) manage it.
router.use(authenticate, authorize([Role.OFFICER]));

// Uploads and reprocessing need Supabase Storage and Gemini; deleting needs Storage.
router.post("/documents", requireStorage, requireAi, uploadDocument, createDocument);
router.get("/documents", listDocuments);
router.get("/documents/:id", getDocument);
router.delete("/documents/:id", requireStorage, deleteDocument);

router.get("/documents/:id/chunks", listDocumentChunks);
router.post("/documents/:id/approve", approveDocument);
router.post("/documents/:id/reject", rejectDocument);
router.post("/documents/:id/reprocess", requireStorage, requireAi, reprocessDocument);

export default router;
