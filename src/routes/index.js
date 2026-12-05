import { Router } from "express";
import authRoutes from "./auth.routes.js";
import dashboardRoutes from "./dashboard.routes.js";
import orderRoutes from "./order.routes.js";
import paymentRoutes from "./payment.routes.js";
import transactionRoutes from "./transaction.routes.js";
import serviceRoutes from "./service.routes.js";
import promoRoutes from "./promo.routes.js";
import notificationRoutes from "./notification.routes.js";
import profileRoutes from "./profile.routes.js";
import trackingRoutes from "./tracking.routes.js";
import infoRoutes from "./info.routes.js";
import chatbotRoutes from "./chatbot.routes.js";
import { successResponse, errorResponse } from "../utils/response.js";
import { db } from "../models/db.js";

const router = Router();

// Health check endpoint
router.get("/health", async (req, res) => {
  try {
    await db.healthCheck();
    return successResponse(
      res,
      {
        status: "healthy",
        database: "mysql_connected",
        timestamp: new Date().toISOString(),
        service: "SCA Smart Laundry API",
        uptime: process.uptime(),
      },
      "Server dan database MySQL aktif dan berjalan normal"
    );
  } catch (err) {
    return errorResponse(res, "Koneksi database terputus", 503);
  }
});

// API Documentation & Sitemap endpoint
router.get("/", (req, res) => {
  return successResponse(
    res,
    {
      name: "SCA Smart Laundry REST API",
      version: "1.1.0",
      endpoints: {
        health: "GET /api/health",
        auth: {
          login: "POST /api/auth/login",
          register: "POST /api/auth/register",
          me: "GET /api/auth/me",
          profile: "GET & PUT /api/auth/profile",
          notifications: "PUT /api/auth/notifications",
          logout: "POST /api/auth/logout",
        },
        dashboard: {
          stats: "GET /api/dashboard/stats",
          recentOrders: "GET /api/dashboard/recent-orders",
        },
        orders: {
          list: "GET /api/orders?search=&status=&month=&page=&limit=",
          active: "GET /api/orders/active",
          detail: "GET /api/orders/:id",
          create: "POST /api/orders",
          pay: "POST /api/orders/:id/pay",
          paymentStatus: "GET /api/orders/:id/payment",
          update: "PUT /api/orders/:id",
          updateStatus: "PATCH /api/orders/:id/status",
          delete: "DELETE /api/orders/:id",
        },
        payments: {
          charge: "POST /api/payments/charge",
          statusByOrder: "GET /api/payments/status/:orderId",
          webhook: "POST /api/payments/webhook",
          stats: "GET /api/payments/stats",
          list: "GET /api/payments?status=&search=&startDate=&endDate=",
          detail: "GET /api/payments/:id",
          create: "POST /api/payments",
          updateStatus: "PATCH /api/payments/:id/status",
          delete: "DELETE /api/payments/:id",
        },
        tracking: {
          live: "GET /api/tracking/:orderCode",
          updateLocation: "PUT /api/tracking/:orderCode/location",
        },
        services: {
          stats: "GET /api/services/stats",
          categories: "GET /api/services/categories",
          list: "GET /api/services?category=&activeOnly=",
          detail: "GET /api/services/:id",
          create: "POST /api/services",
          update: "PUT /api/services/:id",
          delete: "DELETE /api/services/:id",
        },
        promos: {
          stats: "GET /api/promos/stats",
          validate: "POST /api/promos/validate",
          claim: "POST /api/promos/claim",
          list: "GET /api/promos?activeOnly=",
          detail: "GET /api/promos/:id",
          create: "POST /api/promos",
          update: "PUT /api/promos/:id",
          delete: "DELETE /api/promos/:id",
        },
        info: {
          operationalHours: "GET /api/info/operational-hours",
          helpCenter: "GET /api/info/help-center",
        },
        chatbot: {
          message: "POST /api/chatbot/message",
          history: "GET /api/chatbot/history",
        },
        notifications: {
          list: "GET /api/notifications?status=&search=",
          send: "POST /api/notifications/send",
          delete: "DELETE /api/notifications/:id",
        },
        profile: {
          get: "GET /api/profile",
          update: "PUT /api/profile",
          changePassword: "PUT /api/profile/change-password",
        },
      },
    },
    "SCA Smart Laundry API v1.1.0 Ready"
  );
});

// Mount modules
router.use("/auth", authRoutes);
router.use("/users", authRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/orders", orderRoutes);
router.use("/payments", paymentRoutes);
router.use("/transactions", transactionRoutes);
router.use("/services", serviceRoutes);
router.use("/promos", promoRoutes);
router.use("/tracking", trackingRoutes);
router.use("/info", infoRoutes);
router.use("/chatbot", chatbotRoutes);
router.use("/notifications", notificationRoutes);
router.use("/profile", profileRoutes);
router.use("/", infoRoutes); // alias /api/operational-hours & /api/help-center

export default router;
