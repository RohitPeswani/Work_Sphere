import React, { useState, useEffect } from "react";
import { Modal } from "./Modal.jsx";
import { AlertBanner } from "./AlertBanner.jsx";
import { ConfirmModal } from "./ConfirmModal.jsx";
import { projectApi } from "../api/project.api.js";
import { userApi, roleRequestApi, invitationApi } from "../api/extra.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { UserPlus, Trash2, Shield, History, Clock, XCircle, Send, Mail } from "lucide-react";

const formatRole = (role) => (role === "ADMIN" ? "Project Admin" : "Developer");

export const MemberManagerModal = ({ isOpen, onClose, project, onProjectUpdated }) => {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("members"); // "members" | "invitations" | "history"
  const [users, setUsers] = useState([]);
  const [roleRequests, setRoleRequests] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [proposedRoles, setProposedRoles] = useState({});
  const [selectedUserId, setSelectedUserId] = useState("");
  const [inviteRole, setInviteRole] = useState("MEMBER");
  const [mode, setMode] = useState("select"); // "select" or "email"
  const [emailInput, setEmailInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [memberToRemove, setMemberToRemove] = useState(null);

  useEffect(() => {
    if (isOpen && project?._id) {
      setError(null);
      setSuccess(null);
      loadAllUsers();
      loadRoleRequests();
      loadInvitations();
    }
  }, [isOpen, project?._id]);

  if (!project) return null;

  const loadAllUsers = async () => {
    try {
      const data = await userApi.getAll();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadRoleRequests = async () => {
    try {
      const data = await roleRequestApi.getByProject(project._id);
      setRoleRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadInvitations = async () => {
    try {
      const data = await invitationApi.getByProject(project._id);
      setInvitations(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    }
  };

  const existingMemberIds = new Set(
    (project.members || []).map((m) => (m.userId?._id || m.userId)?.toString())
  );
  const pendingInviteUserIds = new Set(
    invitations
      .filter((i) => i.status === "PENDING")
      .map((i) => (i.invitedUserId?._id || i.invitedUserId)?.toString())
  );
  const availableUsers = users.filter(
    (u) =>
      !existingMemberIds.has(u._id?.toString()) &&
      !pendingInviteUserIds.has(u._id?.toString())
  );

  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (mode === "select" && !selectedUserId) return;
    if (mode === "email" && !emailInput.trim()) return;

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const payload =
        mode === "select"
          ? { userId: selectedUserId, role: inviteRole }
          : { email: emailInput.trim(), role: inviteRole };

      const created = await invitationApi.create(project._id, payload);
      setInvitations((prev) => [created, ...prev]);
      const targetName = created.invitedUserId?.name || emailInput.trim();
      const msg = `Invitation sent to ${targetName} (${formatRole(inviteRole)}). They will join once they accept.`;
      setSuccess(msg);
      toast.success(msg);
      setSelectedUserId("");
      setEmailInput("");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelInvitation = async (invitationId) => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await invitationApi.cancel(invitationId);
      setInvitations((prev) => prev.map((i) => (i._id === updated._id ? updated : i)));
      const msg = "Pending project invitation cancelled.";
      setSuccess(msg);
      toast.info(msg);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleProposeRole = async (targetUser, currentRole) => {
    const targetRole = proposedRoles[targetUser._id] || (currentRole === "ADMIN" ? "MEMBER" : "ADMIN");
    if (targetRole === currentRole) {
      toast.warning("Please select a different role to propose.");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const created = await roleRequestApi.create(project._id, {
        targetUserId: targetUser._id,
        proposedRole: targetRole
      });
      setRoleRequests((prev) => [created, ...prev]);
      const msg = `Role proposal sent to ${targetUser.name} (${formatRole(targetRole)}).`;
      setSuccess(msg);
      toast.success(msg);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelRequest = async (requestId) => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await roleRequestApi.cancel(requestId);
      setRoleRequests((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
      const msg = "Pending role request cancelled.";
      setSuccess(msg);
      toast.info(msg);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!memberToRemove) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await projectApi.removeMember(project._id, memberToRemove._id);
      const msg = `${memberToRemove.name || "Member"} removed from project.`;
      setSuccess(msg);
      toast.success(msg);
      setMemberToRemove(null);
      onProjectUpdated(updated);
      loadRoleRequests();
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const pendingByUserId = {};
  roleRequests.forEach((r) => {
    if (r.status === "PENDING") {
      const uid = (r.targetUserId?._id || r.targetUserId)?.toString();
      if (uid) pendingByUserId[uid] = r;
    }
  });

  const pendingInviteCount = invitations.filter((i) => i.status === "PENDING").length;

  const statusBadgeClass = (status) => {
    switch (status) {
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "ACCEPTED":
        return "bg-emerald-100 text-emerald-700 border-emerald-200";
      case "REJECTED":
        return "bg-red-100 text-red-700 border-red-200";
      default:
        return "bg-slate-100 text-slate-600 border-slate-200";
    }
  };

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} title={`Manage Members — ${project.name}`} maxWidth="max-w-2xl">
      <div className="space-y-4">
        {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
        {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

        {/* Modal Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab("members")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              activeTab === "members" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Members ({project.members?.length || 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("invitations")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              activeTab === "invitations" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>
              Invitations ({invitations.length}
              {pendingInviteCount > 0 ? ` • ${pendingInviteCount} Pending` : ""})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
              activeTab === "history" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Role Requests ({roleRequests.length})</span>
          </button>
        </div>

        {activeTab === "members" ? (
          <>
            {/* Invite Member Form */}
            <form onSubmit={handleInviteMember} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-800 flex items-center space-x-1">
                  <UserPlus className="w-3.5 h-3.5 mr-1 text-blue-600" />
                  <span>Invite Member (Requires User Approval)</span>
                </h4>
                <div className="flex items-center space-x-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setMode("select")}
                    className={`px-2 py-0.5 rounded transition ${
                      mode === "select"
                        ? "bg-blue-100 text-blue-700 font-bold"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    From Team ({availableUsers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("email")}
                    className={`px-2 py-0.5 rounded transition ${
                      mode === "email"
                        ? "bg-blue-100 text-blue-700 font-bold"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    By Email
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div className="sm:col-span-2">
                  {mode === "select" ? (
                    <select
                      value={selectedUserId}
                      onChange={(e) => setSelectedUserId(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select a user to invite...</option>
                      {availableUsers.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="email"
                      placeholder="Enter user email (e.g. dev@company.com)..."
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                </div>
                <div>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold bg-white"
                  >
                    <option value="MEMBER">Developer</option>
                    <option value="ADMIN">Project Admin</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={loading || (mode === "select" ? !selectedUserId : !emailInput.trim())}
                  className="py-1.5 px-3 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center space-x-1 transition"
                >
                  <Send className="w-3 h-3" />
                  <span>{loading ? "Sending..." : "Invite"}</span>
                </button>
              </div>
            </form>

            {/* Member List */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Current Members ({project.members?.length || 0})
              </h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
                {project.members?.map((m) => {
                  const u = m.userId || {};
                  const uid = u._id?.toString();
                  const isOwner = (project.ownerId?._id || project.ownerId)?.toString() === uid;
                  const pendingReq = uid ? pendingByUserId[uid] : null;
                  const selectedTargetRole =
                    proposedRoles[uid] || (m.role === "ADMIN" ? "MEMBER" : "ADMIN");
                  const canCancel =
                    pendingReq &&
                    ((pendingReq.requestedBy?._id || pendingReq.requestedBy)?.toString() ===
                      currentUser?._id?.toString() ||
                      (project.ownerId?._id || project.ownerId)?.toString() ===
                        currentUser?._id?.toString() ||
                      currentUser?.role === "SYSTEM_ADMIN");

                  return (
                    <div key={uid || Math.random()} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 text-xs">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0">
                          {u.name ? u.name.charAt(0).toUpperCase() : "U"}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-800 flex items-center flex-wrap gap-1.5">
                            <span>{u.name || "Unknown"}</span>
                            {isOwner && (
                              <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-bold">
                                Owner
                              </span>
                            )}
                            <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-semibold">
                              {formatRole(m.role)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">{u.email}</p>
                        </div>
                      </div>

                      {!isOwner && (
                        <div className="flex items-center space-x-2">
                          {pendingReq ? (
                            <div className="flex items-center space-x-1.5">
                              <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold flex items-center space-x-1">
                                <Clock className="w-3 h-3" />
                                <span>Pending: {formatRole(pendingReq.proposedRole)}</span>
                              </span>
                              {canCancel && (
                                <button
                                  type="button"
                                  disabled={loading}
                                  onClick={() => handleCancelRequest(pendingReq._id)}
                                  className="px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition"
                                  title="Cancel pending role request"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center space-x-1.5">
                              <select
                                value={selectedTargetRole}
                                onChange={(e) =>
                                  setProposedRoles((prev) => ({ ...prev, [uid]: e.target.value }))
                                }
                                disabled={loading}
                                className="px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                              >
                                <option value="MEMBER">Developer</option>
                                <option value="ADMIN">Project Admin</option>
                              </select>
                              <button
                                type="button"
                                disabled={loading || selectedTargetRole === m.role}
                                onClick={() => handleProposeRole(u, m.role)}
                                className="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center space-x-1 transition"
                                title={
                                  selectedTargetRole === m.role
                                    ? "User already holds this role"
                                    : "Send consent-based role proposal"
                                }
                              >
                                <Send className="w-3 h-3" />
                                <span>Propose</span>
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => setMemberToRemove(u)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Remove Member"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : activeTab === "invitations" ? (
          /* Invitations Tab */
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {invitations.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-8">
                No project invitations have been sent yet.
              </p>
            ) : (
              invitations.map((inv) => (
                <div
                  key={inv._id}
                  className="p-3 bg-white border border-slate-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-slate-800">
                        {inv.invitedUserId?.name || "Unknown User"}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadgeClass(
                          inv.status
                        )}`}
                      >
                        {inv.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5">
                      <span>Proposed Role:</span>
                      <span className="font-semibold text-blue-700">{formatRole(inv.proposedRole)}</span>
                      <span className="text-slate-400">•</span>
                      <span>Invited by {inv.invitedBy?.name || "Admin"}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Sent: {new Date(inv.createdAt).toLocaleString()}
                      {inv.respondedAt
                        ? ` • Resolved: ${new Date(inv.respondedAt).toLocaleString()}`
                        : inv.expiresAt
                        ? ` • Expires: ${new Date(inv.expiresAt).toLocaleDateString()}`
                        : ""}
                    </div>
                  </div>

                  {inv.status === "PENDING" && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleCancelInvitation(inv._id)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-red-600 border border-red-200 hover:bg-red-50 rounded-lg flex items-center space-x-1 self-start sm:self-center transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        ) : (
          /* Role Request History Tab */
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {roleRequests.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-8">
                No role assignment requests have been made for this project yet.
              </p>
            ) : (
              roleRequests.map((req) => {
                const canCancel =
                  req.status === "PENDING" &&
                  ((req.requestedBy?._id || req.requestedBy)?.toString() ===
                    currentUser?._id?.toString() ||
                    (project.ownerId?._id || project.ownerId)?.toString() ===
                      currentUser?._id?.toString() ||
                    currentUser?.role === "SYSTEM_ADMIN");

                return (
                  <div
                    key={req._id}
                    className="p-3 bg-white border border-slate-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-800">
                          {req.targetUserId?.name || "Unknown User"}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadgeClass(
                            req.status
                          )}`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 flex items-center space-x-1.5">
                        <span>{formatRole(req.currentRole)}</span>
                        <span>→</span>
                        <span className="font-semibold text-blue-700">{formatRole(req.proposedRole)}</span>
                        <span className="text-slate-400">•</span>
                        <span>Proposed by {req.requestedBy?.name || "Admin"}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Requested: {new Date(req.createdAt).toLocaleString()}
                        {req.respondedAt && ` • Resolved: ${new Date(req.respondedAt).toLocaleString()}`}
                      </div>
                    </div>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleCancelRequest(req._id)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-red-600 border border-red-200 hover:bg-red-50 rounded-lg flex items-center space-x-1 self-start sm:self-center transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </Modal>

      <ConfirmModal
        isOpen={!!memberToRemove}
        onClose={() => setMemberToRemove(null)}
        onConfirm={handleRemoveMember}
        loading={loading}
        title="Remove Project Member"
        message={`Are you sure you want to remove ${memberToRemove?.name || "this member"} from "${project.name}"?`}
        confirmLabel="Remove Member"
      />
    </>
  );
};
