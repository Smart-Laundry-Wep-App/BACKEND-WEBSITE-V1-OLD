import { Router } from "express";
import { getDashboardStats, getRecentOrders } from "../controllers/dashboard.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/stats", authenticate, requireAdmin, getDashboardStats);
router.get("/recent-orders", authenticate, requireAdmin, getRecentOrders);

export default router;
