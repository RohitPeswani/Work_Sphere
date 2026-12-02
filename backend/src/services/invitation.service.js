import { ProjectInvitation } from "../models/ProjectInvitation.js";
import { Project } from "../models/Project.js";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../utils/AppError.js";
import { domainEvents } from "../utils/eventEmitter.js";

const VALID_PROJECT_ROLES = ["ADMIN", "MEMBER"];

const populateInvitation = (query) =>
  query
    .populate("projectId", "name description status")
    .populate("invitedUserId", "name email")
    .populate("invitedBy", "name email");

const expireStaleInvitations = async (filter) => {
  const now = new Date();
  const expired = await ProjectInvitation.find({
    ...filter,
    status: "PENDING",
    expiresAt: { $lte: now }
  });
  if (expired.length > 0) {
    const ids = expired.map((i) => i._id);
    await ProjectInvitation.updateMany(
      { _id: { $in: ids } },
      { $set: { status: "EXPIRED", respondedAt: now } }
    );
    await Notification.updateMany(
      { "metadata.invitationId": { $in: ids }, type: "PROJECT_INVITATION_RECEIVED" },
      { $set: { isRead: true, "metadata.invitationStatus": "EXPIRED" } }
    );
  }
};

export const createInvitation = async (projectId, { userId, email, role = "MEMBER" }, inviter) => {
  if (!VALID_PROJECT_ROLES.includes(role)) {
    throw new BadRequestError("Proposed role must be either ADMIN or MEMBER.");
  }

  let invitedUser;
  if (userId) {
    invitedUser = await User.findById(userId);
  } else if (email) {
    invitedUser = await User.findOne({ email: email.toLowerCase().trim() });
  }

  if (!invitedUser || invitedUser.status === "disabled") {
    throw new NotFoundError("Valid active user required.");
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  const isAlreadyMember =
    project.ownerId.toString() === invitedUser._id.toString() ||
    project.members.some((m) => m.userId.toString() === invitedUser._id.toString());

  if (isAlreadyMember) {
    throw new BadRequestError("User is already a member of this project.");
  }

  // Expire any stale invitations before checking for duplicates
  await expireStaleInvitations({ projectId, invitedUserId: invitedUser._id });

  const existingPending = await ProjectInvitation.findOne({
    projectId,
    invitedUserId: invitedUser._id,
    status: "PENDING"
  });
  if (existingPending) {
    throw new ConflictError("A pending invitation already exists for this user.");
  }

  const invitation = await ProjectInvitation.create({
    projectId,
    invitedUserId: invitedUser._id,
    invitedBy: inviter._id,
    proposedRole: role,
    status: "PENDING"
  });

  domainEvents.emit("projectInvitation.created", {
    invitation,
    project,
    inviter,
    invitedUser
  });

  return populateInvitation(ProjectInvitation.findById(invitation._id));
};

export const getProjectInvitations = async (projectId) => {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  await expireStaleInvitations({ projectId });

  return populateInvitation(
    ProjectInvitation.find({ projectId }).sort({ createdAt: -1 })
  );
};

export const getUserInvitations = async (userId) => {
  await expireStaleInvitations({ invitedUserId: userId });

  return populateInvitation(
    ProjectInvitation.find({ invitedUserId: userId }).sort({ createdAt: -1 })
  );
};

export const respondToInvitation = async (invitationId, action, currentUser) => {
  if (!["ACCEPT", "REJECT"].includes(action)) {
    throw new BadRequestError("Action must be either ACCEPT or REJECT.");
  }

  const existing = await ProjectInvitation.findById(invitationId);
  if (!existing) {
    throw new NotFoundError("Project invitation not found.");
  }

  if (existing.invitedUserId.toString() !== currentUser._id.toString()) {
    throw new ForbiddenError("You are only authorized to respond to your own invitations.");
  }

  if (existing.status === "PENDING" && existing.expiresAt && existing.expiresAt <= new Date()) {
    await ProjectInvitation.findOneAndUpdate(
      { _id: invitationId, status: "PENDING" },
      { status: "EXPIRED", respondedAt: new Date() }
    );
    await Notification.updateMany(
      { "metadata.invitationId": existing._id, type: "PROJECT_INVITATION_RECEIVED" },
      { $set: { isRead: true, "metadata.invitationStatus": "EXPIRED" } }
    );
    throw new BadRequestError("This project invitation has expired.");
  }

  if (existing.status !== "PENDING") {
    throw new BadRequestError(
      `This invitation has already been ${existing.status.toLowerCase()}.`
    );
  }

  const project = await Project.findById(existing.projectId);
  if (!project) {
    throw new NotFoundError("Associated project not found.");
  }

  const nextStatus = action === "ACCEPT" ? "ACCEPTED" : "REJECTED";
  const updated = await ProjectInvitation.findOneAndUpdate(
    { _id: invitationId, status: "PENDING" },
    { status: nextStatus, respondedAt: new Date() },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError("This invitation has already been processed.");
  }

  if (action === "ACCEPT") {
    const alreadyInProject =
      project.ownerId.toString() === currentUser._id.toString() ||
      project.members.some((m) => m.userId.toString() === currentUser._id.toString());

    if (!alreadyInProject) {
      project.members.push({
        userId: currentUser._id,
        role: updated.proposedRole,
        joinedAt: new Date()
      });
      await project.save();
    }
  }

  await Notification.updateMany(
    { "metadata.invitationId": updated._id, type: "PROJECT_INVITATION_RECEIVED" },
    { $set: { isRead: true, "metadata.invitationStatus": nextStatus } }
  );

  domainEvents.emit("projectInvitation.responded", {
    invitation: updated,
    project,
    invitedUser: currentUser,
    action
  });

  return populateInvitation(ProjectInvitation.findById(updated._id));
};

export const cancelInvitation = async (invitationId, currentUser) => {
  const existing = await ProjectInvitation.findById(invitationId);
  if (!existing) {
    throw new NotFoundError("Project invitation not found.");
  }

  const project = await Project.findById(existing.projectId);
  if (!project) {
    throw new NotFoundError("Associated project not found.");
  }

  const isInviter = existing.invitedBy.toString() === currentUser._id.toString();
  const isOwner = project.ownerId.toString() === currentUser._id.toString();
  const isSystemAdmin = currentUser.role === "SYSTEM_ADMIN";
  const isProjectAdmin = project.members.some(
    (m) => m.userId.toString() === currentUser._id.toString() && m.role === "ADMIN"
  );

  if (!isInviter && !isOwner && !isSystemAdmin && !isProjectAdmin) {
    throw new ForbiddenError("Only project administrators can cancel this invitation.");
  }

  if (existing.status !== "PENDING") {
    throw new BadRequestError("Only pending invitations can be cancelled.");
  }

  const updated = await ProjectInvitation.findOneAndUpdate(
    { _id: invitationId, status: "PENDING" },
    { status: "CANCELLED", respondedAt: new Date() },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError("This invitation has already been processed.");
  }

  await Notification.updateMany(
    { "metadata.invitationId": updated._id, type: "PROJECT_INVITATION_RECEIVED" },
    { $set: { isRead: true, "metadata.invitationStatus": "CANCELLED" } }
  );

  domainEvents.emit("projectInvitation.cancelled", {
    invitation: updated,
    project,
    cancelledBy: currentUser
  });

  return populateInvitation(ProjectInvitation.findById(updated._id));
};

