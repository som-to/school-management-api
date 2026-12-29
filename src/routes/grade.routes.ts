import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as gradeController from "../controllers/grade.controller.js";

const router = Router();

router.use(authenticate);

const staffOnly = requireRole("admin", "teacher");

router.post("/", staffOnly, gradeController.add);
router.get("/student/:studentId", gradeController.studentGrades);
router.get("/exam/:examType", staffOnly, gradeController.examGrades);
router.get("/gpa/:studentId", gradeController.gpa);
router.put("/:id", staffOnly, gradeController.update);
router.delete("/:id", staffOnly, gradeController.remove);

export default router;
