import { Router } from "express";
import { getOperationalHours, getHelpCenter } from "../controllers/info.controller.js";

const router = Router();

router.get("/operational-hours", getOperationalHours);
router.get("/help-center", getHelpCenter);

export default router;
