import { Router } from "express";
import {
  getNotifications,
  sendNotification,
  deleteNotification,
} from "../controllers/notification.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", authenticate, requireAdmin, getNotifications);
router.post("/send", authenticate, requireAdmin, sendNotification);
router.post("/", authenticate, requireAdmin, sendNotification);
router.delete("/:id", authenticate, requireAdmin, deleteNotification);

export default router;
