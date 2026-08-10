import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import * as gradeController from "../controllers/grade.controller.js";

const router = Router();

router.use(authenticate);

router.post("/", gradeController.add);
router.get("/student/:studentId", gradeController.studentGrades);
router.get("/exam/:examType", gradeController.examGrades);
router.get("/gpa/:studentId", gradeController.gpa);
router.put("/:id", gradeController.update);
router.delete("/:id", gradeController.remove);

export default router;
