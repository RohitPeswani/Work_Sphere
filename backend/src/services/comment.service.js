import { Comment } from "../models/Comment.js";
import { Task } from "../models/Task.js";
import { Project } from "../models/Project.js";
import { NotFoundError, ForbiddenError, BadRequestError } from "../utils/AppError.js";
import { domainEvents } from "../utils/eventEmitter.js";

export const createComment = async (taskId, authorId, content, userRole) => {
  if (!content || !content.trim()) {
    throw new BadRequestError("Comment content cannot be empty.");
  }

  const task = await Task.findById(taskId);
  if (!task) {
    throw new NotFoundError("Task not found.");
  }

  const project = await Project.findById(task.projectId);
  if (!project) {
    throw new NotFoundError("Associated project not found.");
  }

  const isMember =
    userRole === "SYSTEM_ADMIN" ||
    project.ownerId.toString() === authorId.toString() ||
    project.members.some((m) => m.userId.toString() === authorId.toString());

  if (!isMember) {
    throw new ForbiddenError("You must be a member of this project to comment on this task.");
  }

  const comment = await Comment.create({
    taskId,
    authorId,
    content
  });

  const populated = await Comment.findById(comment._id).populate("authorId", "name email");

  domainEvents.emit("comment.created", {
    comment: populated,
    task,
    authorId
  });

  return populated;
};

export const getCommentsByTask = async (taskId) => {
  return Comment.find({ taskId })
    .populate("authorId", "name email")
    .sort({ createdAt: 1 });
};

export const updateComment = async (commentId, authorId, content) => {
  if (!content || !content.trim()) {
    throw new BadRequestError("Comment content cannot be empty.");
  }

  const comment = await Comment.findById(commentId);
  if (!comment) {
    throw new NotFoundError("Comment not found.");
  }

  if (comment.authorId.toString() !== authorId.toString()) {
    throw new ForbiddenError("You can only edit your own comments.");
  }

  comment.content = content;
  await comment.save();

  return Comment.findById(commentId).populate("authorId", "name email");
};

export const deleteComment = async (commentId, userId, userRole) => {
  const comment = await Comment.findById(commentId);
  if (!comment) {
    throw new NotFoundError("Comment not found.");
  }

  const task = await Task.findById(comment.taskId);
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

  const isAuthor = comment.authorId.toString() === userId.toString();
  const isSystemAdmin = userRole === "SYSTEM_ADMIN";

  if (!isAuthor && !isProjectAdmin && !isSystemAdmin) {
    throw new ForbiddenError("You cannot delete this comment.");
  }

  await Comment.findByIdAndDelete(commentId);
  return { message: "Comment deleted successfully." };
};
