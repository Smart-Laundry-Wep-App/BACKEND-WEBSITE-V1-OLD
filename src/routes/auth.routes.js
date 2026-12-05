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

const router = Router();

router.post("/login", login);
router.post("/register", optionalAuth, register);
router.post("/forgot-password", forgotPassword);
router.post("/google", socialLogin);
router.post("/facebook", socialLogin);
router.get("/me", authenticate, getMe);
router.get("/profile", authenticate, getMe);
router.put("/profile", authenticate, updateMyProfile);
router.put("/notifications", authenticate, updateNotificationSettings);
router.post("/logout", logout);

export default router;
