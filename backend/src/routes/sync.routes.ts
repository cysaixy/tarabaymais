import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate } from "../middlewares/authMiddleware";
import { authorize } from "../middlewares/rbacMiddleware";
import { processBatchSync } from "../controllers/sync.controller";

const router = Router();

// Only farmers record work offline.
router.use(authenticate, authorize([Role.FARMER]));
router.post("/", processBatchSync);

export default router;
