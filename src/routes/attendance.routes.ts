import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as attendanceController from "../controllers/attendance.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireRole("admin", "teacher"));

router.post("/bulk", attendanceController.bulkMark);
router.post("/", attendanceController.markSingle);
router.get("/student/:studentId", attendanceController.studentHistory);
router.get("/class/:classId", attendanceController.classAttendance);
router.get("/summary/:studentId", attendanceController.summary);
router.get("/", attendanceController.history);

export default router;
