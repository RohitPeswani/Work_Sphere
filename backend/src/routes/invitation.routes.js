import express from "express";
import * as invitationController from "../controllers/invitation.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireProjectAdmin } from "../middlewares/role.middleware.js";

const router = express.Router();

router.use(authenticate);

// Project-scoped invitation management (Admin / Project Admin)
router.post(
  "/projects/:projectId/invitations",
  requireProjectAdmin("projectId"),
  invitationController.createInvitation
);
router.get(
  "/projects/:projectId/invitations",
  requireProjectAdmin("projectId"),
  invitationController.getProjectInvitations
);

// User-scoped invitation actions
router.get("/invitations/me", invitationController.getMyInvitations);
router.patch("/invitations/:invitationId/accept", invitationController.acceptInvitation);
router.patch("/invitations/:invitationId/reject", invitationController.rejectInvitation);
router.patch("/invitations/:invitationId/cancel", invitationController.cancelInvitation);

export default router;

