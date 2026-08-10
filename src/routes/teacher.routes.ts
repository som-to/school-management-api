import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import * as teacherController from "../controllers/teacher.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", teacherController.list);
router.get("/:id", teacherController.get);
router.post("/", teacherController.create);
router.put("/:id", teacherController.update);
router.delete("/:id", teacherController.remove);

export default router;
