import fs from "fs";
import { Task } from "../models/Task.js";
import { Project } from "../models/Project.js";
import { Comment } from "../models/Comment.js";
import { Attachment } from "../models/Attachment.js";
import { TaskHistory } from "../models/TaskHistory.js";
import { BadRequestError, NotFoundError, ForbiddenError, ConflictError } from "../utils/AppError.js";
import { domainEvents } from "../utils/eventEmitter.js";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeDateDay = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestError("Invalid date format.");
  }
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

export const createTask = async (taskData, reporterId) => {
  const { projectId, title, description, priority } = taskData;
  const assigneeId = taskData.assigneeId || null;
  const dueDate = taskData.dueDate || null;

  const project = await Project.findById(projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  if (project.status === "ARCHIVED") {
    throw new BadRequestError("Cannot add tasks to an archived project.");
  }

  // Business Rule: Assignee must be a member of the project
  if (assigneeId) {
    const isMember = project.members.some(
      (m) => m.userId.toString() === assigneeId.toString()
    ) || project.ownerId.toString() === assigneeId.toString();

    if (!isMember) {
      throw new BadRequestError("Task assignee must be a member of the project.");
    }
  }

  // Business Rule: Due date cannot be before project start date
  if (dueDate && project.startDate) {
    if (normalizeDateDay(dueDate) < normalizeDateDay(project.startDate)) {
      throw new BadRequestError("Task due date cannot be earlier than project start date.");
    }
  }

  const task = await Task.create({
    projectId,
    title,
    description: description || "",
    status: "TODO",
    priority: priority || "MEDIUM",
    assigneeId,
    reporterId,
    dueDate,
    version: 0
  });

  const populatedTask = await Task.findById(task._id)
    .populate("assigneeId", "name email")
    .populate("reporterId", "name email");

  domainEvents.emit("task.created", { task: populatedTask, createdBy: reporterId });

  if (assigneeId && assigneeId.toString() !== reporterId.toString()) {
    domainEvents.emit("task.assigned", {
      taskId: task._id,
      taskTitle: task.title,
      assigneeId,
      assignedBy: reporterId
    });
  }

  return populatedTask;
};

export const getTasksByProject = async (projectId, queryParams = {}) => {
  const {
    page = 1,
    limit = 20,
    status,
    priority,
    assigneeId,
    search,
    sort = "createdAt:desc"
  } = queryParams;

  const filter = { projectId };

  if (status) {
    filter.status = status;
  }
  if (priority) {
    filter.priority = priority;
  }
  if (assigneeId) {
    filter.assigneeId = assigneeId;
  }
  if (search && search.trim() !== "") {
    const safeSearch = escapeRegex(search.trim());
    filter.$or = [
      { title: { $regex: safeSearch, $options: "i" } },
      { description: { $regex: safeSearch, $options: "i" } }
    ];
  }

  // Parse sort (e.g. 'dueDate:asc' or 'createdAt:desc') against allowed fields
  const allowedSortFields = new Set(["createdAt", "updatedAt", "dueDate", "priority", "title", "status"]);
  const sortObj = {};
  if (sort) {
    const [field, order] = sort.split(":");
    const safeField = allowedSortFields.has(field) ? field : "createdAt";
    sortObj[safeField] = order === "asc" ? 1 : -1;
  } else {
    sortObj.createdAt = -1;
  }

  const parsedPage = parseInt(page, 10);
  const parsedLimit = parseInt(limit, 10);
  const pageNum = Math.max(1, Number.isNaN(parsedPage) ? 1 : parsedPage);
  const limitNum = Math.max(1, Math.min(100, Number.isNaN(parsedLimit) ? 20 : parsedLimit));
  const skip = (pageNum - 1) * limitNum;

  const [total, tasks] = await Promise.all([
    Task.countDocuments(filter),
    Task.find(filter)
      .sort(sortObj)
      .skip(skip)
      .limit(limitNum)
      .populate("assigneeId", "name email")
      .populate("reporterId", "name email")
      .lean()
  ]);

  return {
    data: tasks,
    pagination: {
      total,
      pages: Math.ceil(total / limitNum) || 1,
      currentPage: pageNum,
      limit: limitNum
    }
  };
};

export const getTaskById = async (taskId) => {
  const task = await Task.findById(taskId)
    .populate("assigneeId", "name email")
    .populate("reporterId", "name email")
    .populate("projectId", "name status startDate endDate");

  if (!task) {
    throw new NotFoundError("Task not found.");
  }
  return task;
};

export const updateTask = async (taskId, updateData, userId, userRole) => {
  const task = await Task.findById(taskId);
  if (!task) {
    throw new NotFoundError("Task not found.");
  }

  const project = await Project.findById(task.projectId);
  if (!project) {
    throw new NotFoundError("Associated project not found.");
  }

  // Authorization Check: User must belong to the parent project (or be SYSTEM_ADMIN)
  const isOwner = (project.ownerId?._id || project.ownerId)?.toString() === userId.toString();
  const isProjectAdmin =
    project.members.some(
      (m) => (m.userId?._id || m.userId)?.toString() === userId.toString() && m.role === "ADMIN"
    ) ||
    isOwner ||
    userRole === "SYSTEM_ADMIN";

  const isProjectMember =
    project.members.some(
      (m) => (m.userId?._id || m.userId)?.toString() === userId.toString()
    ) || isProjectAdmin;

  if (!isProjectMember) {
    throw new ForbiddenError("You must be a member of this project to modify its tasks.");
  }

  const isReporter =
    (task.reporterId?._id || task.reporterId)?.toString() === userId.toString();

  const canEditAllFields = isProjectAdmin || isReporter;

  // Normalize optional empty strings to null
  const normalizedUpdate = { ...updateData };
  if (normalizedUpdate.assigneeId === "") {
    normalizedUpdate.assigneeId = null;
  }
  if (normalizedUpdate.dueDate === "") {
    normalizedUpdate.dueDate = null;
  }

  // Developer Field Restriction: Only Task Reporter, Project Admin, or System Admin can update all fields
  if (!canEditAllFields) {
    const nonStatusFields = ["title", "description", "priority", "assigneeId", "dueDate"];
    const attemptedFields = nonStatusFields.filter((f) => {
      if (normalizedUpdate[f] === undefined) return false;
      const currentVal =
        f === "assigneeId"
          ? ((task.assigneeId?._id || task.assigneeId)?.toString() || "")
          : f === "dueDate"
          ? (task.dueDate ? new Date(task.dueDate).toISOString().split("T")[0] : "")
          : String(task[f] ?? "");
      let newVal = "";
      if (f === "dueDate" && normalizedUpdate.dueDate) {
        const parsedDue = new Date(normalizedUpdate.dueDate);
        if (Number.isNaN(parsedDue.getTime())) {
          throw new BadRequestError("Invalid due date format.");
        }
        newVal = parsedDue.toISOString().split("T")[0];
      } else {
        newVal = String(normalizedUpdate[f] ?? "");
      }
      return newVal !== currentVal;
    });

    if (attemptedFields.length > 0) {
      throw new ForbiddenError(
        `Permission denied: Only the task creator or a project administrator can modify ${attemptedFields.join(", ")}. Non-creator developers can only update task status.`
      );
    }
  }

  // Business Rule: An archived task cannot be modified unless a project admin is unarchiving it
  if (task.status === "ARCHIVED") {
    if (!normalizedUpdate.status || normalizedUpdate.status === "ARCHIVED") {
      throw new BadRequestError("An archived task cannot be modified.");
    }
    if (!isProjectAdmin) {
      throw new ForbiddenError("Only project administrators can modify an archived task.");
    }
  }

  // Optimistic Concurrency Control (OCC)
  if (
    normalizedUpdate.version !== undefined &&
    normalizedUpdate.version !== null &&
    Number(normalizedUpdate.version) !== task.version
  ) {
    throw new ConflictError(
      "Conflict detected: This task was modified by another user. Please refresh and retry."
    );
  }

  // Business Rule: Assignee must belong to project
  if (
    normalizedUpdate.assigneeId &&
    normalizedUpdate.assigneeId.toString() !== task.assigneeId?.toString()
  ) {
    const isMember = project.members.some(
      (m) => m.userId.toString() === normalizedUpdate.assigneeId.toString()
    ) || project.ownerId.toString() === normalizedUpdate.assigneeId.toString();

    if (!isMember) {
      throw new BadRequestError("Task assignee must be a member of the project.");
    }
  }

  // Business Rule: Due date cannot be before project start date
  if (normalizedUpdate.dueDate && project.startDate) {
    if (normalizeDateDay(normalizedUpdate.dueDate) < normalizeDateDay(project.startDate)) {
      throw new BadRequestError("Task due date cannot be earlier than project start date.");
    }
  }

  // Business Rule: Completed task cannot move back to active statuses (TODO, IN_PROGRESS, BLOCKED) without reopen action
  if (
    task.status === "DONE" &&
    ["TODO", "IN_PROGRESS", "BLOCKED"].includes(normalizedUpdate.status) &&
    !normalizedUpdate.isReopen
  ) {
    throw new BadRequestError(
      "A completed task cannot move back to an active status without a reopen action."
    );
  }

  // Tier-4: Only Task Reporter, Project Admin, or System Admin can reopen a completed task
  if (normalizedUpdate.isReopen) {
    if (task.status !== "DONE") {
      throw new BadRequestError("Only completed tasks can be reopened.");
    }
    if (!isProjectAdmin && !isReporter) {
      throw new ForbiddenError(
        "Only the task reporter or a project administrator can reopen this task."
      );
    }
  }

  // Business Rule: Only project admin can archive
  if (normalizedUpdate.status === "ARCHIVED" && task.status !== "ARCHIVED") {
    if (!isProjectAdmin) {
      throw new ForbiddenError("Only project administrators can archive tasks.");
    }
  }

  const oldTask = task.toObject();
  const previousAssigneeId = task.assigneeId ? task.assigneeId.toString() : null;

  // Apply updates
  if (!canEditAllFields) {
    if (normalizedUpdate.status !== undefined) {
      task.status = normalizedUpdate.status;
    }
  } else {
    const fields = ["title", "description", "status", "priority", "assigneeId", "dueDate"];
    for (const field of fields) {
      if (normalizedUpdate[field] !== undefined) {
        task[field] = normalizedUpdate[field];
      }
    }
  }

  task.version = (task.version || 0) + 1;
  await task.save();

  const updatedTask = await Task.findById(taskId)
    .populate("assigneeId", "name email")
    .populate("reporterId", "name email");

  domainEvents.emit("task.updated", {
    task: updatedTask,
    oldTask,
    changedBy: userId
  });

  const newAssigneeId = updatedTask.assigneeId
    ? (updatedTask.assigneeId._id || updatedTask.assigneeId).toString()
    : null;
  if (
    newAssigneeId &&
    newAssigneeId !== previousAssigneeId &&
    newAssigneeId !== userId.toString()
  ) {
    domainEvents.emit("task.assigned", {
      taskId: updatedTask._id,
      taskTitle: updatedTask.title,
      assigneeId: newAssigneeId,
      assignedBy: userId
    });
  }

  return updatedTask;
};

export const deleteTask = async (taskId, userId, userRole) => {
  const task = await Task.findById(taskId);
  if (!task) {
    throw new NotFoundError("Task not found.");
  }

  const project = await Project.findById(task.projectId);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  // Business Rule: Project Admins, System Admins, or the Task Reporter (creator) can delete tasks
  const isOwner = (project.ownerId?._id || project.ownerId)?.toString() === userId.toString();
  const isProjectAdmin = project.members.some(
    (m) => (m.userId?._id || m.userId)?.toString() === userId.toString() && m.role === "ADMIN"
  ) || userRole === "SYSTEM_ADMIN" || isOwner;

  const isReporter =
    (task.reporterId?._id || task.reporterId)?.toString() === userId.toString();

  const canDelete = isProjectAdmin || isReporter;

  if (!canDelete) {
    throw new ForbiddenError("Only the task reporter or a project administrator can delete this task.");
  }

  // Cascading cleanup of physical attachment files
  const attachments = await Attachment.find({ taskId });
  for (const att of attachments) {
    if (att.storagePath && fs.existsSync(att.storagePath)) {
      try {
        fs.unlinkSync(att.storagePath);
      } catch (err) {
        console.error(`Failed to delete attachment file: ${att.storagePath}`, err);
      }
    }
  }

  await Attachment.deleteMany({ taskId });
  await Comment.deleteMany({ taskId });
  await TaskHistory.deleteMany({ taskId });
  await Task.findByIdAndDelete(taskId);

  domainEvents.emit("task.deleted", { taskId, projectId: task.projectId });
  return { message: "Task deleted successfully." };
};
