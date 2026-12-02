import express from "express";
import * as roleRequestController from "../controllers/roleRequest.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireProjectAdmin, requireSystemAdmin } from "../middlewares/role.middleware.js";

const router = express.Router();

router.use(authenticate);

// Global role request management (System Admin)
router.post(
  "/users/role-requests",
  requireSystemAdmin,
  roleRequestController.createGlobalRoleRequest
);
router.get(
  "/users/role-requests",
  requireSystemAdmin,
  roleRequestController.getGlobalRoleRequests
);

// Project-scoped role request management (Admin)
router.post(
  "/projects/:projectId/role-requests",
  requireProjectAdmin("projectId"),
  roleRequestController.createRoleRequest
);
router.get(
  "/projects/:projectId/role-requests",
  requireProjectAdmin("projectId"),
  roleRequestController.getProjectRoleRequests
);

// User-scoped role request actions
router.get("/role-requests/me", roleRequestController.getMyRoleRequests);
router.patch("/role-requests/:requestId/accept", roleRequestController.acceptRoleRequest);
router.patch("/role-requests/:requestId/reject", roleRequestController.rejectRoleRequest);
router.patch("/role-requests/:requestId/cancel", roleRequestController.cancelRoleRequest);

export default router;

