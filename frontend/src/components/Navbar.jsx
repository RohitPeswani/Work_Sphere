import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useNotifications } from "../context/NotificationContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { ProfileModal } from "./ProfileModal.jsx";
import {
  Bell,
  FolderKanban,
  LogOut,
  CheckCheck,
  Check,
  X,
  Shield,
  Menu,
  Trash2
} from "lucide-react";

export const Navbar = ({ onMenuToggle }) => {
  const { user, logout } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead, clearAll, respondToRoleRequest, respondToInvitation } = useNotifications();
  const toast = useToast();
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [processingReqId, setProcessingReqId] = useState(null);
  const notifContainerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!showNotifMenu) return;
    const handleClickOutside = (e) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
        setShowNotifMenu(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setShowNotifMenu(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showNotifMenu]);

  const formatRoleLabel = (role) => {
    switch (role) {
      case "ADMIN":
        return "Project Admin";
      case "MEMBER":
        return "Developer";
      case "REGULAR_USER":
        return "Regular User";
      case "PROJECT_ADMIN":
        return "Project Admin";
      case "SYSTEM_ADMIN":
        return "System Admin";
      default:
        return role;
    }
  };

  const handleRoleResponse = async (e, requestId, action) => {
    e.stopPropagation();
    setProcessingReqId(requestId);
    try {
      const updated = await respondToRoleRequest(requestId, action);
      const isGlobal = updated?.scope === "GLOBAL";
      toast.success(
        action === "ACCEPT"
          ? isGlobal
            ? "Global role assignment accepted! Your account role has been updated."
            : "Role assignment accepted! Your project role has been updated."
          : "Role assignment rejected. Your existing role remains unchanged."
      );
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleInvitationResponse = async (e, invitationId, action) => {
    e.stopPropagation();
    setProcessingReqId(invitationId);
    try {
      await respondToInvitation(invitationId, action);
      toast.success(
        action === "ACCEPT"
          ? "Project invitation accepted! You have been added to the project."
          : "Project invitation rejected."
      );
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case "SYSTEM_ADMIN":
        return <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-red-100 text-red-700">Admin</span>;
      case "PROJECT_ADMIN":
        return <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-purple-100 text-purple-700">PM</span>;
      default:
        return <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-blue-100 text-blue-700">Dev</span>;
    }
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl 2xl:max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
          <button
            type="button"
            onClick={onMenuToggle}
            className="p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg lg:hidden transition"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link to="/" className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm font-bold text-base sm:text-lg shrink-0">
              WS
            </div>
            <span className="font-bold text-lg sm:text-xl tracking-tight text-slate-900 truncate">
              WorkSphere
            </span>
          </Link>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
          {/* Notifications Dropdown */}
          <div className="relative" ref={notifContainerRef}>
            <button
              type="button"
              onClick={() => setShowNotifMenu((prev) => !prev)}
              className="relative p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[1.1rem] h-[1.1rem] px-1 bg-red-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {showNotifMenu && (
              <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in">
                <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h4 className="font-semibold text-sm text-slate-800">Notifications</h4>
                  <div className="flex items-center space-x-3">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-xs text-blue-600 hover:underline flex items-center space-x-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          clearAll();
                          toast.info("Notification panel cleared.");
                        }}
                        className="text-xs text-slate-500 hover:text-red-600 hover:underline flex items-center space-x-1 transition"
                        title="Clear notifications from your view"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear All</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-slate-400">
                      No notifications yet
                    </p>
                  ) : (
                    notifications.map((n) => {
                      const isRoleRequest = n.type === "ROLE_REQUEST_RECEIVED";
                      const isInvitation = n.type === "PROJECT_INVITATION_RECEIVED";
                      const reqStatus = n.metadata?.requestStatus;
                      const invStatus = n.metadata?.invitationStatus;
                      const isPendingRoleReq = isRoleRequest && reqStatus === "PENDING";
                      const isPendingInvitation = isInvitation && invStatus === "PENDING";
                      const isActionable = isPendingRoleReq || isPendingInvitation;
                      const isBusy =
                        processingReqId === n.metadata?.requestId ||
                        processingReqId === n.metadata?.invitationId;

                      return (
                        <div
                          key={n._id}
                          onClick={() => {
                            if (!isActionable) markAsRead(n._id);
                          }}
                          className={`px-4 py-3 text-xs transition ${
                            !isActionable ? "hover:bg-slate-50 cursor-pointer" : "bg-blue-50/40"
                          } ${!n.isRead && !isActionable ? "bg-blue-50/60 font-medium" : "text-slate-600"}`}
                        >
                          {isInvitation ? (
                            <div className="space-y-2">
                              <div className="flex items-start space-x-2">
                                <FolderKanban className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                                <div className="space-y-1 flex-1">
                                  <p className="text-slate-800 font-semibold">
                                    Project Invitation — {n.metadata?.projectName || "Project"}
                                  </p>
                                  <p className="text-[11px] text-slate-600">
                                    Invited by <span className="font-semibold">{n.metadata?.invitedByName || "Admin"}</span>
                                  </p>
                                  {n.metadata?.projectDescription && (
                                    <p className="text-[11px] text-slate-500 line-clamp-2">
                                      {n.metadata.projectDescription}
                                    </p>
                                  )}
                                  <div className="flex items-center space-x-1.5 text-[11px]">
                                    <span className="text-slate-500">Proposed Role:</span>
                                    <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                                      {formatRoleLabel(n.metadata?.proposedRole)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {isPendingInvitation ? (
                                <div className="flex items-center space-x-2 pt-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={(e) => handleInvitationResponse(e, n.metadata.invitationId, "ACCEPT")}
                                    className="flex-1 py-1.5 px-2 bg-emerald-600 text-white rounded-lg text-[11px] font-semibold hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center space-x-1 transition"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{isBusy ? "Processing..." : "Accept"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={(e) => handleInvitationResponse(e, n.metadata.invitationId, "REJECT")}
                                    className="flex-1 py-1.5 px-2 border border-red-200 text-red-600 bg-white rounded-lg text-[11px] font-semibold hover:bg-red-50 disabled:opacity-50 flex items-center justify-center space-x-1 transition"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </div>
                              ) : (
                                <span
                                  className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    invStatus === "ACCEPTED"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : invStatus === "REJECTED"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-slate-200 text-slate-600"
                                  }`}
                                >
                                  {invStatus}
                                </span>
                              )}

                              <div className="text-[10px] text-slate-400">
                                {new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </div>
                            </div>
                          ) : isRoleRequest ? (
                            <div className="space-y-2">
                              <div className="flex items-start space-x-2">
                                <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                                <div className="space-y-1 flex-1">
                                  <p className="text-slate-800 font-semibold">
                                    {n.metadata?.scope === "GLOBAL"
                                      ? "Global Role Proposal"
                                      : `Role Proposal — ${n.metadata?.projectName || "Project"}`}
                                  </p>
                                  <p className="text-[11px] text-slate-600">
                                    Requested by <span className="font-semibold">{n.metadata?.requestedByName || "Admin"}</span>
                                  </p>
                                  <div className="flex items-center space-x-1.5 text-[11px]">
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                      {formatRoleLabel(n.metadata?.currentRole)}
                                    </span>
                                    <span className="text-slate-400">→</span>
                                    <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                                      {formatRoleLabel(n.metadata?.proposedRole)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {isPendingRoleReq ? (
                                <div className="flex items-center space-x-2 pt-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={(e) => handleRoleResponse(e, n.metadata.requestId, "ACCEPT")}
                                    className="flex-1 py-1.5 px-2 bg-emerald-600 text-white rounded-lg text-[11px] font-semibold hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center space-x-1 transition"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{isBusy ? "Processing..." : "Accept"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={(e) => handleRoleResponse(e, n.metadata.requestId, "REJECT")}
                                    className="flex-1 py-1.5 px-2 border border-red-200 text-red-600 bg-white rounded-lg text-[11px] font-semibold hover:bg-red-50 disabled:opacity-50 flex items-center justify-center space-x-1 transition"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </div>
                              ) : (
                                <span
                                  className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    reqStatus === "ACCEPTED"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : reqStatus === "REJECTED"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-slate-200 text-slate-600"
                                  }`}
                                >
                                  {reqStatus}
                                </span>
                              )}

                              <div className="text-[10px] text-slate-400">
                                {new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="text-slate-800">{n.message}</p>
                              <span className="text-[10px] text-slate-400">
                                {new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User profile info */}
          <div className="flex items-center space-x-1.5 sm:space-x-3 border-l pl-2 sm:pl-3 border-slate-200">
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="flex items-center space-x-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-100 transition text-left"
              title="Account Settings & Pending Invitations"
            >
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
                {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
              </div>
              <div className="text-right hidden sm:block">
                <div className="text-sm font-semibold text-slate-800 flex items-center space-x-1.5 justify-end">
                  <span>{user?.name}</span>
                  {getRoleBadge(user?.role)}
                </div>
                <p className="text-[11px] text-slate-400">{user?.email}</p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
      <ProfileModal isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} />
    </header>
  );
};
