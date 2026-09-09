import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as studentController from "../controllers/student.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireRole("admin", "teacher"));

router.get("/statistics", studentController.statistics);
router.get("/class/:classId", studentController.byClass);
router.get("/", studentController.list);
router.get("/:id", studentController.get);
router.post("/", studentController.create);
router.put("/:id", studentController.update);
router.delete("/:id", studentController.remove);

export default router;
