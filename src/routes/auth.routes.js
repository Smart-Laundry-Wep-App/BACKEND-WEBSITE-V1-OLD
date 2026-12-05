import { Router } from "express";
import {
  login,
  register,
  getMe,
  updateMyProfile,
  updateNotificationSettings,
  forgotPassword,
  socialLogin,
  logout,
} from "../controllers/auth.controller.js";
import { authenticate, optionalAuth } from "../middlewares/auth.middleware.js";
import { createRateLimiter } from "../middlewares/rateLimit.middleware.js";

const router = Router();
const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Terlalu banyak percobaan autentikasi. Silakan tunggu beberapa menit.",
});

router.post("/login", authRateLimiter, login);
router.post("/register", authRateLimiter, optionalAuth, register);
router.post("/forgot-password", authRateLimiter, forgotPassword);
router.post("/google", authRateLimiter, socialLogin);
router.post("/facebook", authRateLimiter, socialLogin);
router.get("/me", authenticate, getMe);
router.get("/profile", authenticate, getMe);
router.put("/profile", authenticate, updateMyProfile);
router.put("/notifications", authenticate, updateNotificationSettings);
router.post("/logout", logout);

export default router;
