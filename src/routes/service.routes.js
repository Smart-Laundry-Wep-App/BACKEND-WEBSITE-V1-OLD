import { Router } from "express";
import {
  getServices,
  getServiceStats,
  getServiceById,
  createService,
  updateService,
  deleteService,
  getCategories,
} from "../controllers/service.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/stats", authenticate, requireAdmin, getServiceStats);
router.get("/categories", getCategories);
router.get("/", getServices);
router.get("/:id", getServiceById);
router.post("/", authenticate, requireAdmin, createService);
router.put("/:id", authenticate, requireAdmin, updateService);
router.delete("/:id", authenticate, requireAdmin, deleteService);

export default router;
