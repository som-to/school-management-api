import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as studentController from "../controllers/student.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireRole("admin", "teacher"));

// Teachers can look, only admins can change.
const adminOnly = requireRole("admin");

router.get("/statistics", studentController.statistics);
router.get("/class/:classId", studentController.byClass);
router.get("/", studentController.list);
router.get("/:id", studentController.get);
router.post("/", adminOnly, studentController.create);
router.put("/:id", adminOnly, studentController.update);
router.delete("/:id", adminOnly, studentController.remove);

export default router;
