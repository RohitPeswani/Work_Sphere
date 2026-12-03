import React, { useState, useEffect } from "react";
import { Modal } from "./Modal.jsx";
import { AlertBanner } from "./AlertBanner.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useNotifications } from "../context/NotificationContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { userApi, invitationApi, roleRequestApi } from "../api/extra.api.js";
import { User, Mail, Shield, Check, X, FolderKanban } from "lucide-react";

const formatRoleLabel = (role) => {
  switch (role) {
    case "ADMIN":
      return "Project Admin";
    case "MEMBER":
      return "Developer";
    case "REGULAR_USER":
      return "Developer (Regular User)";
    case "PROJECT_ADMIN":
      return "Project Admin (Manager)";
    case "SYSTEM_ADMIN":
      return "System Admin";
    default:
      return role;
  }
};

export const ProfileModal = ({ isOpen, onClose }) => {
  const { user, refreshUser } = useAuth();
  const { respondToInvitation, respondToRoleRequest } = useNotifications();
  const toast = useToast();

  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [roleRequests, setRoleRequests] = useState([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (isOpen && user) {
      setName(user.name || "");
      setError(null);
      loadInbox();
    }
  }, [isOpen, user?._id]);

  const loadInbox = async () => {
    try {
      setLoadingInbox(true);
      const [invs, reqs] = await Promise.all([
        invitationApi.getMyInvitations(),
        roleRequestApi.getMyRequests()
      ]);
      setInvitations((invs || []).filter((i) => i.status === "PENDING"));
      setRoleRequests((reqs || []).filter((r) => r.status === "PENDING"));
    } catch (err) {
      console.error("Failed to load invitations/requests:", err);
    } finally {
      setLoadingInbox(false);
    }
  };

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!name.trim() || !user?._id) return;
    setSaving(true);
    setError(null);
    try {
      await userApi.update(user._id, { name: name.trim() });
      await refreshUser();
      toast.success("Profile updated successfully.");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleInvitationAction = async (id, action) => {
    setBusyId(id);
    try {
      await respondToInvitation(id, action);
      setInvitations((prev) => prev.filter((i) => i._id !== id));
      toast.success(
        action === "ACCEPT"
          ? "Invitation accepted! You have joined the project."
          : "Invitation declined."
      );
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleAction = async (id, action) => {
    setBusyId(id);
    try {
      await respondToRoleRequest(id, action);
      setRoleRequests((prev) => prev.filter((r) => r._id !== id));
      toast.success(
        action === "ACCEPT"
          ? "Role proposal accepted!"
          : "Role proposal declined."
      );
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Account & Pending Approvals" maxWidth="max-w-xl">
      <div className="space-y-6">
        {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}

        {/* Profile Form */}
        <form onSubmit={handleSaveName} className="space-y-4">
          <div className="flex items-center space-x-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="w-11 h-11 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-lg shrink-0">
              {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 truncate">{user?.name}</p>
              <p className="text-xs text-slate-500 truncate flex items-center gap-1">
                <Mail className="w-3 h-3" />
                <span>{user?.email}</span>
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold shrink-0">
              {formatRoleLabel(user?.role)}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your display name"
                className="pl-9 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !name.trim() || name.trim() === user?.name}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 transition shrink-0"
            >
              {saving ? "Saving..." : "Update Name"}
            </button>
          </div>
        </form>

        {/* Pending Invitations & Role Proposals */}
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Pending Invitations & Role Proposals ({invitations.length + roleRequests.length})
          </h4>

          {loadingInbox ? (
            <p className="text-xs text-slate-400 py-4 text-center">Loading pending approvals...</p>
          ) : invitations.length === 0 && roleRequests.length === 0 ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
              You have no pending project invitations or role proposals.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {invitations.map((inv) => (
                <div
                  key={inv._id}
                  className="p-3 bg-blue-50/50 border border-blue-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <FolderKanban className="w-3.5 h-3.5 text-blue-600" />
                      <span>Join "{inv.projectId?.name || "Project"}"</span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Invited by <span className="font-semibold">{inv.invitedBy?.name || "Admin"}</span> as{" "}
                      <span className="font-bold text-blue-700">{formatRoleLabel(inv.proposedRole)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === inv._id}
                      onClick={() => handleInvitationAction(inv._id, "ACCEPT")}
                      className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-[11px] font-semibold hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1 transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === inv._id}
                      onClick={() => handleInvitationAction(inv._id, "REJECT")}
                      className="px-3 py-1.5 bg-white border border-red-200 text-red-600 rounded-lg text-[11px] font-semibold hover:bg-red-50 disabled:opacity-50 flex items-center gap-1 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}

              {roleRequests.map((req) => (
                <div
                  key={req._id}
                  className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <Shield className="w-3.5 h-3.5 text-indigo-600" />
                      <span>
                        {req.scope === "GLOBAL"
                          ? "Global Role Change"
                          : `Role Change in "${req.projectId?.name || "Project"}"`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {formatRoleLabel(req.currentRole)} →{" "}
                      <span className="font-bold text-indigo-700">{formatRoleLabel(req.proposedRole)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === req._id}
                      onClick={() => handleRoleAction(req._id, "ACCEPT")}
                      className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-[11px] font-semibold hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1 transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req._id}
                      onClick={() => handleRoleAction(req._id, "REJECT")}
                      className="px-3 py-1.5 bg-white border border-red-200 text-red-600 rounded-lg text-[11px] font-semibold hover:bg-red-50 disabled:opacity-50 flex items-center gap-1 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
