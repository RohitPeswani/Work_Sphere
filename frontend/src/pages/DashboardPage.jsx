import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { projectApi } from "../api/project.api.js";
import { invitationApi, roleRequestApi } from "../api/extra.api.js";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { ProfileModal } from "../components/ProfileModal.jsx";
import {
  FolderKanban,
  CheckCircle,
  AlertTriangle,
  TrendingUp,
  ArrowRight,
  Calendar,
  Inbox
} from "lucide-react";

export const DashboardPage = () => {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingInboxCount, setPendingInboxCount] = useState(0);
  const [isInboxOpen, setIsInboxOpen] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [projList, myInvs, myReqs] = await Promise.all([
        projectApi.getAll(),
        invitationApi.getMyInvitations().catch(() => []),
        roleRequestApi.getMyRequests().catch(() => [])
      ]);
      const pendingInvs = (myInvs || []).filter((i) => i.status === "PENDING").length;
      const pendingReqs = (myReqs || []).filter((r) => r.status === "PENDING").length;
      setPendingInboxCount(pendingInvs + pendingReqs);

      setProjects(projList || []);
      if (projList && projList.length > 0) {
        setSelectedProjectId(projList[0]._id);
        await loadDashboard(projList[0]._id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message);
      setLoading(false);
    }
  };

  const loadDashboard = async (projectId) => {
    try {
      setLoading(true);
      setError(null);
      const data = await projectApi.getDashboard(projectId);
      setDashboardData(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleProjectChange = (e) => {
    const pId = e.target.value;
    setSelectedProjectId(pId);
    if (pId) loadDashboard(pId);
  };

  const statusDist = dashboardData?.statusDistribution || {};
  const totalForBar = dashboardData?.totalTasks || 0;
  const pctFor = (count) => (totalForBar > 0 ? Math.round(((count || 0) / totalForBar) * 100) : 0);

  return (
    <div className="space-y-6">
      {/* Top Welcome Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Project Analytics & Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Real-time project health, task progress, and team workload distribution
          </p>
        </div>

        {projects.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full md:w-auto">
            <span className="text-xs font-semibold text-slate-500 shrink-0">Project:</span>
            <select
              value={selectedProjectId}
              onChange={handleProjectChange}
              className="w-full sm:w-auto px-3 py-2 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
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

      {/* Pending Invitations / Role Proposals Prompt */}
      {pendingInboxCount > 0 && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Inbox className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                You have {pendingInboxCount} pending{" "}
                {pendingInboxCount === 1 ? "invitation or role proposal" : "invitations / role proposals"}
              </p>
              <p className="text-xs text-slate-600">
                Review and respond to join projects or accept role updates.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsInboxOpen(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition self-start sm:self-center shrink-0"
          >
            Review Pending ({pendingInboxCount})
          </button>
        </div>
      )}

      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}

      {loading ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 h-60 bg-white rounded-2xl border border-slate-200" />
            <div className="h-60 bg-white rounded-2xl border border-slate-200" />
          </div>
        </div>
      ) : !dashboardData ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <FolderKanban className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="font-bold text-slate-700">No Projects Found</h3>
          <p className="text-xs text-slate-400 mt-1 mb-4">
            Create or join a project to start tracking analytics
          </p>
          <Link
            to="/projects"
            className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition"
          >
            Go to Projects
          </Link>
        </div>
      ) : (
        <>
          {/* Metric KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Tasks</p>
                <h3 className="text-3xl font-black text-slate-900 mt-1">{dashboardData.totalTasks}</h3>
              </div>
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FolderKanban className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Completed</p>
                <h3 className="text-3xl font-black text-emerald-600 mt-1">{dashboardData.completedTasks}</h3>
              </div>
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Overdue</p>
                <h3 className="text-3xl font-black text-red-600 mt-1">{dashboardData.overdueCount}</h3>
              </div>
              <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Completion Rate</p>
                <h3 className="text-3xl font-black text-blue-600 mt-1">{dashboardData.progressPercentage}%</h3>
              </div>
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Progress Bar & Status Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">Task Status Breakdown</h3>
                  {dashboardData.project?.status && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        dashboardData.project.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {dashboardData.project.status}
                    </span>
                  )}
                </div>
                <Link
                  to={`/projects/${selectedProjectId}`}
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center space-x-1 shrink-0"
                >
                  <span>Open Kanban Board</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {/* Multi-segment stacked progress bar */}
              <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex">
                <div
                  style={{ width: `${pctFor(statusDist.DONE)}%` }}
                  className="bg-emerald-500 h-full transition-all duration-500"
                  title={`Done: ${statusDist.DONE || 0}`}
                />
                <div
                  style={{ width: `${pctFor(statusDist.IN_PROGRESS)}%` }}
                  className="bg-blue-500 h-full transition-all duration-500"
                  title={`In Progress: ${statusDist.IN_PROGRESS || 0}`}
                />
                <div
                  style={{ width: `${pctFor(statusDist.BLOCKED)}%` }}
                  className="bg-amber-400 h-full transition-all duration-500"
                  title={`Blocked: ${statusDist.BLOCKED || 0}`}
                />
                <div
                  style={{ width: `${pctFor(statusDist.TODO)}%` }}
                  className="bg-slate-300 h-full transition-all duration-500"
                  title={`To Do: ${statusDist.TODO || 0}`}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                  <span className="text-[11px] font-semibold text-slate-500">To Do</span>
                  <p className="text-xl font-bold text-slate-800 mt-0.5">{statusDist.TODO || 0}</p>
                </div>
                <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-xl">
                  <span className="text-[11px] font-semibold text-blue-600">In Progress</span>
                  <p className="text-xl font-bold text-blue-800 mt-0.5">{statusDist.IN_PROGRESS || 0}</p>
                </div>
                <div className="p-3 bg-amber-50/50 border border-amber-100 rounded-xl">
                  <span className="text-[11px] font-semibold text-amber-600">Blocked</span>
                  <p className="text-xl font-bold text-amber-800 mt-0.5">{statusDist.BLOCKED || 0}</p>
                </div>
                <div className="p-3 bg-emerald-50/50 border border-emerald-100 rounded-xl">
                  <span className="text-[11px] font-semibold text-emerald-600">Done</span>
                  <p className="text-xl font-bold text-emerald-800 mt-0.5">{statusDist.DONE || 0}</p>
                </div>
              </div>

              {dashboardData.project?.startDate && (
                <div className="pt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    Started: {new Date(dashboardData.project.startDate).toLocaleDateString()}
                  </span>
                  {dashboardData.project.endDate && (
                    <span>Target End: {new Date(dashboardData.project.endDate).toLocaleDateString()}</span>
                  )}
                  <span>{dashboardData.project.membersCount || 0} team members</span>
                </div>
              )}
            </div>

            {/* Priority Distribution */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-slate-900 text-base">Priority Distribution</h3>
              <div className="space-y-3">
                {[
                  { key: "CRITICAL", label: "Critical", color: "bg-red-500", text: "text-red-700" },
                  { key: "HIGH", label: "High", color: "bg-amber-500", text: "text-amber-700" },
                  { key: "MEDIUM", label: "Medium", color: "bg-blue-500", text: "text-blue-700" },
                  { key: "LOW", label: "Low", color: "bg-slate-400", text: "text-slate-700" }
                ].map((p) => {
                  const count = dashboardData.priorityDistribution?.[p.key] || 0;
                  const pct =
                    dashboardData.totalTasks > 0
                      ? Math.round((count / dashboardData.totalTasks) * 100)
                      : 0;
                  return (
                    <div key={p.key} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className={p.text}>{p.label}</span>
                        <span className="text-slate-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div style={{ width: `${pct}%` }} className={`h-full ${p.color} transition-all duration-500`} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Workload Table */}
          <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">Team Member Workload</h3>
            {(!dashboardData.assigneeWorkload || dashboardData.assigneeWorkload.length === 0) ? (
              <p className="text-xs text-slate-400 py-6 text-center">No task workload data yet for this project.</p>
            ) : (
              <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                <table className="w-full min-w-[460px] text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 uppercase font-semibold border-b border-slate-200">
                      <th className="py-2.5 pr-3">Member</th>
                      <th className="py-2.5 px-3">Assigned Tasks</th>
                      <th className="py-2.5 px-3">Completed Tasks</th>
                      <th className="py-2.5 pl-3">Completion Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dashboardData.assigneeWorkload.map((w, idx) => {
                      const rate = w.total > 0 ? Math.round((w.completed / w.total) * 100) : 0;
                      return (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 font-semibold text-slate-800">{w.assignee}</td>
                          <td className="py-3 px-3 text-slate-600 font-bold">{w.total}</td>
                          <td className="py-3 px-3 text-emerald-600 font-bold">{w.completed}</td>
                          <td className="py-3 pl-3">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700">
                              {rate}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <ProfileModal
        isOpen={isInboxOpen}
        onClose={() => {
          setIsInboxOpen(false);
          loadInitialData();
        }}
      />
    </div>
  );
};
