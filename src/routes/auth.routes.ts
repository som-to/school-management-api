import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import * as authController from "../controllers/auth.controller.js";

const router = Router();

router.post("/login", authController.login);
router.post("/register", authController.register);
router.post("/logout", authController.logout);
router.post("/refresh-token", authController.refreshTokenHandler);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.post("/verify-email", authController.verifyEmail);

router.get("/profile", authenticate, authController.profile);
router.patch("/profile", authenticate, authController.updateProfile);
router.post("/change-password", authenticate, authController.changePassword);

export default router;
