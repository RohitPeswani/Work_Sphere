import React, { useState, useEffect, useRef } from "react";
import { Modal } from "./Modal.jsx";
import { AlertBanner } from "./AlertBanner.jsx";
import { ConfirmModal } from "./ConfirmModal.jsx";
import { taskApi } from "../api/task.api.js";
import { commentApi, attachmentApi } from "../api/extra.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { getStatusMeta, getPriorityMeta } from "../utils/taskBadges.js";
import {
  MessageSquare,
  Paperclip,
  History,
  RotateCcw,
  Trash2,
  Download,
  Send,
  UploadCloud,
  ShieldCheck,
  Lock,
  Archive,
  User as UserIcon
} from "lucide-react";

export const TaskDetailModal = ({
  isOpen,
  onClose,
  task,
  project,
  projectMembers = [],
  isProjectAdmin: propIsProjectAdmin,
  onTaskUpdated,
  onTaskDeleted
}) => {
  const { user } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState("overview"); // overview, comments, attachments, history
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    status: "TODO",
    priority: "MEDIUM",
    assigneeId: "",
    dueDate: ""
  });
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [commentLoading, setCommentLoading] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [confirmState, setConfirmState] = useState(null); // { type: "task" | "attachment", id?: string }

  const taskId = task?._id;

  const loadComments = async (targetTaskId) => {
    try {
      const data = await commentApi.getByTask(targetTaskId);
      setComments(data || []);
    } catch (err) {
      if (err.response?.status === 403) {
        toast.error("Permission denied: Only project members can view comments.");
      }
      console.error(err);
    }
  };

  const loadAttachments = async (targetTaskId) => {
    try {
      const data = await attachmentApi.getByTask(targetTaskId);
      setAttachments(data || []);
    } catch (err) {
      if (err.response?.status === 403) {
        toast.error("Permission denied: Only project members can view attachments.");
      }
      console.error(err);
    }
  };

  const loadHistory = async (targetTaskId) => {
    try {
      const data = await taskApi.getHistory(targetTaskId);
      setHistory(data || []);
    } catch (err) {
      if (err.response?.status === 403) {
        toast.error("Permission denied: Only project members can view audit history.");
      }
      console.error(err);
    }
  };

  // Sync form fields whenever task data changes
  useEffect(() => {
    if (task) {
      setFormData({
        title: task.title || "",
        description: task.description || "",
        status: task.status || "TODO",
        priority: task.priority || "MEDIUM",
        assigneeId: task.assigneeId?._id || task.assigneeId || "",
        dueDate: task.dueDate ? task.dueDate.split("T")[0] : ""
      });
    }
  }, [task]);

  // Reset transient modal state and load sub-resources only when opening or switching tasks
  useEffect(() => {
    if (taskId && isOpen) {
      setActiveTab("overview");
      setError(null);
      setSuccess(null);
      setUploadFile(null);
      setNewComment("");
      setConfirmState(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      loadComments(taskId);
      loadAttachments(taskId);
      loadHistory(taskId);
    }
  }, [taskId, isOpen]);

  if (!task) return null;

  // Project membership RBAC check (System Admin or member of project)
  const ownerId =
    project?.ownerId?._id || project?.ownerId || task.projectId?.ownerId?._id || task.projectId?.ownerId;

  const isProjectMember =
    user?.role === "SYSTEM_ADMIN" ||
    projectMembers?.some(
      (m) => (m.userId?._id || m.userId || m._id)?.toString() === user?._id?.toString()
    ) ||
    ownerId?.toString() === user?._id?.toString();

  const isProjectAdmin =
    propIsProjectAdmin !== undefined
      ? propIsProjectAdmin
      : user?.role === "SYSTEM_ADMIN" ||
        ownerId?.toString() === user?._id?.toString() ||
        projectMembers?.some(
          (m) =>
            (m.userId?._id || m.userId || m._id)?.toString() === user?._id?.toString() &&
            m.role === "ADMIN"
        );

  const isReporter =
    (task.reporterId?._id || task.reporterId)?.toString() === user?._id?.toString();

  const canManageTask = isProjectAdmin || isReporter;
  const canReopenTask = isProjectAdmin || isReporter;
  const isArchived = task.status === "ARCHIVED";
  const isLockedArchived = isArchived && formData.status === "ARCHIVED";

  const statusMeta = getStatusMeta(task.status);
  const priorityMeta = getPriorityMeta(task.priority);

  const formatHistoryValue = (fieldName, value) => {
    if (value === null || value === undefined || value === "") return "empty";
    if (fieldName === "assigneeId") {
      const member = projectMembers.find(
        (m) => (m.userId?._id || m.userId || m._id)?.toString() === value.toString()
      );
      return member?.userId?.name || member?.name || String(value);
    }
    if (fieldName === "dueDate") {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime())
        ? String(value)
        : parsed.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
    }
    if (fieldName === "status") return getStatusMeta(value).label;
    if (fieldName === "priority") return getPriorityMeta(value).label;
    return String(value);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!isProjectMember) {
      toast.error("You must be a member of this project to modify its tasks.");
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = canManageTask
        ? { ...formData, version: task.version }
        : { status: formData.status, version: task.version };

      const updated = await taskApi.update(task._id, payload);
      setSuccess("Task updated successfully!");
      toast.success(canManageTask ? "Task updated successfully!" : "Task status updated successfully!");
      onTaskUpdated(updated);
      loadHistory(task._id);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleReopen = async () => {
    if (!canReopenTask) {
      toast.error("Permission denied: Only the task reporter or a project administrator can reopen this task.");
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await taskApi.reopen(task._id, task.version);
      setSuccess("Task reopened successfully and moved back to To Do!");
      toast.success("Task reopened successfully and moved back to To Do!");
      setFormData((prev) => ({ ...prev, status: "TODO" }));
      onTaskUpdated(updated);
      loadHistory(task._id);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmState) return;
    if (confirmState.type === "task") {
      try {
        setLoading(true);
        await taskApi.delete(task._id);
        toast.success("Task deleted successfully.");
        setConfirmState(null);
        onTaskDeleted(task._id);
        onClose();
      } catch (err) {
        const msg = err.response?.data?.message || err.message;
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    } else if (confirmState.type === "attachment") {
      try {
        setLoading(true);
        await attachmentApi.delete(confirmState.id);
        setAttachments((prev) => prev.filter((a) => a._id !== confirmState.id));
        toast.success("Attachment deleted.");
        setConfirmState(null);
      } catch (err) {
        const msg = err.response?.data?.message || err.message;
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!isProjectMember) {
      toast.error("You must be a member of this project to comment.");
      return;
    }
    if (!newComment.trim()) return;
    setCommentLoading(true);
    try {
      const created = await commentApi.create(task._id, newComment.trim());
      setComments((prev) => [...prev, created]);
      setNewComment("");
      toast.success("Comment added.");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setCommentLoading(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await commentApi.delete(commentId);
      setComments((prev) => prev.filter((c) => c._id !== commentId));
      toast.success("Comment deleted.");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    }
  };

  const handleUploadAttachment = async (e) => {
    e.preventDefault();
    if (!isProjectMember) {
      toast.error("You must be a member of this project to upload attachments.");
      return;
    }
    if (!uploadFile) return;
    setUploading(true);
    try {
      const uploaded = await attachmentApi.upload(task._id, uploadFile);
      setAttachments((prev) => [uploaded, ...prev]);
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success("Attachment uploaded successfully.");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadAttachment = async (att) => {
    try {
      toast.info(`Downloading ${att.originalFileName}...`);
      await attachmentApi.download(att._id, att.originalFileName);
      toast.success(`Downloaded ${att.originalFileName}`);
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to download attachment.";
      toast.error(msg);
    }
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={task.title} maxWidth="max-w-3xl">
        <div className="space-y-4">
          {/* Task Quick Metadata Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badge}`}>
                {statusMeta.label}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${priorityMeta.badge}`}>
                {priorityMeta.label}
              </span>
              {task.reporterId?.name && (
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <UserIcon className="w-3 h-3 text-slate-400" />
                  <span>Created by <strong className="text-slate-700">{task.reporterId.name}</strong></span>
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono text-slate-400">Rev v{task.version || 0}</span>
          </div>

          {!isProjectMember && (
            <AlertBanner
              type="warning"
              message="Observer Mode: You are viewing this task as a non-member. Modifying details, status, and task deletion are restricted to project members."
            />
          )}
          {isArchived && (
            <div className="flex items-center space-x-2 p-2.5 bg-slate-100 border border-slate-300 rounded-xl text-xs text-slate-700">
              <Archive className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                <strong>Archived Task:</strong> Archived tasks are read-only.{" "}
                {isProjectAdmin
                  ? "Change Status to another state and save to unarchive."
                  : "Only a Project Administrator can unarchive this task."}
              </span>
            </div>
          )}
          {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
          {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

          {/* Tab Buttons */}
          <div className="flex flex-wrap gap-1.5 sm:gap-2 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                activeTab === "overview" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>Overview & Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("comments")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                activeTab === "comments" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Comments ({comments.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("attachments")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                activeTab === "attachments" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Attachments ({attachments.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                activeTab === "history" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Audit History ({history.length})</span>
            </button>
          </div>

          {/* Tab 1: Overview */}
          {activeTab === "overview" && (
            <form onSubmit={handleUpdate} className="space-y-4">
              {!canManageTask && isProjectMember && !isArchived && (
                <div className="flex items-center space-x-2 p-2.5 bg-blue-50/60 border border-blue-200 rounded-xl text-xs text-blue-800">
                  <Lock className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>
                    <strong>Developer Scope:</strong> You can update task status. Title, description, priority, assignee, and due date can only be modified by the task creator or a Project Administrator.
                  </span>
                </div>
              )}
              {isReporter && !isProjectAdmin && !isArchived && (
                <div className="flex items-center space-x-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Task Creator:</strong> You created this task. You can edit all task details and delete this task.
                  </span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Task Title</label>
                  {(!canManageTask || isLockedArchived) && (
                    <span className="text-[10px] text-slate-400 font-medium">
                      {isLockedArchived ? "Locked (Archived)" : "Locked (Creator/Admin Only)"}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  disabled={!canManageTask || isLockedArchived || loading}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Description</label>
                  {(!canManageTask || isLockedArchived) && (
                    <span className="text-[10px] text-slate-400 font-medium">
                      {isLockedArchived ? "Locked (Archived)" : "Locked (Creator/Admin Only)"}
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  disabled={!canManageTask || isLockedArchived || loading}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    disabled={!isProjectMember || (isArchived && !isProjectAdmin) || loading}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 bg-white"
                  >
                    <option value="TODO" disabled={task.status === "DONE"}>To Do</option>
                    <option value="IN_PROGRESS" disabled={task.status === "DONE"}>In Progress</option>
                    <option value="BLOCKED" disabled={task.status === "DONE"}>Blocked</option>
                    <option value="DONE">Done</option>
                    {(isProjectAdmin || task.status === "ARCHIVED") && (
                      <option value="ARCHIVED">Archived</option>
                    )}
                  </select>
                  {task.status === "DONE" && (
                    <p className="text-[11px] mt-1 font-medium">
                      {canReopenTask ? (
                        <span className="text-amber-600">Note: To return this completed task to To Do, click "Reopen Task" below.</span>
                      ) : (
                        <span className="text-slate-400">Note: Only the task reporter or a project administrator can reopen this completed task.</span>
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Priority</label>
                    {(!canManageTask || isLockedArchived) && (
                      <span className="text-[10px] text-slate-400 font-medium">
                        {isLockedArchived ? "Locked" : "Creator/Admin Only"}
                      </span>
                    )}
                  </div>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    disabled={!canManageTask || isLockedArchived || loading}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Assignee</label>
                    {(!canManageTask || isLockedArchived) && (
                      <span className="text-[10px] text-slate-400 font-medium">
                        {isLockedArchived ? "Locked" : "Creator/Admin Only"}
                      </span>
                    )}
                  </div>
                  <select
                    value={formData.assigneeId}
                    onChange={(e) => setFormData({ ...formData, assigneeId: e.target.value })}
                    disabled={!canManageTask || isLockedArchived || loading}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed bg-white"
                  >
                    <option value="">Unassigned</option>
                    {projectMembers.map((m) => {
                      const u = m.userId || m;
                      return (
                        <option key={u._id} value={u._id}>
                          {u.name} ({u.email})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Due Date</label>
                    {(!canManageTask || isLockedArchived) && (
                      <span className="text-[10px] text-slate-400 font-medium">
                        {isLockedArchived ? "Locked" : "Creator/Admin Only"}
                      </span>
                    )}
                  </div>
                  <input
                    type="date"
                    value={formData.dueDate}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                    disabled={!canManageTask || isLockedArchived || loading}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {task.status === "DONE" && (
                    <button
                      type="button"
                      onClick={handleReopen}
                      disabled={loading || !canReopenTask}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                        canReopenTask
                          ? "bg-amber-500 text-white hover:bg-amber-600 shadow-sm"
                          : "bg-slate-100 text-slate-400 cursor-not-allowed opacity-60 border border-slate-200"
                      }`}
                      title={
                        !canReopenTask
                          ? "Only the task reporter or a project administrator can reopen this task"
                          : "Reopen completed task and return to To Do"
                      }
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reopen Task</span>
                    </button>
                  )}
                  {canManageTask && (
                    <button
                      type="button"
                      onClick={() => setConfirmState({ type: "task" })}
                      disabled={loading}
                      className="px-3 py-2 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-semibold flex items-center space-x-1 transition"
                      title="Permanently delete this task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Task</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !isProjectMember || (isLockedArchived && !isProjectAdmin)}
                    className={`px-4 py-2 text-white rounded-lg text-xs font-semibold transition ${
                      !isProjectMember || (isLockedArchived && !isProjectAdmin)
                        ? "bg-slate-300 cursor-not-allowed opacity-60"
                        : "bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                    }`}
                    title={!isProjectMember ? "You must be a member of this project to save changes" : ""}
                  >
                    {loading ? "Saving..." : canManageTask ? "Save Changes" : "Update Status"}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Tab 2: Comments */}
          {activeTab === "comments" && (
            <div className="space-y-4">
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {comments.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-6">No comments yet. Start the conversation!</p>
                ) : (
                  comments.map((c) => {
                    const authorId = (c.authorId?._id || c.authorId)?.toString();
                    const canDeleteComment = authorId === user?._id?.toString() || isProjectAdmin;
                    return (
                      <div key={c._id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-slate-800">{c.authorId?.name || "User"}</span>
                          <div className="flex items-center space-x-2">
                            <span className="text-[10px] text-slate-400">
                              {new Date(c.createdAt).toLocaleString([], {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit"
                              })}
                            </span>
                            {canDeleteComment && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(c._id)}
                                className="text-slate-400 hover:text-red-600"
                                title="Delete comment"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-slate-700 whitespace-pre-wrap">{c.content}</p>
                      </div>
                    );
                  })
                )}
              </div>

              {!isProjectMember ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                  Observer Mode: Only project members can post comments.
                </div>
              ) : (
                <form onSubmit={handleAddComment} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Write a comment..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    disabled={commentLoading}
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={commentLoading || !newComment.trim()}
                    className="px-3.5 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center space-x-1 shrink-0"
                  >
                    <Send className="w-3 h-3" />
                    <span>{commentLoading ? "Posting..." : "Post"}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Tab 3: Attachments */}
          {activeTab === "attachments" && (
            <div className="space-y-4">
              {!isProjectMember ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                  Observer Mode: Only project members can upload attachments.
                </div>
              ) : (
                <form onSubmit={handleUploadAttachment} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={(e) => setUploadFile(e.target.files[0] || null)}
                    disabled={uploading}
                    className="w-full min-w-0 text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                  <button
                    type="submit"
                    disabled={!uploadFile || uploading}
                    className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center space-x-1 shrink-0"
                  >
                    <UploadCloud className="w-3.5 h-3.5 mr-1" />
                    <span>{uploading ? "Uploading..." : "Upload"}</span>
                  </button>
                </form>
              )}

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {attachments.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-6">No attachments uploaded yet.</p>
                ) : (
                  attachments.map((att) => {
                    const uploaderId = (att.uploadedBy?._id || att.uploadedBy)?.toString();
                    const canDeleteAtt = uploaderId === user?._id?.toString() || isProjectAdmin;
                    const sizeKb = Math.max(1, Math.round(att.fileSize / 1024));
                    return (
                      <div key={att._id} className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-lg text-xs">
                        <div className="flex items-center space-x-2 truncate">
                          <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="font-medium text-slate-800 truncate">{att.originalFileName}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">({sizeKb} KB)</span>
                        </div>

                        <div className="flex items-center space-x-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDownloadAttachment(att)}
                            className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                            title="Download attachment"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {canDeleteAtt && (
                            <button
                              type="button"
                              onClick={() => setConfirmState({ type: "attachment", id: att._id })}
                              className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                              title="Delete attachment"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Tab 4: Audit History */}
          {activeTab === "history" && (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {history.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-6">No field changes recorded yet.</p>
              ) : (
                history.map((h) => (
                  <div key={h._id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <span className="font-semibold text-slate-800">
                        {h.changedBy?.name || "System"} updated{" "}
                        <span className="font-mono text-blue-600">{h.fieldName}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {new Date(h.changedAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5">
                      <span className="line-through text-red-500">
                        {formatHistoryValue(h.fieldName, h.oldValue)}
                      </span>
                      <span>→</span>
                      <span className="font-semibold text-emerald-600">
                        {formatHistoryValue(h.fieldName, h.newValue)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        isOpen={!!confirmState}
        onClose={() => setConfirmState(null)}
        onConfirm={executeConfirmAction}
        loading={loading}
        title={confirmState?.type === "task" ? "Delete Task" : "Delete Attachment"}
        message={
          confirmState?.type === "task"
            ? `Are you sure you want to permanently delete "${task.title}" along with its comments, attachments, and history?`
            : "Are you sure you want to permanently delete this attachment?"
        }
        confirmLabel={confirmState?.type === "task" ? "Delete Task" : "Delete"}
      />
    </>
  );
};
