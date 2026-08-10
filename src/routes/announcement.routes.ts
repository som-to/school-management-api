import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import * as announcementController from "../controllers/announcement.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", announcementController.list);
router.get("/:id", announcementController.get);
router.post("/", announcementController.create);
router.put("/:id", announcementController.update);
router.patch("/:id/publish", announcementController.publish);
router.delete("/:id", announcementController.remove);

export default router;
