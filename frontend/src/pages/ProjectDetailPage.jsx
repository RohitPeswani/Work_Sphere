import React, { useState, useEffect, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { projectApi } from "../api/project.api.js";
import { taskApi } from "../api/task.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { KanbanBoard } from "../components/KanbanBoard.jsx";
import { TaskDetailModal } from "../components/TaskDetailModal.jsx";
import { CreateTaskModal } from "../components/CreateTaskModal.jsx";
import { MemberManagerModal } from "../components/MemberManagerModal.jsx";
import { EditProjectModal } from "../components/EditProjectModal.jsx";
import { ConfirmModal } from "../components/ConfirmModal.jsx";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { getStatusMeta, getPriorityMeta } from "../utils/taskBadges.js";
import {
  Users,
  Plus,
  LayoutGrid,
  List,
  Calendar,
  Eye,
  Trash2,
  Settings,
  Search,
  ChevronRight,
  X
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

  // Board filters
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");

  // Modals
  const [selectedTask, setSelectedTask] = useState(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [isEditProjectOpen, setIsEditProjectOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  useEffect(() => {
    loadProjectAndTasks();
  }, [projectId]);

  const loadProjectAndTasks = async () => {
    try {
      setLoading(true);
      setError(null);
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
    setTasks((prev) => prev.map((t) => (t._id === updatedTask._id ? updatedTask : t)));
    setSelectedTask(updatedTask);
  };

  const handleTaskDeleted = (deletedTaskId) => {
    setTasks((prev) => prev.filter((t) => t._id !== deletedTaskId));
  };

  const handleTaskCreated = (newTask) => {
    setTasks((prev) => [newTask, ...prev]);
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

  const isProjectArchived = project?.status === "ARCHIVED";

  const handleTaskStatusChange = async (task, targetStatus) => {
    if (task.status === targetStatus) return;

    if (!isMember) {
      toast.error("You must be a member of this project to modify tasks.");
      return;
    }

    const isReporter =
      (task.reporterId?._id || task.reporterId)?.toString() === user?._id?.toString();
    const canReopen = isProjectAdmin || isReporter;

    if (task.status === "DONE" && ["TODO", "IN_PROGRESS", "BLOCKED"].includes(targetStatus)) {
      if (!canReopen) {
        toast.error(
          "Permission denied: Only the task creator or a Project Administrator can reopen this completed task."
        );
        return;
      }
      if (targetStatus !== "TODO") {
        toast.warning(
          "Completed tasks must be reopened to To Do first before moving to In Progress or Blocked."
        );
        return;
      }
      try {
        setTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, status: "TODO" } : t))
        );
        const updated = await taskApi.reopen(task._id, task.version);
        setTasks((prev) => prev.map((t) => (t._id === task._id ? updated : t)));
        toast.success(`Task "${task.title}" reopened and moved to To Do.`);
      } catch (err) {
        setTasks((prev) => prev.map((t) => (t._id === task._id ? task : t)));
        toast.error(err.response?.data?.message || err.message);
      }
      return;
    }

    try {
      setTasks((prev) =>
        prev.map((t) => (t._id === task._id ? { ...t, status: targetStatus } : t))
      );
      const updated = await taskApi.updateStatus(task._id, targetStatus, task.version);
      setTasks((prev) => prev.map((t) => (t._id === task._id ? updated : t)));
      toast.success(`Moved "${task.title}" to ${getStatusMeta(targetStatus).label}.`);
    } catch (err) {
      setTasks((prev) => prev.map((t) => (t._id === task._id ? task : t)));
      toast.error(err.response?.data?.message || err.message);
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!isOwnerOrSystemAdmin || !project) return;
    try {
      setDeletingProject(true);
      await projectApi.delete(project._id);
      toast.success(`Project "${project.name}" and all its tasks deleted.`);
      navigate("/projects");
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setDeletingProject(false);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        t.title?.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q);
      const matchesPriority = !priorityFilter || t.priority === priorityFilter;
      const matchesAssignee =
        !assigneeFilter ||
        (assigneeFilter === "UNASSIGNED"
          ? !t.assigneeId
          : (t.assigneeId?._id || t.assigneeId)?.toString() === assigneeFilter);
      return matchesSearch && matchesPriority && matchesAssignee;
    });
  }, [tasks, searchQuery, priorityFilter, assigneeFilter]);

  const completedCount = tasks.filter((t) => t.status === "DONE").length;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
  const hasActiveFilters = Boolean(searchQuery || priorityFilter || assigneeFilter);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-36 bg-white rounded-2xl border border-slate-200" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-96 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-700">Project not found or inaccessible.</p>
        <Link
          to="/projects"
          className="inline-block px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition"
        >
          Back to Projects
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Breadcrumb */}
      <nav className="flex items-center space-x-1.5 text-xs text-slate-500">
        <Link to="/projects" className="hover:text-blue-600 font-medium transition">
          Projects
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="font-semibold text-slate-800 truncate">{project.name}</span>
      </nav>

      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}

      {!isMember && (
        <AlertBanner
          type="warning"
          message="Observer Mode: You are viewing this project as an observer. Task creation and updates are restricted to project members."
        />
      )}

      {/* Project Banner */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {project.name}
              </h1>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                  project.status === "ACTIVE"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-600 border border-slate-200"
                }`}
              >
                {project.status}
              </span>
              {!isMember && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  <span>Observer</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              {project.description || "No description provided."}
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-500">
              <div className="flex items-center space-x-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Started:{" "}
                  {new Date(project.startDate).toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                    year: "numeric"
                  })}
                </span>
              </div>
              {project.endDate && (
                <div className="flex items-center space-x-1.5">
                  <span className="text-slate-300">•</span>
                  <span>
                    Target:{" "}
                    {new Date(project.endDate).toLocaleDateString([], {
                      month: "short",
                      day: "numeric",
                      year: "numeric"
                    })}
                  </span>
                </div>
              )}
              <div className="flex items-center space-x-1.5">
                <span className="text-slate-300">•</span>
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <span>{project.members?.length || 0} Members</span>
              </div>
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isProjectAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setIsMemberModalOpen(true)}
                  className="px-3.5 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 flex items-center space-x-1.5 transition"
                >
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  <span>Members</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditProjectOpen(true)}
                  className="px-3.5 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 flex items-center space-x-1.5 transition"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-500" />
                  <span>Settings</span>
                </button>
              </>
            )}

            {isOwnerOrSystemAdmin && (
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(true)}
                className="px-3.5 py-2 border border-red-200 text-red-600 rounded-xl text-xs font-semibold hover:bg-red-50 flex items-center space-x-1.5 transition"
                title="Permanently delete this project"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!isMember) {
                  toast.error("You must be a member of this project to create tasks.");
                  return;
                }
                if (isProjectArchived) {
                  toast.warning("Cannot add tasks to an archived project.");
                  return;
                }
                setIsCreateTaskOpen(true);
              }}
              disabled={!isMember || isProjectArchived}
              className={`px-4 py-2 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-sm transition ${
                !isMember || isProjectArchived
                  ? "bg-slate-300 cursor-not-allowed opacity-60"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
              title={
                isProjectArchived
                  ? "Archived projects cannot receive new tasks"
                  : !isMember
                  ? "Only project members can create tasks"
                  : ""
              }
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </button>
          </div>
        </div>

        {/* Compact Progress Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              style={{ width: `${progressPct}%` }}
              className="bg-emerald-500 h-full transition-all duration-500"
            />
          </div>
          <span className="text-[11px] font-semibold text-slate-600 shrink-0">
            {completedCount} of {tasks.length} tasks completed ({progressPct}%)
          </span>
        </div>
      </div>

      {/* Board Filter & View Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center space-x-1 bg-slate-200/70 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                viewMode === "kanban"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                viewMode === "list"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          <span className="text-xs text-slate-500 font-medium px-1">
            {filteredTasks.length === tasks.length
              ? `${tasks.length} tasks`
              : `${filteredTasks.length} of ${tasks.length} tasks`}
          </span>
        </div>

        {/* Inline Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Filter tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 w-full lg:w-48 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Assignees</option>
              <option value="UNASSIGNED">Unassigned</option>
              {project.members?.map((m) => {
                const u = m.userId || m;
                return (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                );
              })}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setPriorityFilter("");
                  setAssigneeFilter("");
                }}
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition shrink-0"
                title="Clear filters"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Views */}
      {viewMode === "kanban" ? (
        <KanbanBoard
          tasks={filteredTasks}
          onTaskClick={handleTaskClick}
          onQuickAddTask={isMember && !isProjectArchived ? () => setIsCreateTaskOpen(true) : null}
          onTaskStatusChange={handleTaskStatusChange}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredTasks.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">No tasks match the current filters</div>
            ) : (
              filteredTasks.map((task) => {
                const sMeta = getStatusMeta(task.status);
                const pMeta = getPriorityMeta(task.priority);
                return (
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
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sMeta.badge}`}>
                        {sMeta.label}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pMeta.badge}`}>
                        {pMeta.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span>{task.assigneeId?.name || "Unassigned"}</span>
                      <span>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No due date"}</span>
                    </div>
                  </div>
                );
              })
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
                  <th className="py-3 px-4 text-right">Version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No tasks match the current filters
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => {
                    const sMeta = getStatusMeta(task.status);
                    const pMeta = getPriorityMeta(task.priority);
                    return (
                      <tr
                        key={task._id}
                        onClick={() => handleTaskClick(task)}
                        className="hover:bg-slate-50 cursor-pointer transition"
                      >
                        <td className="py-3 px-4 font-semibold text-slate-800">{task.title}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sMeta.badge}`}>
                            {sMeta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pMeta.badge}`}>
                            {pMeta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{task.assigneeId?.name || "Unassigned"}</td>
                        <td className="py-3 px-4 text-slate-500">
                          {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "-"}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-400">v{task.version || 0}</td>
                      </tr>
                    );
                  })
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

      {/* Edit Project Modal */}
      <EditProjectModal
        isOpen={isEditProjectOpen}
        onClose={() => setIsEditProjectOpen(false)}
        project={project}
        onProjectUpdated={(p) => setProject(p)}
      />

      {/* Delete Project Confirmation */}
      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDeleteProject}
        loading={deletingProject}
        title="Delete Project"
        message={`This will permanently delete "${project.name}" along with all tasks, comments, attachments, and history. This action cannot be undone.`}
        confirmLabel="Delete Project"
        requireTextMatch={project.name}
      />
    </div>
  );
};
