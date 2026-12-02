import { ForbiddenError, NotFoundError } from "../utils/AppError.js";
import { Project } from "../models/Project.js";
import { Task } from "../models/Task.js";
import { Comment } from "../models/Comment.js";
import { Attachment } from "../models/Attachment.js";

export const requireSystemAdmin = (req, res, next) => {
  if (req.user && req.user.role === "SYSTEM_ADMIN") {
    return next();
  }
  next(new ForbiddenError("Action requires System Admin privileges."));
};

export const requireProjectCreationRole = (req, res, next) => {
  if (req.user && (req.user.role === "PROJECT_ADMIN" || req.user.role === "SYSTEM_ADMIN")) {
    return next();
  }
  next(new ForbiddenError("Only Project Administrators and System Administrators can create projects."));
};

export const requireProjectAdmin = (paramKey = "projectId") => {
  return async (req, res, next) => {
    try {
      if (req.user.role === "SYSTEM_ADMIN") return next();

      const projectId = req.params[paramKey] || req.body.projectId;
      if (!projectId) {
        return next(new ForbiddenError("Project ID is required to verify permissions."));
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return next(new NotFoundError("Project not found."));
      }

      const isOwner = project.ownerId.toString() === req.user._id.toString();
      const member = project.members.find(
        (m) => m.userId.toString() === req.user._id.toString()
      );
      const isProjectAdmin = member && member.role === "ADMIN";

      if (isOwner || isProjectAdmin) {
        req.project = project;
        return next();
      }

      next(new ForbiddenError("Only project administrators or owners can perform this action."));
    } catch (error) {
      next(error);
    }
  };
};

export const requireProjectMember = (paramKey = "projectId") => {
  return async (req, res, next) => {
    try {
      if (req.user.role === "SYSTEM_ADMIN") return next();

      const projectId = req.params[paramKey] || req.body.projectId;
      if (!projectId) {
        return next(new ForbiddenError("Project ID is required."));
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return next(new NotFoundError("Project not found."));
      }

      const isOwner = project.ownerId.toString() === req.user._id.toString();
      const isMember = project.members.some(
        (m) => m.userId.toString() === req.user._id.toString()
      );

      if (isOwner || isMember) {
        req.project = project;
        return next();
      }

      next(new ForbiddenError("You must be a member of this project to access this resource."));
    } catch (error) {
      next(error);
    }
  };
};

export const requireTaskMember = (paramKey = "id") => {
  return async (req, res, next) => {
    try {
      if (req.user.role === "SYSTEM_ADMIN") return next();

      const taskId = req.params[paramKey] || req.body.taskId;
      if (!taskId) {
        return next(new ForbiddenError("Task ID is required."));
      }

      const task = await Task.findById(taskId);
      if (!task) {
        return next(new NotFoundError("Task not found."));
      }

      const project = await Project.findById(task.projectId);
      if (!project) {
        return next(new NotFoundError("Associated project not found."));
      }

      const isOwner = project.ownerId.toString() === req.user._id.toString();
      const isMember = project.members.some(
        (m) => m.userId.toString() === req.user._id.toString()
      );

      if (isOwner || isMember) {
        req.task = task;
        req.project = project;
        return next();
      }

      next(new ForbiddenError("You must be a member of this project to access this task."));
    } catch (error) {
      next(error);
    }
  };
};

export const requireCommentMember = (paramKey = "commentId") => {
  return async (req, res, next) => {
    try {
      if (req.user.role === "SYSTEM_ADMIN") return next();

      const commentId = req.params[paramKey];
      if (!commentId) {
        return next(new ForbiddenError("Comment ID is required."));
      }

      const comment = await Comment.findById(commentId);
      if (!comment) {
        return next(new NotFoundError("Comment not found."));
      }

      const task = await Task.findById(comment.taskId);
      if (!task) {
        return next(new NotFoundError("Associated task not found."));
      }

      const project = await Project.findById(task.projectId);
      if (!project) {
        return next(new NotFoundError("Associated project not found."));
      }

      const isOwner = project.ownerId.toString() === req.user._id.toString();
      const isMember = project.members.some(
        (m) => m.userId.toString() === req.user._id.toString()
      );

      if (isOwner || isMember) {
        req.comment = comment;
        req.task = task;
        req.project = project;
        return next();
      }

      next(new ForbiddenError("You must be a member of this project to access this comment."));
    } catch (error) {
      next(error);
    }
  };
};

export const requireAttachmentMember = (paramKey = "id") => {
  return async (req, res, next) => {
    try {
      if (req.user.role === "SYSTEM_ADMIN") return next();

      const attachmentId = req.params[paramKey];
      if (!attachmentId) {
        return next(new ForbiddenError("Attachment ID is required."));
      }

      const attachment = await Attachment.findById(attachmentId);
      if (!attachment) {
        return next(new NotFoundError("Attachment not found."));
      }

      const task = await Task.findById(attachment.taskId);
      if (!task) {
        return next(new NotFoundError("Associated task not found."));
      }

      const project = await Project.findById(task.projectId);
      if (!project) {
        return next(new NotFoundError("Associated project not found."));
      }

      const isOwner = project.ownerId.toString() === req.user._id.toString();
      const isMember = project.members.some(
        (m) => m.userId.toString() === req.user._id.toString()
      );

      if (isOwner || isMember) {
        req.attachment = attachment;
        req.task = task;
        req.project = project;
        return next();
      }

      next(new ForbiddenError("You must be a member of this project to access this attachment."));
    } catch (error) {
      next(error);
    }
  };
};
