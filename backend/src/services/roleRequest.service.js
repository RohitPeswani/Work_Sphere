import { RoleRequest } from "../models/RoleRequest.js";
import { Project } from "../models/Project.js";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../utils/AppError.js";
import { domainEvents } from "../utils/eventEmitter.js";

const VALID_PROJECT_ROLES = ["ADMIN", "MEMBER"];
const VALID_GLOBAL_ROLES = ["REGULAR_USER", "PROJECT_ADMIN", "SYSTEM_ADMIN"];

const populateRequest = (query) =>
  query
    .populate("projectId", "name status")
    .populate("targetUserId", "name email")
    .populate("requestedBy", "name email");

export const createRoleRequest = async (projectId, { targetUserId, proposedRole }, requester) => {
  if (!targetUserId) {
    throw new BadRequestError("Target user ID is required.");
  }
  if (!VALID_PROJECT_ROLES.includes(proposedRole)) {
    throw new BadRequestError("Proposed role must be either ADMIN or MEMBER.");
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser || targetUser.status === "disabled") {
    throw new NotFoundError("Valid active target user required.");
  }

  if (project.ownerId.toString() === targetUserId.toString()) {
    throw new BadRequestError("The project owner's role cannot be changed.");
  }

  const existingMember = project.members.find(
    (m) => m.userId.toString() === targetUserId.toString()
  );
  if (!existingMember) {
    throw new BadRequestError("User must be an existing member of this project.");
  }

  if (existingMember.role === proposedRole) {
    throw new BadRequestError("User already holds the proposed role in this project.");
  }

  const existingPending = await RoleRequest.findOne({
    scope: "PROJECT",
    projectId,
    targetUserId,
    status: "PENDING"
  });
  if (existingPending) {
    throw new ConflictError("A pending role assignment request already exists for this member.");
  }

  const roleRequest = await RoleRequest.create({
    scope: "PROJECT",
    projectId,
    targetUserId,
    requestedBy: requester._id,
    currentRole: existingMember.role,
    proposedRole,
    status: "PENDING"
  });

  domainEvents.emit("roleRequest.created", {
    request: roleRequest,
    project,
    requester,
    targetUser
  });

  return populateRequest(RoleRequest.findById(roleRequest._id));
};

export const createGlobalRoleRequest = async ({ targetUserId, proposedRole }, requester) => {
  if (requester.role !== "SYSTEM_ADMIN") {
    throw new ForbiddenError("Only System Administrators can propose global role changes.");
  }
  if (!targetUserId) {
    throw new BadRequestError("Target user ID is required.");
  }
  if (!VALID_GLOBAL_ROLES.includes(proposedRole)) {
    throw new BadRequestError("Invalid global role specified.");
  }
  if (targetUserId.toString() === requester._id.toString()) {
    throw new BadRequestError("You cannot propose a global role change for your own account.");
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser || targetUser.status === "disabled") {
    throw new NotFoundError("Valid active target user required.");
  }

  if (targetUser.role === proposedRole) {
    throw new BadRequestError("User already holds the proposed global role.");
  }

  const existingPending = await RoleRequest.findOne({
    scope: "GLOBAL",
    targetUserId,
    status: "PENDING"
  });
  if (existingPending) {
    throw new ConflictError("A pending global role assignment request already exists for this user.");
  }

  const roleRequest = await RoleRequest.create({
    scope: "GLOBAL",
    projectId: null,
    targetUserId,
    requestedBy: requester._id,
    currentRole: targetUser.role,
    proposedRole,
    status: "PENDING"
  });

  domainEvents.emit("roleRequest.created", {
    request: roleRequest,
    project: null,
    requester,
    targetUser
  });

  return populateRequest(RoleRequest.findById(roleRequest._id));
};

export const getProjectRoleRequests = async (projectId) => {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  return populateRequest(
    RoleRequest.find({ scope: "PROJECT", projectId }).sort({ createdAt: -1 })
  );
};

export const getGlobalRoleRequests = async () => {
  return populateRequest(
    RoleRequest.find({ scope: "GLOBAL" }).sort({ createdAt: -1 })
  );
};

export const getUserRoleRequests = async (userId) => {
  return populateRequest(
    RoleRequest.find({ targetUserId: userId }).sort({ createdAt: -1 })
  );
};

export const respondToRoleRequest = async (requestId, action, currentUser) => {
  if (!["ACCEPT", "REJECT"].includes(action)) {
    throw new BadRequestError("Action must be either ACCEPT or REJECT.");
  }

  const existingRequest = await RoleRequest.findById(requestId);
  if (!existingRequest) {
    throw new NotFoundError("Role assignment request not found.");
  }

  if (existingRequest.targetUserId.toString() !== currentUser._id.toString()) {
    throw new ForbiddenError("You are only authorized to respond to your own role requests.");
  }

  if (existingRequest.status !== "PENDING") {
    throw new BadRequestError(
      `This role request has already been ${existingRequest.status.toLowerCase()}.`
    );
  }

  let project = null;
  let projectMember = null;

  if (existingRequest.scope === "PROJECT") {
    project = await Project.findById(existingRequest.projectId);
    if (!project) {
      throw new NotFoundError("Associated project not found.");
    }

    projectMember = project.members.find(
      (m) => m.userId.toString() === currentUser._id.toString()
    );
    if (!projectMember) {
      await RoleRequest.findOneAndUpdate(
        { _id: requestId, status: "PENDING" },
        { status: "CANCELLED", respondedAt: new Date() }
      );
      throw new BadRequestError(
        "You are no longer a member of this project. The request has been cancelled."
      );
    }
  }

  const nextStatus = action === "ACCEPT" ? "ACCEPTED" : "REJECTED";
  const updatedRequest = await RoleRequest.findOneAndUpdate(
    { _id: requestId, status: "PENDING" },
    { status: nextStatus, respondedAt: new Date() },
    { new: true }
  );

  if (!updatedRequest) {
    throw new ConflictError("This role request has already been processed.");
  }

  if (action === "ACCEPT") {
    if (existingRequest.scope === "GLOBAL") {
      await User.findByIdAndUpdate(currentUser._id, { role: updatedRequest.proposedRole });
    } else {
      projectMember.role = updatedRequest.proposedRole;
      await project.save();
    }
  }

  await Notification.updateMany(
    { "metadata.requestId": updatedRequest._id, type: "ROLE_REQUEST_RECEIVED" },
    { $set: { isRead: true, "metadata.requestStatus": nextStatus } }
  );

  domainEvents.emit("roleRequest.responded", {
    request: updatedRequest,
    project,
    targetUser: currentUser,
    action
  });

  return populateRequest(RoleRequest.findById(updatedRequest._id));
};

export const cancelRoleRequest = async (requestId, currentUser) => {
  const existingRequest = await RoleRequest.findById(requestId);
  if (!existingRequest) {
    throw new NotFoundError("Role assignment request not found.");
  }

  let project = null;
  const isRequester = existingRequest.requestedBy.toString() === currentUser._id.toString();
  const isSystemAdmin = currentUser.role === "SYSTEM_ADMIN";

  if (existingRequest.scope === "GLOBAL") {
    if (!isRequester && !isSystemAdmin) {
      throw new ForbiddenError(
        "Only a System Administrator can cancel a global role request."
      );
    }
  } else {
    project = await Project.findById(existingRequest.projectId);
    if (!project) {
      throw new NotFoundError("Associated project not found.");
    }

    const isOwner = project.ownerId.toString() === currentUser._id.toString();
    if (!isRequester && !isOwner && !isSystemAdmin) {
      throw new ForbiddenError(
        "Only the requesting administrator or project owner can cancel this request."
      );
    }
  }

  if (existingRequest.status !== "PENDING") {
    throw new BadRequestError("Only pending role requests can be cancelled.");
  }

  const updatedRequest = await RoleRequest.findOneAndUpdate(
    { _id: requestId, status: "PENDING" },
    { status: "CANCELLED", respondedAt: new Date() },
    { new: true }
  );

  if (!updatedRequest) {
    throw new ConflictError("This role request has already been processed.");
  }

  await Notification.updateMany(
    { "metadata.requestId": updatedRequest._id, type: "ROLE_REQUEST_RECEIVED" },
    { $set: { isRead: true, "metadata.requestStatus": "CANCELLED" } }
  );

  domainEvents.emit("roleRequest.cancelled", {
    request: updatedRequest,
    project,
    cancelledBy: currentUser
  });

  return populateRequest(RoleRequest.findById(updatedRequest._id));
};
