import { Notification } from "../models/Notification.js";
import { NotFoundError } from "../utils/AppError.js";
import { domainEvents } from "../utils/eventEmitter.js";

export const createNotification = async ({ userId, type, message, metadata = {} }) => {
  return Notification.create({
    userId,
    type,
    message,
    metadata
  });
};

export const getUserNotifications = async (userId) => {
  return Notification.find({ userId })
    .sort({ createdAt: -1 })
    .limit(30);
};

export const markAsRead = async (notificationId, userId) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { isRead: true },
    { new: true }
  );
  if (!notification) {
    throw new NotFoundError("Notification not found.");
  }
  return notification;
};

export const markAllAsRead = async (userId) => {
  await Notification.updateMany({ userId, isRead: false }, { isRead: true });
  return { message: "All notifications marked as read." };
};

const formatRoleLabel = (role) => {
  switch (role) {
    case "ADMIN":
      return "Project Admin";
    case "MEMBER":
      return "Developer";
    case "REGULAR_USER":
      return "Regular User (Developer)";
    case "PROJECT_ADMIN":
      return "Project Admin (Manager)";
    case "SYSTEM_ADMIN":
      return "System Admin (Administrator)";
    default:
      return role;
  }
};

// Domain event listeners for notifications
domainEvents.on("task.assigned", async ({ taskId, taskTitle, assigneeId, assignedBy }) => {
  try {
    await createNotification({
      userId: assigneeId,
      type: "TASK_ASSIGNED",
      message: `You were assigned to task: "${taskTitle}"`,
      metadata: { taskId, assignedBy }
    });
  } catch (err) {
    console.error("[Notification] Failed to create assignment notification:", err);
  }
});

domainEvents.on("comment.created", async ({ comment, task, authorId }) => {
  try {
    // Notify task assignee if someone else comments
    if (task.assigneeId && task.assigneeId.toString() !== authorId.toString()) {
      await createNotification({
        userId: task.assigneeId,
        type: "TASK_COMMENT_ADDED",
        message: `New comment on task: "${task.title}"`,
        metadata: { taskId: task._id, commentId: comment._id }
      });
    }
  } catch (err) {
    console.error("[Notification] Failed to create comment notification:", err);
  }
});

domainEvents.on("roleRequest.created", async ({ request, project, requester, targetUser }) => {
  try {
    const isGlobal = request.scope === "GLOBAL";
    const scopeLabel = isGlobal ? "Global Account" : project.name;
    const message = isGlobal
      ? `${requester.name} proposed changing your global account role from ${formatRoleLabel(request.currentRole)} to ${formatRoleLabel(request.proposedRole)}.`
      : `${requester.name} proposed changing your role in "${project.name}" from ${formatRoleLabel(request.currentRole)} to ${formatRoleLabel(request.proposedRole)}.`;

    await createNotification({
      userId: targetUser._id,
      type: "ROLE_REQUEST_RECEIVED",
      message,
      metadata: {
        requestId: request._id,
        scope: request.scope || "PROJECT",
        projectId: project?._id || null,
        projectName: scopeLabel,
        currentRole: request.currentRole,
        proposedRole: request.proposedRole,
        requestedBy: requester._id,
        requestedByName: requester.name,
        requestStatus: "PENDING"
      }
    });
  } catch (err) {
    console.error("[Notification] Failed to create role request notification:", err);
  }
});

domainEvents.on("roleRequest.responded", async ({ request, project, targetUser, action }) => {
  try {
    const isAccepted = action === "ACCEPT";
    const isGlobal = request.scope === "GLOBAL";
    const scopeLabel = isGlobal ? "Global Account" : project.name;
    const message = isGlobal
      ? `${targetUser.name} ${isAccepted ? "accepted" : "rejected"} your proposal to change their global account role to ${formatRoleLabel(request.proposedRole)}.`
      : `${targetUser.name} ${isAccepted ? "accepted" : "rejected"} your proposal to change their role in "${project.name}" to ${formatRoleLabel(request.proposedRole)}.`;

    await createNotification({
      userId: request.requestedBy,
      type: isAccepted ? "ROLE_REQUEST_ACCEPTED" : "ROLE_REQUEST_REJECTED",
      message,
      metadata: {
        requestId: request._id,
        scope: request.scope || "PROJECT",
        projectId: project?._id || null,
        projectName: scopeLabel,
        currentRole: request.currentRole,
        proposedRole: request.proposedRole,
        targetUserId: targetUser._id,
        targetUserName: targetUser.name,
        requestStatus: request.status
      }
    });
  } catch (err) {
    console.error("[Notification] Failed to create role response notification:", err);
  }
});

domainEvents.on("roleRequest.cancelled", async ({ request, project, cancelledBy }) => {
  try {
    const isGlobal = request.scope === "GLOBAL";
    const scopeLabel = isGlobal ? "Global Account" : project.name;
    const message = isGlobal
      ? `${cancelledBy.name} cancelled the pending global account role proposal (${formatRoleLabel(request.proposedRole)}).`
      : `${cancelledBy.name} cancelled the pending role proposal (${formatRoleLabel(request.proposedRole)}) for "${project.name}".`;

    await createNotification({
      userId: request.targetUserId,
      type: "ROLE_REQUEST_CANCELLED",
      message,
      metadata: {
        requestId: request._id,
        scope: request.scope || "PROJECT",
        projectId: project?._id || null,
        projectName: scopeLabel,
        currentRole: request.currentRole,
        proposedRole: request.proposedRole,
        cancelledBy: cancelledBy._id,
        cancelledByName: cancelledBy.name,
        requestStatus: "CANCELLED"
      }
    });
  } catch (err) {
    console.error("[Notification] Failed to create role cancellation notification:", err);
  }
});

domainEvents.on("projectInvitation.created", async ({ invitation, project, inviter, invitedUser }) => {
  try {
    await createNotification({
      userId: invitedUser._id,
      type: "PROJECT_INVITATION_RECEIVED",
      message: `${inviter.name} invited you to join "${project.name}" as ${formatRoleLabel(invitation.proposedRole)}.`,
      metadata: {
        invitationId: invitation._id,
        projectId: project._id,
        projectName: project.name,
        projectDescription: project.description || "",
        proposedRole: invitation.proposedRole,
        invitedBy: inviter._id,
        invitedByName: inviter.name,
        invitationStatus: "PENDING",
        expiresAt: invitation.expiresAt
      }
    });
  } catch (err) {
    console.error("[Notification] Failed to create project invitation notification:", err);
  }
});

domainEvents.on("projectInvitation.responded", async ({ invitation, project, invitedUser, action }) => {
  try {
    const isAccepted = action === "ACCEPT";
    await createNotification({
      userId: invitation.invitedBy,
      type: isAccepted ? "PROJECT_INVITATION_ACCEPTED" : "PROJECT_INVITATION_REJECTED",
      message: `${invitedUser.name} ${isAccepted ? "accepted" : "rejected"} your invitation to join "${project.name}" as ${formatRoleLabel(invitation.proposedRole)}.`,
      metadata: {
        invitationId: invitation._id,
        projectId: project._id,
        projectName: project.name,
        proposedRole: invitation.proposedRole,
        invitedUserId: invitedUser._id,
        invitedUserName: invitedUser.name,
        invitationStatus: invitation.status
      }
    });
  } catch (err) {
    console.error("[Notification] Failed to create invitation response notification:", err);
  }
});

domainEvents.on("projectInvitation.cancelled", async ({ invitation, project, cancelledBy }) => {
  try {
    await createNotification({
      userId: invitation.invitedUserId,
      type: "PROJECT_INVITATION_CANCELLED",
      message: `${cancelledBy.name} cancelled your invitation to join "${project.name}".`,
      metadata: {
        invitationId: invitation._id,
        projectId: project._id,
        projectName: project.name,
        proposedRole: invitation.proposedRole,
        cancelledBy: cancelledBy._id,
        cancelledByName: cancelledBy.name,
        invitationStatus: "CANCELLED"
      }
    });
  } catch (err) {
    console.error("[Notification] Failed to create invitation cancellation notification:", err);
  }
});
