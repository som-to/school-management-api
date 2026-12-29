import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as classController from "../controllers/class.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireRole("admin", "teacher"));

// Teachers can look, only admins can change.
const adminOnly = requireRole("admin");

router.get("/", classController.list);
router.get("/:id", classController.get);
router.post("/", adminOnly, classController.create);
router.put("/:id", adminOnly, classController.update);
router.delete("/:id", adminOnly, classController.remove);

export default router;
