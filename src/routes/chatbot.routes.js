import { Router } from "express";
import { handleChatMessage, getChatHistory } from "../controllers/chatbot.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/message", authenticate, handleChatMessage);
router.get("/history", authenticate, getChatHistory);

export default router;
