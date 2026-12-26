import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import * as feeController from "../controllers/fee.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireRole("admin", "student", "parent"));

const adminOnly = requireRole("admin");

router.get("/overdue", adminOnly, feeController.overdue);
router.get("/summary", adminOnly, feeController.summary);
router.get("/student/:studentId", feeController.studentFees);
router.get("/", feeController.list);
router.get("/:id", feeController.get);
router.post("/", adminOnly, feeController.create);
router.post("/:feeId/pay", adminOnly, feeController.recordPayment);

export default router;
