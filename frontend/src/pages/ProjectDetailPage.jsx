import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { projectApi } from "../api/project.api.js";
import { taskApi } from "../api/task.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { KanbanBoard } from "../components/KanbanBoard.jsx";
import { TaskDetailModal } from "../components/TaskDetailModal.jsx";
import { CreateTaskModal } from "../components/CreateTaskModal.jsx";
import { MemberManagerModal } from "../components/MemberManagerModal.jsx";
import { AlertBanner } from "../components/AlertBanner.jsx";
import {
  Users,
  Plus,
  LayoutGrid,
  List,
  Calendar,
  BarChart2,
  AlertTriangle,
  Eye,
  Trash2
} from "lucide-react";

export const ProjectDetailPage = () => {
  const { projectId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState("kanban"); // kanban or list

  // Modals
  const [selectedTask, setSelectedTask] = useState(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);

  useEffect(() => {
    loadProjectAndTasks();
  }, [projectId]);

  const loadProjectAndTasks = async () => {
    try {
      setLoading(true);
      const [projData, tasksData] = await Promise.all([
        projectApi.getById(projectId),
        taskApi.getByProject(projectId, { limit: 100 })
      ]);
      setProject(projData);
      setTasks(tasksData.data || []);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTaskClick = (task) => {
    setSelectedTask(task);
    setIsTaskModalOpen(true);
  };

  const handleTaskUpdated = (updatedTask) => {
    setTasks((prev) =>
      prev.map((t) => (t._id === updatedTask._id ? updatedTask : t))
    );
    setSelectedTask(updatedTask);
  };

  const handleTaskDeleted = (deletedTaskId) => {
    setTasks((prev) => prev.filter((t) => t._id !== deletedTaskId));
  };

  const handleTaskCreated = (newTask) => {
    setTasks((prev) => [newTask, ...prev]);
    toast.success("Task created successfully!");
  };

  const handleTaskStatusChange = async (task, targetStatus) => {
    if (task.status === targetStatus) return;

    if (!isMember) {
      toast.error("You must be a member of this project to modify tasks.");
      return;
    }

    const isReporter =
      (task.reporterId?._id || task.reporterId)?.toString() === user?._id?.toString();
    const canReopen = isProjectAdmin || isReporter;

    // Business Rule: Completed tasks cannot exit DONE to active statuses without authorized reopen
    if (task.status === "DONE" && ["TODO", "IN_PROGRESS", "BLOCKED"].includes(targetStatus)) {
      if (!canReopen) {
        toast.error("Permission denied: Only the task creator or a Project Administrator can reopen this completed task.");
        return;
      }
      if (targetStatus !== "TODO") {
        toast.warning("Completed tasks must be reopened to To Do first before moving to In Progress or Blocked.");
        return;
      }
      try {
        // Optimistic UI update
        setTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, status: "TODO" } : t))
        );
        const updated = await taskApi.reopen(task._id, task.version);
        setTasks((prev) =>
          prev.map((t) => (t._id === task._id ? updated : t))
        );
        toast.success(`Task "${task.title}" reopened and moved to To Do.`);
      } catch (err) {
        setTasks((prev) =>
          prev.map((t) => (t._id === task._id ? task : t))
        );
        toast.error(err.response?.data?.message || err.message);
      }
      return;
    }

    // Standard status transition (TODO, IN_PROGRESS, BLOCKED, DONE)
    try {
      // Optimistic UI update
      setTasks((prev) =>
        prev.map((t) => (t._id === task._id ? { ...t, status: targetStatus } : t))
      );
      const updated = await taskApi.updateStatus(task._id, targetStatus, task.version);
      setTasks((prev) =>
        prev.map((t) => (t._id === task._id ? updated : t))
      );
      toast.success(`Moved "${task.title}" to ${targetStatus.replace("_", " ")}.`);
    } catch (err) {
      // Rollback on failure
      setTasks((prev) =>
        prev.map((t) => (t._id === task._id ? task : t))
      );
      toast.error(err.response?.data?.message || err.message);
    }
  };

  const isMember =
    user?.role === "SYSTEM_ADMIN" ||
    project?.ownerId?._id === user?._id ||
    project?.ownerId === user?._id ||
    project?.members?.some(
      (m) => (m.userId?._id || m.userId || m._id)?.toString() === user?._id?.toString()
    );

  const isProjectAdmin =
    user?.role === "SYSTEM_ADMIN" ||
    project?.ownerId?._id === user?._id ||
    project?.ownerId === user?._id ||
    project?.members?.some(
      (m) =>
        (m.userId?._id || m.userId || m._id)?.toString() === user?._id?.toString() &&
        m.role === "ADMIN"
    );

  const isOwnerOrSystemAdmin =
    user?.role === "SYSTEM_ADMIN" ||
    project?.ownerId?._id === user?._id ||
    project?.ownerId === user?._id;

  const handleDeleteProject = async () => {
    if (!isOwnerOrSystemAdmin) {
      toast.error("Only the project owner or a system administrator can delete this project.");
      return;
    }

    const confirmName = window.prompt(
      `Are you sure you want to permanently delete "${project.name}"?\nAll tasks, comments, and attachments in this workspace will be deleted.\n\nType "${project.name}" to confirm:`
    );

    if (confirmName !== project.name) {
      if (confirmName !== null) toast.warning("Project name did not match. Deletion cancelled.");
      return;
    }

    try {
      await projectApi.delete(project._id);
      toast.success(`Project "${project.name}" and all its tasks deleted.`);
      navigate("/projects");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      toast.error(msg);
    }
  };

  if (loading) {
    return <div className="py-20 text-center text-sm text-slate-400">Loading project details...</div>;
  }

  if (!project) {
    return <div className="py-20 text-center text-sm text-slate-500">Project not found.</div>;
  }

  return (
    <div className="space-y-6">
      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}

      {!isMember && (
        <AlertBanner
          type="warning"
          message="Observer Mode: You are viewing this project as an observer. Task creation and updates are restricted to project members."
        />
      )}

      {/* Project Banner */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{project.name}</h1>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                project.status === "ACTIVE"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-slate-100 text-slate-600 border border-slate-200"
              }`}
            >
              {project.status}
            </span>
            {!isMember && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center space-x-1">
                <Eye className="w-3 h-3 inline mr-1" />
                Observer
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 max-w-2xl">{project.description || "No description provided."}</p>

          <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-slate-400">
            <div className="flex items-center space-x-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>
                Started: {new Date(project.startDate).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>
            <span>•</span>
            <div className="flex items-center space-x-1">
              <Users className="w-3.5 h-3.5" />
              <span>{project.members?.length || 0} Members</span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {isProjectAdmin && (
            <button
              onClick={() => setIsMemberModalOpen(true)}
              className="px-3.5 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 flex items-center space-x-1.5 transition"
            >
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>Members</span>
            </button>
          )}

          {isOwnerOrSystemAdmin && (
            <button
              onClick={handleDeleteProject}
              className="px-3.5 py-2 border border-red-200 text-red-600 rounded-xl text-xs font-semibold hover:bg-red-50 flex items-center space-x-1.5 transition"
              title="Permanently delete this project"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Project</span>
            </button>
          )}

          <button
            onClick={() => {
              if (!isMember) {
                toast.error("You must be a member of this project to create tasks.");
                return;
              }
              setIsCreateTaskOpen(true);
            }}
            disabled={!isMember}
            className={`px-4 py-2 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-sm transition ${
              !isMember
                ? "bg-slate-300 cursor-not-allowed opacity-60"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
            title={!isMember ? "Only project members can create tasks" : ""}
          >
            <Plus className="w-4 h-4" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Board & View Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-1 bg-slate-200/60 p-1 rounded-xl self-start sm:self-auto">
          <button
            onClick={() => setViewMode("kanban")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              viewMode === "kanban" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Kanban Board</span>
          </button>
          <button
            onClick={() => setViewMode("list")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              viewMode === "list" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Task List</span>
          </button>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Showing {tasks.length} tasks in this project
        </div>
      </div>

      {/* Views */}
      {viewMode === "kanban" ? (
        <KanbanBoard
          tasks={tasks}
          onTaskClick={handleTaskClick}
          onQuickAddTask={() => setIsCreateTaskOpen(true)}
          onTaskStatusChange={handleTaskStatusChange}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-100">
            {tasks.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No tasks found</div>
            ) : (
              tasks.map((task) => (
                <div
                  key={task._id}
                  onClick={() => handleTaskClick(task)}
                  className="p-4 space-y-2 hover:bg-slate-50 cursor-pointer transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-800">{task.title}</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      v{task.version || 0}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                      {task.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                      {task.priority}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span>{task.assigneeId?.name || "Unassigned"}</span>
                    <span>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No due date"}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop / Tablet Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Assignee</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No tasks found
                    </td>
                  </tr>
                ) : (
                  tasks.map((task) => (
                    <tr
                      key={task._id}
                      onClick={() => handleTaskClick(task)}
                      className="hover:bg-slate-50 cursor-pointer transition"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-800">{task.title}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          {task.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                          {task.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{task.assigneeId?.name || "Unassigned"}</td>
                      <td className="py-3 px-4 text-slate-500">
                        {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "-"}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-400">v{task.version || 0}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Task Details & Edit Modal */}
      <TaskDetailModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        task={selectedTask}
        project={project}
        projectMembers={project?.members || []}
        isProjectAdmin={isProjectAdmin}
        onTaskUpdated={handleTaskUpdated}
        onTaskDeleted={handleTaskDeleted}
      />

      {/* Create Task Modal */}
      <CreateTaskModal
        isOpen={isCreateTaskOpen}
        onClose={() => setIsCreateTaskOpen(false)}
        project={project}
        onTaskCreated={handleTaskCreated}
      />

      {/* Member Management Modal */}
      <MemberManagerModal
        isOpen={isMemberModalOpen}
        onClose={() => setIsMemberModalOpen(false)}
        project={project}
        onProjectUpdated={(p) => setProject(p)}
      />
    </div>
  );
};
