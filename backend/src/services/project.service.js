import fs from "fs";
import { Project } from "../models/Project.js";
import { User } from "../models/User.js";
import { Task } from "../models/Task.js";
import { Comment } from "../models/Comment.js";
import { Attachment } from "../models/Attachment.js";
import { TaskHistory } from "../models/TaskHistory.js";
import { RoleRequest } from "../models/RoleRequest.js";
import { Notification } from "../models/Notification.js";
import { NotFoundError, BadRequestError, ForbiddenError } from "../utils/AppError.js";
import { domainEvents } from "../utils/eventEmitter.js";

export const createProject = async (projectData, userId, userRole) => {
  if (userRole !== "PROJECT_ADMIN" && userRole !== "SYSTEM_ADMIN") {
    throw new ForbiddenError("Only Project Administrators and System Administrators can create projects.");
  }

  const project = await Project.create({
    ...projectData,
    ownerId: userId,
    members: [
      {
        userId,
        role: "ADMIN",
        joinedAt: new Date()
      }
    ]
  });

  return project.populate("ownerId", "name email");
};

export const getProjectsForUser = async (userId, userRole) => {
  if (userRole === "SYSTEM_ADMIN") {
    return Project.find()
      .populate("ownerId", "name email")
      .populate("members.userId", "name email")
      .sort({ createdAt: -1 });
  }

  return Project.find({
    $or: [{ ownerId: userId }, { "members.userId": userId }]
  })
    .populate("ownerId", "name email")
    .populate("members.userId", "name email")
    .sort({ createdAt: -1 });
};

export const getProjectById = async (projectId) => {
  const project = await Project.findById(projectId)
    .populate("ownerId", "name email role")
    .populate("members.userId", "name email role status");

  if (!project) {
    throw new NotFoundError("Project not found.");
  }
  return project;
};

export const updateProject = async (projectId, updateData) => {
  const allowed = ["name", "description", "status", "startDate", "endDate"];
  const updates = {};
  for (const key of allowed) {
    if (updateData[key] !== undefined) updates[key] = updateData[key];
  }

  const project = await Project.findByIdAndUpdate(projectId, updates, {
    new: true,
    runValidators: true
  })
    .populate("ownerId", "name email")
    .populate("members.userId", "name email");

  if (!project) {
    throw new NotFoundError("Project not found.");
  }
  return project;
};

export const addProjectMember = async (projectId, { userId, email, role = "MEMBER" }) => {
  let user;
  if (userId) {
    user = await User.findById(userId);
  } else if (email) {
    user = await User.findOne({ email: email.toLowerCase().trim() });
  }

  if (!user || user.status === "disabled") {
    throw new NotFoundError("Valid active user required.");
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  const existingMember = project.members.find(
    (m) => m.userId.toString() === user._id.toString()
  );

  if (existingMember) {
    throw new BadRequestError(
      "User is already a member of this project. Please submit a role assignment request to change their role."
    );
  }

  project.members.push({ userId: user._id, role, joinedAt: new Date() });

  await project.save();

  domainEvents.emit("project.memberAdded", {
    projectId,
    userId: user._id,
    projectName: project.name
  });

  return getProjectById(projectId);
};

export const removeProjectMember = async (projectId, userId) => {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  if (project.ownerId.toString() === userId.toString()) {
    throw new BadRequestError("Project owner cannot be removed from project members.");
  }

  project.members = project.members.filter(
    (m) => m.userId.toString() !== userId.toString()
  );

  await project.save();

  // Cancel any pending role requests for the removed member
  const pendingRequests = await RoleRequest.find({
    projectId,
    targetUserId: userId,
    status: "PENDING"
  });
  if (pendingRequests.length > 0) {
    const requestIds = pendingRequests.map((r) => r._id);
    await RoleRequest.updateMany(
      { _id: { $in: requestIds } },
      { $set: { status: "CANCELLED", respondedAt: new Date() } }
    );
    await Notification.updateMany(
      { "metadata.requestId": { $in: requestIds }, type: "ROLE_REQUEST_RECEIVED" },
      { $set: { isRead: true, "metadata.requestStatus": "CANCELLED" } }
    );
  }

  return getProjectById(projectId);
};

export const deleteProject = async (projectId, userId, userRole) => {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  const isOwner = project.ownerId.toString() === userId.toString();
  const isSystemAdmin = userRole === "SYSTEM_ADMIN";

  if (!isOwner && !isSystemAdmin) {
    throw new ForbiddenError("Only the project owner or a system administrator can delete this project.");
  }

  // Find all tasks under this project
  const tasks = await Task.find({ projectId });
  const taskIds = tasks.map((t) => t._id);

  if (taskIds.length > 0) {
    // 1. Clean up physical attachment files from disk
    const attachments = await Attachment.find({ taskId: { $in: taskIds } });
    for (const att of attachments) {
      if (att.storagePath && fs.existsSync(att.storagePath)) {
        try {
          fs.unlinkSync(att.storagePath);
        } catch (err) {
          console.error("[ProjectDelete] Failed to delete disk attachment:", err);
        }
      }
    }
    await Attachment.deleteMany({ taskId: { $in: taskIds } });

    // 2. Clean up comments
    await Comment.deleteMany({ taskId: { $in: taskIds } });

    // 3. Clean up history entries
    await TaskHistory.deleteMany({ taskId: { $in: taskIds } });

    // 4. Delete tasks
    await Task.deleteMany({ projectId });
  }

  // 5. Clean up role requests and delete project document
  await RoleRequest.deleteMany({ projectId });
  await Project.findByIdAndDelete(projectId);

  return { message: "Project and all associated tasks, comments, and files deleted successfully." };
};
