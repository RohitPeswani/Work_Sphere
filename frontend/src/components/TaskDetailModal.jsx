import React, { useState, useEffect } from "react";
import { Modal } from "./Modal.jsx";
import { AlertBanner } from "./AlertBanner.jsx";
import { taskApi } from "../api/task.api.js";
import { commentApi, attachmentApi } from "../api/extra.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  Clock,
  MessageSquare,
  Paperclip,
  History,
  RotateCcw,
  Trash2,
  Download,
  Send,
  UploadCloud,
  ShieldAlert,
  ShieldCheck,
  Lock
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
  if (!task) return null;

  const { user } = useAuth();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("overview"); // overview, comments, attachments, history

  // Project membership RBAC check (System Admin or member of project)
  const isProjectMember =
    user?.role === "SYSTEM_ADMIN" ||
    projectMembers?.some(
      (m) => (m.userId?._id || m.userId || m._id)?.toString() === user?._id?.toString()
    ) ||
    (project?.ownerId?._id || project?.ownerId || task.projectId?.ownerId?._id || task.projectId?.ownerId)?.toString() === user?._id?.toString();

  const isProjectAdmin =
    propIsProjectAdmin !== undefined
      ? propIsProjectAdmin
      : user?.role === "SYSTEM_ADMIN" ||
        (project?.ownerId?._id || project?.ownerId || task.projectId?.ownerId?._id || task.projectId?.ownerId)?.toString() === user?._id?.toString() ||
        projectMembers?.some(
          (m) =>
            (m.userId?._id || m.userId || m._id)?.toString() === user?._id?.toString() &&
            m.role === "ADMIN"
        );

  const isReporter =
    (task.reporterId?._id || task.reporterId)?.toString() === user?._id?.toString();

  const canManageTask = isProjectAdmin || isReporter;
  const canReopenTask = isProjectAdmin || isReporter;
  const [formData, setFormData] = useState({
    title: task.title || "",
    description: task.description || "",
    status: task.status || "TODO",
    priority: task.priority || "MEDIUM",
    assigneeId: task.assigneeId?._id || task.assigneeId || "",
    dueDate: task.dueDate ? task.dueDate.split("T")[0] : ""
  });
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [uploadFile, setUploadFile] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    if (task && isOpen) {
      setFormData({
        title: task.title || "",
        description: task.description || "",
        status: task.status || "TODO",
        priority: task.priority || "MEDIUM",
        assigneeId: task.assigneeId?._id || task.assigneeId || "",
        dueDate: task.dueDate ? task.dueDate.split("T")[0] : ""
      });
      setError(null);
      setSuccess(null);
      loadComments();
      loadAttachments();
      loadHistory();
    }
  }, [task, isOpen]);

  const loadComments = async () => {
    try {
      const data = await commentApi.getByTask(task._id);
      setComments(data);
    } catch (err) {
      if (err.response?.status === 403) {
        toast.error("Permission denied: Only project members can view comments.");
      }
      console.error(err);
    }
  };

  const loadAttachments = async () => {
    try {
      const data = await attachmentApi.getByTask(task._id);
      setAttachments(data);
    } catch (err) {
      if (err.response?.status === 403) {
        toast.error("Permission denied: Only project members can view attachments.");
      }
      console.error(err);
    }
  };

  const loadHistory = async () => {
    try {
      const data = await taskApi.getHistory(task._id);
      setHistory(data);
    } catch (err) {
      if (err.response?.status === 403) {
        toast.error("Permission denied: Only project members can view audit history.");
      }
      console.error(err);
    }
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
      // Task creators and project admins can update all fields; other developers only update status
      const payload = canManageTask
        ? { ...formData, version: task.version }
        : { status: formData.status, version: task.version };

      const updated = await taskApi.update(task._id, payload);
      setSuccess("Task updated successfully!");
      toast.success(canManageTask ? "Task updated successfully!" : "Task status updated successfully!");
      onTaskUpdated(updated);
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
    try {
      const updated = await taskApi.reopen(task._id, task.version);
      setSuccess("Task reopened successfully and moved back to To Do!");
      toast.success("Task reopened successfully and moved back to To Do!");
      setFormData((prev) => ({ ...prev, status: "TODO" }));
      onTaskUpdated(updated);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!canManageTask) {
      toast.error("Permission denied: Only the task creator or a project administrator can delete this task.");
      return;
    }
    if (!window.confirm("Are you sure you want to permanently delete this task?")) return;
    try {
      await taskApi.delete(task._id);
      toast.success("Task deleted successfully.");
      onTaskDeleted(task._id);
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!isProjectMember) {
      toast.error("You must be a member of this project to comment.");
      return;
    }
    if (!newComment.trim()) return;
    try {
      const created = await commentApi.create(task._id, newComment);
      setComments((prev) => [...prev, created]);
      setNewComment("");
      toast.success("Comment added.");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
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
    try {
      const uploaded = await attachmentApi.upload(task._id, uploadFile);
      setAttachments((prev) => [uploaded, ...prev]);
      setUploadFile(null);
      toast.success("Attachment uploaded successfully.");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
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

  const handleDeleteAttachment = async (id) => {
    if (!window.confirm("Are you sure you want to delete this attachment?")) return;
    try {
      await attachmentApi.delete(id);
      setAttachments((prev) => prev.filter((a) => a._id !== id));
      toast.success("Attachment deleted.");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={task.title} maxWidth="max-w-3xl">
      <div className="space-y-4">
        {!isProjectMember && (
          <AlertBanner
            type="warning"
            message="Observer Mode: You are viewing this task as a non-member. Modifying details, status, and task deletion are restricted to project members."
          />
        )}
        {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
        {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

        {/* Tab Buttons */}
        <div className="flex flex-wrap gap-1.5 sm:gap-2 border-b border-slate-200 pb-2">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              activeTab === "overview" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span>Overview & Edit</span>
          </button>
          <button
            onClick={() => setActiveTab("comments")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              activeTab === "comments" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Comments ({comments.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("attachments")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              activeTab === "attachments" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Paperclip className="w-3.5 h-3.5" />
            <span>Attachments ({attachments.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              activeTab === "history" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Audit History</span>
          </button>
        </div>

        {/* Tab 1: Overview */}
        {activeTab === "overview" && (
          <form onSubmit={handleUpdate} className="space-y-4">
            {!canManageTask && isProjectMember && (
              <div className="flex items-center space-x-2 p-2.5 bg-blue-50/60 border border-blue-200 rounded-xl text-xs text-blue-800">
                <Lock className="w-4 h-4 text-blue-500 shrink-0" />
                <span>
                  <strong>Developer Scope:</strong> You can update task status. Task title, description, priority, assignee, and due date can only be modified by the task creator or a Project Administrator.
                </span>
              </div>
            )}
            {isReporter && !isProjectAdmin && (
              <div className="flex items-center space-x-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Task Creator:</strong> You created this task. You have full permission to edit all task details and delete this task.
                </span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Task Title</label>
                {!canManageTask && <span className="text-[10px] text-slate-400 font-medium">Locked (Creator/Admin Only)</span>}
              </div>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
                disabled={!canManageTask || loading}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                {!canManageTask && <span className="text-[10px] text-slate-400 font-medium">Locked (Creator/Admin Only)</span>}
              </div>
              <textarea
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                disabled={!canManageTask || loading}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  disabled={!isProjectMember || loading}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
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
                  {!canManageTask && <span className="text-[10px] text-slate-400 font-medium">Locked (Creator/Admin Only)</span>}
                </div>
                <select
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                  disabled={!canManageTask || loading}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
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
                  {!canManageTask && <span className="text-[10px] text-slate-400 font-medium">Locked (Creator/Admin Only)</span>}
                </div>
                <select
                  value={formData.assigneeId}
                  onChange={(e) => setFormData({ ...formData, assigneeId: e.target.value })}
                  disabled={!canManageTask || loading}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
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
                  {!canManageTask && <span className="text-[10px] text-slate-400 font-medium">Locked (Creator/Admin Only)</span>}
                </div>
                <input
                  type="date"
                  value={formData.dueDate}
                  onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                  disabled={!canManageTask || loading}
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
                    onClick={handleDelete}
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
                  disabled={loading || !isProjectMember}
                  className={`px-4 py-2 text-white rounded-lg text-xs font-semibold transition ${
                    !isProjectMember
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
                comments.map((c) => (
                  <div key={c._id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-slate-800">{c.authorId?.name || "User"}</span>
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] text-slate-400">
                          {new Date(c.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {(c.authorId?._id === user?._id || isProjectAdmin) && (
                          <button
                            onClick={() => handleDeleteComment(c._id)}
                            className="text-slate-400 hover:text-red-600"
                            title="Delete comment"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-700">{c.content}</p>
                  </div>
                ))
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
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 flex items-center justify-center space-x-1 shrink-0"
                >
                  <Send className="w-3 h-3" />
                  <span>Post</span>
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
                  type="file"
                  onChange={(e) => setUploadFile(e.target.files[0])}
                  className="w-full min-w-0 text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
                <button
                  type="submit"
                  disabled={!uploadFile}
                  className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center space-x-1 shrink-0"
                >
                  <UploadCloud className="w-3.5 h-3.5 mr-1" />
                  Upload
                </button>
              </form>
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {attachments.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-6">No attachments uploaded yet.</p>
              ) : (
                attachments.map((att) => (
                  <div key={att._id} className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-lg text-xs">
                    <div className="flex items-center space-x-2 truncate">
                      <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-800 truncate">{att.originalFileName}</span>
                      <span className="text-[10px] text-slate-400">({Math.round(att.fileSize / 1024)} KB)</span>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => handleDownloadAttachment(att)}
                        className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                        title="Download attachment"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {(att.uploadedBy?._id === user?._id || att.uploadedBy === user?._id || isProjectAdmin) && (
                        <button
                          onClick={() => handleDeleteAttachment(att._id)}
                          className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                          title="Delete attachment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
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
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-800">
                      {h.changedBy?.name || "System"} updated <span className="font-mono text-blue-600">{h.fieldName}</span>
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(h.changedAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 flex items-center space-x-1">
                    <span className="line-through text-red-500">{String(h.oldValue || "empty")}</span>
                    <span>→</span>
                    <span className="font-semibold text-emerald-600">{String(h.newValue || "empty")}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
