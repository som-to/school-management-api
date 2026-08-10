import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import * as classController from "../controllers/class.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", classController.list);
router.get("/:id", classController.get);
router.post("/", classController.create);
router.put("/:id", classController.update);
router.delete("/:id", classController.remove);

export default router;
