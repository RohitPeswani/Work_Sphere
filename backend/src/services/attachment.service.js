import fs from "fs";
import path from "path";
import { Attachment } from "../models/Attachment.js";
import { Task } from "../models/Task.js";
import { Project } from "../models/Project.js";
import { NotFoundError, ForbiddenError } from "../utils/AppError.js";

export const createAttachment = async (taskId, userId, file, userRole) => {
  const task = await Task.findById(taskId);
  if (!task) {
    if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new NotFoundError("Task not found.");
  }

  const project = await Project.findById(task.projectId);
  if (!project) {
    if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new NotFoundError("Associated project not found.");
  }

  const isMember =
    userRole === "SYSTEM_ADMIN" ||
    project.ownerId.toString() === userId.toString() ||
    project.members.some((m) => m.userId.toString() === userId.toString());

  if (!isMember) {
    if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new ForbiddenError("You must be a member of this project to attach files.");
  }

  const attachment = await Attachment.create({
    taskId,
    uploadedBy: userId,
    originalFileName: file.originalname,
    storedFileName: file.filename,
    contentType: file.mimetype,
    fileSize: file.size,
    storagePath: file.path
  });

  return Attachment.findById(attachment._id).populate("uploadedBy", "name email");
};

export const getAttachmentsByTask = async (taskId) => {
  return Attachment.find({ taskId })
    .populate("uploadedBy", "name email")
    .sort({ createdAt: -1 });
};

export const getAttachmentById = async (attachmentId) => {
  const attachment = await Attachment.findById(attachmentId);
  if (!attachment) {
    throw new NotFoundError("Attachment not found.");
  }
  return attachment;
};

export const deleteAttachment = async (attachmentId, userId, userRole) => {
  const attachment = await Attachment.findById(attachmentId);
  if (!attachment) {
    throw new NotFoundError("Attachment not found.");
  }

  const task = await Task.findById(attachment.taskId);
  let isProjectAdmin = false;
  if (task) {
    const project = await Project.findById(task.projectId);
    if (project) {
      isProjectAdmin =
        project.ownerId.toString() === userId.toString() ||
        project.members.some(
          (m) => m.userId.toString() === userId.toString() && m.role === "ADMIN"
        );
    }
  }

  const isUploader = attachment.uploadedBy.toString() === userId.toString();
  const isSystemAdmin = userRole === "SYSTEM_ADMIN";

  if (!isUploader && !isProjectAdmin && !isSystemAdmin) {
    throw new ForbiddenError("Not authorized to delete this attachment.");
  }

  if (fs.existsSync(attachment.storagePath)) {
    try {
      fs.unlinkSync(attachment.storagePath);
    } catch (err) {
      console.error("Failed to delete attachment file from disk:", err);
    }
  }

  await Attachment.findByIdAndDelete(attachmentId);
  return { message: "Attachment deleted successfully." };
};
