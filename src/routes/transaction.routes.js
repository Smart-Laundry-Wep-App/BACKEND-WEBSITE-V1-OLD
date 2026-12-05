import { Router } from "express";
import { getTransactions, getTransactionChartData } from "../controllers/transaction.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/chart", authenticate, requireAdmin, getTransactionChartData);
router.get("/", authenticate, requireAdmin, getTransactions);

export default router;
