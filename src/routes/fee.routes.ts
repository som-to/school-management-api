import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as feeController from "../controllers/fee.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireRole("admin", "student", "parent"));

router.get("/overdue", feeController.overdue);
router.get("/summary", feeController.summary);
router.get("/student/:studentId", feeController.studentFees);
router.get("/", feeController.list);
router.get("/:id", feeController.get);
router.post("/", feeController.create);
router.post("/:feeId/pay", feeController.recordPayment);

export default router;
