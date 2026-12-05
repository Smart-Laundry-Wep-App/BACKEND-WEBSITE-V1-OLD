import { Router } from "express";
import {
  getOrders,
  getActiveOrder,
  getOrderById,
  createOrder,
  updateOrder,
  updateOrderStatus,
  deleteOrder,
} from "../controllers/order.controller.js";
import { payOrder, getOrderPaymentStatus } from "../controllers/payment.controller.js";
import {
  validateCreateOrder,
  validateUpdateOrder,
} from "../middlewares/order.validator.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", authenticate, getOrders);
router.get("/active", authenticate, getActiveOrder);
router.get("/:id", authenticate, getOrderById);
router.post("/", authenticate, validateCreateOrder, createOrder);
router.post("/:id/pay", authenticate, payOrder);
router.get("/:id/payment", authenticate, getOrderPaymentStatus);
router.put("/:id", authenticate, requireAdmin, validateUpdateOrder, updateOrder);
router.patch("/:id/status", authenticate, requireAdmin, updateOrderStatus);
router.put("/:id/status", authenticate, requireAdmin, updateOrderStatus);
router.delete("/:id", authenticate, requireAdmin, deleteOrder);

export default router;
