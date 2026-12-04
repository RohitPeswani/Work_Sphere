import React, { useState, useEffect } from "react";
import { userApi, roleRequestApi } from "../api/extra.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { Modal } from "../components/Modal.jsx";
import { ConfirmModal } from "../components/ConfirmModal.jsx";
import {
  Users,
  RefreshCw,
  Mail,
  Key,
  User as UserIcon,
  Send,
  Clock,
  History,
  XCircle,
  Plus,
  Search
} from "lucide-react";

const formatGlobalRole = (role) => {
  switch (role) {
    case "SYSTEM_ADMIN":
      return "System Admin";
    case "PROJECT_ADMIN":
      return "Project Admin";
    default:
      return "Regular User";
  }
};

export const AdminUsersPage = () => {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [globalRequests, setGlobalRequests] = useState([]);
  const [proposedRoles, setProposedRoles] = useState({});
  const [activeTab, setActiveTab] = useState("users"); // "users" | "history"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Search & Filter state
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Create User Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [statusToggleTarget, setStatusToggleTarget] = useState(null);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [createFormData, setCreateFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "REGULAR_USER"
  });

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      const [userData, reqData] = await Promise.all([
        userApi.getAll(),
        roleRequestApi.getGlobal()
      ]);
      setUsers(Array.isArray(userData) ? userData : []);
      setGlobalRequests(Array.isArray(reqData) ? reqData : []);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = (user) => {
    if (user._id === currentUser?._id) {
      toast.warning("You cannot disable your own administrator account.");
      return;
    }
    setStatusToggleTarget(user);
  };

  const confirmToggleStatus = async () => {
    if (!statusToggleTarget) return;
    const nextStatus = statusToggleTarget.status === "active" ? "disabled" : "active";
    setTogglingStatus(true);
    try {
      const updated = await userApi.setStatus(statusToggleTarget._id, nextStatus);
      setUsers((prev) => prev.map((u) => (u._id === updated._id ? updated : u)));
      const msg = `User status changed to ${nextStatus}.`;
      setSuccess(msg);
      toast.success(msg);
      setStatusToggleTarget(null);
      if (nextStatus === "disabled") {
        const reqData = await roleRequestApi.getGlobal();
        setGlobalRequests(Array.isArray(reqData) ? reqData : []);
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleProposeRole = async (targetUser) => {
    if (targetUser._id === currentUser?._id) {
      toast.warning("You cannot propose a role change for your own administrator account.");
      return;
    }

    const nextRole = proposedRoles[targetUser._id] || targetUser.role;
    if (nextRole === targetUser.role) {
      toast.warning("Please select a different role to propose.");
      return;
    }

    try {
      const created = await roleRequestApi.createGlobal(targetUser._id, nextRole);
      setGlobalRequests((prev) => [created, ...prev]);
      const msg = `Global role proposal (${formatGlobalRole(nextRole)}) sent to ${targetUser.name}.`;
      setSuccess(msg);
      toast.success(msg);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    }
  };

  const handleCancelRequest = async (requestId) => {
    try {
      const updated = await roleRequestApi.cancel(requestId);
      setGlobalRequests((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
      const msg = "Pending global role request cancelled.";
      setSuccess(msg);
      toast.info(msg);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (createFormData.password.length < 6) {
      setCreateError("Password must be at least 6 characters long.");
      return;
    }
    setCreateLoading(true);
    setCreateError(null);
    try {
      const newUser = await userApi.create(createFormData);
      setUsers((prev) => [newUser, ...prev]);
      toast.success(`User "${newUser.name}" created with role ${formatGlobalRole(newUser.role)}!`);
      setIsCreateModalOpen(false);
      setCreateFormData({
        name: "",
        email: "",
        password: "",
        role: "REGULAR_USER"
      });
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setCreateError(msg);
      toast.error(msg);
    } finally {
      setCreateLoading(false);
    }
  };

  // Filtered users calculation
  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      !search ||
      u.name?.toLowerCase().includes(search.toLowerCase()) ||
      u.email?.toLowerCase().includes(search.toLowerCase());
    const matchesRole = !roleFilter || u.role === roleFilter;
    const matchesStatus = !statusFilter || u.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const activeCount = users.filter((u) => u.status === "active").length;
  const disabledCount = users.filter((u) => u.status === "disabled").length;

  return (
    <div className="space-y-6">
      {/* Header and Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">System Admin & User Management</h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {users.length} Accounts
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Manage user accounts, role assignment proposals, and account activation status
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="p-2 border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50 transition"
            title="Refresh user list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-blue-600" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setIsCreateModalOpen(true);
            }}
            className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 flex items-center space-x-1.5 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add New User</span>
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

      {/* View Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition ${
            activeTab === "users"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>User Accounts & Role Proposals ({users.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition ${
            activeTab === "history"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Global Role Request History ({globalRequests.length})</span>
        </button>
      </div>

      {activeTab === "users" ? (
        <>
          {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Search Input */}
        <div className="relative sm:col-span-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Role Filter */}
        <div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Roles (Any)</option>
            <option value="REGULAR_USER">Regular User (Developer)</option>
            <option value="PROJECT_ADMIN">Project Admin (Manager)</option>
            <option value="SYSTEM_ADMIN">System Admin (Administrator)</option>
          </select>
        </div>

        {/* Status Filter */}
        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Statuses ({activeCount} Active, {disabledCount} Disabled)</option>
            <option value="active">Active Accounts Only</option>
            <option value="disabled">Disabled (Soft-Deleted) Only</option>
          </select>
        </div>
      </div>

      {/* Users Table & Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Mobile & Tablet Card View */}
        <div className="lg:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">
              <div className="flex items-center justify-center space-x-2">
                <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading users from database...</span>
              </div>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-slate-400">
              No users found.
            </div>
          ) : (
            filteredUsers.map((u) => {
              const isSelf = u._id === currentUser?._id;
              const pendingReq = globalRequests.find(
                (r) =>
                  r.status === "PENDING" &&
                  (r.targetUserId?._id || r.targetUserId)?.toString() === u._id?.toString()
              );
              const selectedRole = proposedRoles[u._id] || u.role;

              return (
                <div key={u._id} className="p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0">
                        {u.name?.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-bold text-slate-800 truncate">{u.name}</span>
                          {isSelf && (
                            <span className="px-1.5 py-0.2 bg-blue-100 text-blue-700 text-[10px] font-bold rounded shrink-0">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        u.status === "active"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                    >
                      {u.status === "active" ? "Active" : "Disabled"}
                    </span>
                  </div>

                  {/* Role Proposal Control */}
                  <div>
                    {isSelf || u.status === "disabled" ? (
                      <span className="px-2.5 py-1 text-xs rounded-lg bg-slate-100 text-slate-600 font-semibold border border-slate-200 inline-block">
                        {formatGlobalRole(u.role)}
                      </span>
                    ) : pendingReq ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-1 text-[11px] rounded-lg bg-slate-100 text-slate-700 font-semibold">
                          {formatGlobalRole(u.role)}
                        </span>
                        <span className="px-2 py-1 text-[11px] rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold flex items-center space-x-1">
                          <Clock className="w-3 h-3" />
                          <span>Pending: {formatGlobalRole(pendingReq.proposedRole)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCancelRequest(pendingReq._id)}
                          className="px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={selectedRole}
                          onChange={(e) =>
                            setProposedRoles((prev) => ({ ...prev, [u._id]: e.target.value }))
                          }
                          className="flex-1 min-w-[160px] px-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold bg-white"
                        >
                          <option value="REGULAR_USER">Regular User (Developer)</option>
                          <option value="PROJECT_ADMIN">Project Admin (Manager)</option>
                          <option value="SYSTEM_ADMIN">System Admin (Administrator)</option>
                        </select>
                        <button
                          type="button"
                          disabled={selectedRole === u.role}
                          onClick={() => handleProposeRole(u)}
                          className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center space-x-1 transition"
                        >
                          <Send className="w-3 h-3" />
                          <span>Propose</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <span className="text-[11px] text-slate-400">
                      Joined {new Date(u.createdAt).toLocaleDateString()}
                    </span>
                    <button
                      onClick={() => handleToggleStatus(u)}
                      disabled={isSelf}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        isSelf
                          ? "text-slate-300 cursor-not-allowed"
                          : u.status === "active"
                          ? "text-red-600 hover:bg-red-50"
                          : "text-emerald-600 hover:bg-emerald-50"
                      }`}
                    >
                      {u.status === "active" ? "Disable User" : "Activate User"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
            <tr>
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Email Address</th>
              <th className="py-3 px-4">Assigned Role (RBAC)</th>
              <th className="py-3 px-4">Account Status</th>
              <th className="py-3 px-4">Joined Date</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  <div className="flex items-center justify-center space-x-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Loading users from database...</span>
                  </div>
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <Users className="w-8 h-8 text-slate-300" />
                    <p className="font-semibold text-slate-600">No users found</p>
                    <p className="text-xs text-slate-400">
                      {search || roleFilter || statusFilter
                        ? "No users match your query. Try clearing your search or filter options."
                        : "No user accounts exist in the database yet. Click below to add an account."}
                    </p>
                    <button
                      onClick={() => setIsCreateModalOpen(true)}
                      className="mt-2 px-3.5 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition"
                    >
                      + Add First User
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                const isSelf = u._id === currentUser?._id;
                const pendingReq = globalRequests.find(
                  (r) =>
                    r.status === "PENDING" &&
                    (r.targetUserId?._id || r.targetUserId)?.toString() === u._id?.toString()
                );
                const selectedRole = proposedRoles[u._id] || u.role;

                return (
                  <tr key={u._id} className="hover:bg-slate-50 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                          {u.name?.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-bold text-slate-800">{u.name}</span>
                            {isSelf && (
                              <span className="px-1.5 py-0.2 bg-blue-100 text-blue-700 text-[10px] font-bold rounded">
                                You
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">{u.email}</td>
                    <td className="py-3.5 px-4">
                      {isSelf || u.status === "disabled" ? (
                        <span className="px-2.5 py-1 text-xs rounded-lg bg-slate-100 text-slate-600 font-semibold border border-slate-200 inline-block">
                          {formatGlobalRole(u.role)}
                        </span>
                      ) : pendingReq ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-1 text-[11px] rounded-lg bg-slate-100 text-slate-700 font-semibold">
                            {formatGlobalRole(u.role)}
                          </span>
                          <span className="px-2 py-1 text-[11px] rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold flex items-center space-x-1">
                            <Clock className="w-3 h-3" />
                            <span>Pending: {formatGlobalRole(pendingReq.proposedRole)}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCancelRequest(pendingReq._id)}
                            className="px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition"
                            title="Cancel pending role proposal"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center space-x-1.5">
                          <select
                            value={selectedRole}
                            onChange={(e) =>
                              setProposedRoles((prev) => ({ ...prev, [u._id]: e.target.value }))
                            }
                            className="px-2 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold bg-white"
                            title="Select role to propose"
                          >
                            <option value="REGULAR_USER">Regular User (Developer)</option>
                            <option value="PROJECT_ADMIN">Project Admin (Manager)</option>
                            <option value="SYSTEM_ADMIN">System Admin (Administrator)</option>
                          </select>
                          <button
                            type="button"
                            disabled={selectedRole === u.role}
                            onClick={() => handleProposeRole(u)}
                            className="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center space-x-1 transition"
                            title={
                              selectedRole === u.role
                                ? "User already holds this role"
                                : "Send consent-based role proposal"
                            }
                          >
                            <Send className="w-3 h-3" />
                            <span>Propose</span>
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          u.status === "active"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-red-50 text-red-700 border border-red-200"
                        }`}
                      >
                        {u.status === "active" ? "Active" : "Disabled (Soft Deleted)"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-400">
                      {new Date(u.createdAt).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                        year: "numeric"
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleToggleStatus(u)}
                        disabled={isSelf}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          isSelf
                            ? "text-slate-300 cursor-not-allowed"
                            : u.status === "active"
                            ? "text-red-600 hover:bg-red-50"
                            : "text-emerald-600 hover:bg-emerald-50"
                        }`}
                        title={isSelf ? "You cannot disable your own account" : ""}
                      >
                        {u.status === "active" ? "Disable User" : "Activate User"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
      </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {globalRequests.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No global role assignment requests have been made yet.
            </div>
          ) : (
            <>
              {/* Mobile & Tablet Card View for History */}
              <div className="lg:hidden divide-y divide-slate-100">
                {globalRequests.map((req) => (
                  <div key={req._id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-800">{req.targetUserId?.name || "Unknown"}</div>
                        <div className="text-[11px] text-slate-400">{req.targetUserId?.email}</div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                          req.status === "PENDING"
                            ? "bg-amber-100 text-amber-800 border-amber-200"
                            : req.status === "ACCEPTED"
                            ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                            : req.status === "REJECTED"
                            ? "bg-red-100 text-red-700 border-red-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                        {formatGlobalRole(req.currentRole)}
                      </span>
                      <span className="text-slate-400">→</span>
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                        {formatGlobalRole(req.proposedRole)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Proposed by {req.requestedBy?.name || "Admin"} • {new Date(req.createdAt).toLocaleString()}
                    </div>
                    {req.respondedAt && (
                      <div className="text-[11px] text-slate-400">
                        Resolved: {new Date(req.respondedAt).toLocaleString()}
                      </div>
                    )}
                    {req.status === "PENDING" && (
                      <button
                        type="button"
                        onClick={() => handleCancelRequest(req._id)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-red-600 border border-red-200 hover:bg-red-50 rounded-lg inline-flex items-center space-x-1 transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table View for History */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Target User</th>
                  <th className="py-3 px-4">Role Change</th>
                  <th className="py-3 px-4">Requested By</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Timestamps</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {globalRequests.map((req) => (
                  <tr key={req._id} className="hover:bg-slate-50 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-800">{req.targetUserId?.name || "Unknown"}</div>
                      <div className="text-[11px] text-slate-400">{req.targetUserId?.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center space-x-1.5">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                          {formatGlobalRole(req.currentRole)}
                        </span>
                        <span className="text-slate-400">→</span>
                        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                          {formatGlobalRole(req.proposedRole)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{req.requestedBy?.name || "Admin"}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          req.status === "PENDING"
                            ? "bg-amber-100 text-amber-800 border-amber-200"
                            : req.status === "ACCEPTED"
                            ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                            : req.status === "REJECTED"
                            ? "bg-red-100 text-red-700 border-red-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[11px] text-slate-500">
                      <div>Requested: {new Date(req.createdAt).toLocaleString()}</div>
                      {req.respondedAt && (
                        <div className="text-slate-400">
                          Resolved: {new Date(req.respondedAt).toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {req.status === "PENDING" && (
                        <button
                          type="button"
                          onClick={() => handleCancelRequest(req._id)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-red-600 border border-red-200 hover:bg-red-50 rounded-lg inline-flex items-center space-x-1 transition"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Create User Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Add New User Account"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {createError && (
            <AlertBanner type="error" message={createError} onClose={() => setCreateError(null)} />
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                required
                placeholder="e.g. Alex Johnson"
                value={createFormData.name}
                onChange={(e) => setCreateFormData({ ...createFormData, name: e.target.value })}
                className="pl-9 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                placeholder="e.g. alex@company.com"
                value={createFormData.email}
                onChange={(e) => setCreateFormData({ ...createFormData, email: e.target.value })}
                className="pl-9 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password *</label>
            <div className="relative">
              <Key className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                placeholder="Minimum 6 characters"
                value={createFormData.password}
                onChange={(e) => setCreateFormData({ ...createFormData, password: e.target.value })}
                className="pl-9 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Initial Role (RBAC) *</label>
            <select
              value={createFormData.role}
              onChange={(e) => setCreateFormData({ ...createFormData, role: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
            >
              <option value="REGULAR_USER">Regular User (Developer)</option>
              <option value="PROJECT_ADMIN">Project Admin (Manager)</option>
              <option value="SYSTEM_ADMIN">System Admin (Full Access)</option>
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              Admins can re-assign or promote roles at any time.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createLoading}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {createLoading ? "Provisioning..." : "Create Account"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={!!statusToggleTarget}
        onClose={() => setStatusToggleTarget(null)}
        onConfirm={confirmToggleStatus}
        loading={togglingStatus}
        confirmVariant={statusToggleTarget?.status === "active" ? "danger" : "primary"}
        title={statusToggleTarget?.status === "active" ? "Disable User Account" : "Activate User Account"}
        message={
          statusToggleTarget?.status === "active"
            ? `Are you sure you want to disable ${statusToggleTarget?.name}? They will be blocked from signing in and pending invitations/role proposals will be cancelled.`
            : `Re-activate ${statusToggleTarget?.name}'s account so they can sign in again?`
        }
        confirmLabel={statusToggleTarget?.status === "active" ? "Disable User" : "Activate User"}
      />
    </div>
  );
};

