import { Router } from "express";
import {
  getPayments,
  getPaymentStats,
  getPaymentById,
  createPayment,
  updatePaymentStatus,
  deletePayment,
  chargePayment,
  getOrderPaymentStatus,
  handleMidtransWebhook,
  renderMockCheckout,
  completeMockCheckout,
  renderMockFinish,
} from "../controllers/payment.controller.js";
import { authenticate, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

// Midtrans webhook & local sandbox checkout (publik untuk callback gateway / WebView)
router.post("/webhook", handleMidtransWebhook);
router.get("/mock-checkout/:paymentId", renderMockCheckout);
router.post("/mock-checkout/:paymentId/complete", completeMockCheckout);
router.get("/mock-checkout/:paymentId/finish", renderMockFinish);

// Mobile payment flow
router.post("/charge", authenticate, chargePayment);
router.get("/status/:orderId", authenticate, getOrderPaymentStatus);

// Admin payment management
router.get("/stats", authenticate, requireAdmin, getPaymentStats);
router.get("/", authenticate, requireAdmin, getPayments);
router.get("/:id", authenticate, requireAdmin, getPaymentById);
router.post("/", authenticate, requireAdmin, createPayment);
router.patch("/:id/status", authenticate, requireAdmin, updatePaymentStatus);
router.delete("/:id", authenticate, requireAdmin, deletePayment);

export default router;
