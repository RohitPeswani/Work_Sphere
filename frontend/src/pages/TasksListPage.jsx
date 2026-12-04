import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { projectApi } from "../api/project.api.js";
import { taskApi } from "../api/task.api.js";
import { useDebounce } from "../hooks/useDebounce.js";
import { TaskDetailModal } from "../components/TaskDetailModal.jsx";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { getStatusMeta, getPriorityMeta } from "../utils/taskBadges.js";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  FolderKanban
} from "lucide-react";

export const TasksListPage = () => {
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [tasks, setTasks] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, pages: 1, currentPage: 1, limit: 10 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Filters & Search
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [sort, setSort] = useState("createdAt:desc");
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 300);

  // Detail Modal
  const [selectedTask, setSelectedTask] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    try {
      setProjectsLoading(true);
      const data = await projectApi.getAll();
      setProjects(data || []);
      if (data && data.length > 0) {
        setSelectedProjectId(data[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setProjectsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedProjectId) {
      loadTasks();
    }
  }, [selectedProjectId, debouncedSearch, status, priority, sort, page]);

  const loadTasks = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await taskApi.getByProject(selectedProjectId, {
        page,
        limit: 10,
        search: debouncedSearch,
        status: status || undefined,
        priority: priority || undefined,
        sort
      });
      setTasks(res.data || []);
      setPagination(res.pagination || { total: 0, pages: 1, currentPage: 1, limit: 10 });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTaskClick = (task) => {
    setSelectedTask(task);
    setIsModalOpen(true);
  };

  const handleTaskUpdated = (updated) => {
    setTasks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
    setSelectedTask(updated);
  };

  const handleTaskDeleted = (id) => {
    setTasks((prev) => prev.filter((t) => t._id !== id));
    setPagination((prev) => ({
      ...prev,
      total: Math.max(0, prev.total - 1)
    }));
    if (tasks.length === 1 && page > 1) {
      setPage((p) => Math.max(1, p - 1));
    }
  };

  const selectedProject = projects.find((p) => p._id === selectedProjectId) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Task Directory</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Search, filter, and sort tasks across your project workspaces
          </p>
        </div>

        {projects.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full md:w-auto">
            <span className="text-xs font-semibold text-slate-500 shrink-0">Project:</span>
            <select
              value={selectedProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-3 py-2 text-sm font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}

      {projectsLoading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-16 bg-white rounded-2xl border border-slate-200" />
          <div className="h-80 bg-white rounded-2xl border border-slate-200" />
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <FolderKanban className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="font-bold text-slate-700">No Projects Available</h3>
          <p className="text-xs text-slate-400 mt-1 mb-4">
            Join or create a project first to browse its tasks.
          </p>
          <Link
            to="/projects"
            className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition"
          >
            View Projects
          </Link>
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search by title or description..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Status Filter */}
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="BLOCKED">Blocked</option>
              <option value="DONE">Done</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            {/* Priority Filter */}
            <select
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">All Priorities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>

            {/* Sort Select */}
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="dueDate:asc">Due Date (Earliest)</option>
              <option value="dueDate:desc">Due Date (Latest)</option>
              <option value="priority:desc">Priority (High to Low)</option>
            </select>
          </div>

          {/* Tasks Table / Mobile Cards */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-slate-100">
              {loading ? (
                <div className="p-4 space-y-3 animate-pulse">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 bg-slate-100 rounded-xl" />
                  ))}
                </div>
              ) : tasks.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 px-4">
                  No matching tasks found. Try adjusting your query or filters.
                </div>
              ) : (
                tasks.map((task) => {
                  const sMeta = getStatusMeta(task.status);
                  const pMeta = getPriorityMeta(task.priority);
                  return (
                    <div
                      key={task._id}
                      onClick={() => handleTaskClick(task)}
                      className="p-4 space-y-2 hover:bg-slate-50 cursor-pointer transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-slate-800 text-sm">{task.title}</p>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0">
                          v{task.version || 0}
                        </span>
                      </div>
                      {task.description && (
                        <p className="text-slate-400 text-xs line-clamp-2">{task.description}</p>
                      )}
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

            {/* Desktop / Tablet Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">Task Details</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Assignee</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-right">Version</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    [1, 2, 3, 4].map((i) => (
                      <tr key={i} className="animate-pulse">
                        <td colSpan={6} className="py-4 px-4">
                          <div className="h-5 bg-slate-100 rounded" />
                        </td>
                      </tr>
                    ))
                  ) : tasks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        No matching tasks found. Try adjusting your query or filters.
                      </td>
                    </tr>
                  ) : (
                    tasks.map((task) => {
                      const sMeta = getStatusMeta(task.status);
                      const pMeta = getPriorityMeta(task.priority);
                      return (
                        <tr
                          key={task._id}
                          onClick={() => handleTaskClick(task)}
                          className="hover:bg-slate-50 cursor-pointer transition"
                        >
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-800 text-sm hover:text-blue-600 transition">
                              {task.title}
                            </p>
                            {task.description && (
                              <p className="text-slate-400 text-[11px] line-clamp-1 mt-0.5">{task.description}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sMeta.badge}`}>
                              {sMeta.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pMeta.badge}`}>
                              {pMeta.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{task.assigneeId?.name || "Unassigned"}</td>
                          <td className="py-3.5 px-4 text-slate-500">
                            {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "-"}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-slate-400">v{task.version || 0}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
              <div>
                Showing <span className="font-bold">{tasks.length}</span> of{" "}
                <span className="font-bold">{pagination.total}</span> tasks (Page {pagination.currentPage} of{" "}
                {pagination.pages})
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={pagination.currentPage <= 1}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg hover:bg-white disabled:opacity-40 transition flex items-center space-x-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                  disabled={pagination.currentPage >= pagination.pages}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg hover:bg-white disabled:opacity-40 transition flex items-center space-x-1"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Task Modal */}
      <TaskDetailModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        task={selectedTask}
        project={selectedProject}
        projectMembers={selectedProject?.members || []}
        onTaskUpdated={handleTaskUpdated}
        onTaskDeleted={handleTaskDeleted}
      />
    </div>
  );
};
