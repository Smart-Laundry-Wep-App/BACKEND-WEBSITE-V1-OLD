import { Router } from "express";
import {
  getPromos,
  getPromoStats,
  getPromoById,
  createPromo,
  updatePromo,
  deletePromo,
  validatePromo,
  claimPromo,
} from "../controllers/promo.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/stats", authenticate, requireAdmin, getPromoStats);
router.post("/validate", validatePromo);
router.post("/claim", authenticate, claimPromo);
router.get("/", getPromos);
router.get("/:id", getPromoById);
router.post("/", authenticate, requireAdmin, createPromo);
router.put("/:id", authenticate, requireAdmin, updatePromo);
router.delete("/:id", authenticate, requireAdmin, deletePromo);

export default router;
