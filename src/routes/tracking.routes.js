import { Router } from "express";
import {
  getTrackingByOrderCode,
  updateDriverLocation,
} from "../controllers/tracking.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/:orderCode", authenticate, getTrackingByOrderCode);
router.put("/:orderCode/location", authenticate, requireAdmin, updateDriverLocation);

export default router;
