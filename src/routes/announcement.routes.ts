import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as announcementController from "../controllers/announcement.controller.js";

const router = Router();

router.use(authenticate);

const staffOnly = requireRole("admin", "teacher");

router.get("/", announcementController.list);
router.get("/:id", announcementController.get);
router.post("/", staffOnly, announcementController.create);
router.put("/:id", staffOnly, announcementController.update);
router.patch("/:id/publish", staffOnly, announcementController.publish);
router.delete("/:id", staffOnly, announcementController.remove);

export default router;
