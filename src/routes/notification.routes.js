import { Router } from "express";
import {
  getNotifications,
  getMyNotifications,
  sendNotification,
  deleteNotification,
} from "../controllers/notification.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/my", authenticate, getMyNotifications);
router.get("/", authenticate, requireAdmin, getNotifications);
router.post("/send", authenticate, requireAdmin, sendNotification);
router.post("/", authenticate, requireAdmin, sendNotification);
router.delete("/:id", authenticate, requireAdmin, deleteNotification);

export default router;
