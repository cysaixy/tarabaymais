import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate } from "../middlewares/authMiddleware";
import { authorize } from "../middlewares/rbacMiddleware";
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  listAnnouncements,
} from "../controllers/notificationController";

const router = Router();

router.use(authenticate, authorize([Role.FARMER, Role.TECHNICIAN, Role.OFFICER]));

router.get("/", listNotifications);
router.get("/announcements", listAnnouncements);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:id/read", markNotificationRead);

export default router;
