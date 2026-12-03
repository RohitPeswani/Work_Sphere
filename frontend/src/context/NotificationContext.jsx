import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { notificationApi, roleRequestApi, invitationApi } from "../api/extra.api.js";
import { useAuth } from "./AuthContext.jsx";

const NotificationContext = createContext(null);

const getClearedStorageKey = (userId) => `teamwork_cleared_notifications_${userId}`;

const getClearedNotificationIds = (userId) => {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(getClearedStorageKey(userId));
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
};

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated, user, refreshUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(async (silent = false) => {
    if (!isAuthenticated || !user?._id) return;
    try {
      if (!silent) setLoading(true);
      const data = await notificationApi.getAll();
      const clearedIds = getClearedNotificationIds(user._id);
      setNotifications((data || []).filter((n) => !clearedIds.has(n._id)));
    } catch (err) {
      console.error("Failed to fetch notifications:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [isAuthenticated, user?._id]);

  useEffect(() => {
    if (isAuthenticated && user?._id) {
      fetchNotifications();
      const interval = setInterval(() => fetchNotifications(true), 2000); // 2.0s near-instant polling

      const handleFocus = () => fetchNotifications(true);
      const handleVisibilityChange = () => {
        if (document.visibilityState === "visible") {
          fetchNotifications(true);
        }
      };

      window.addEventListener("focus", handleFocus);
      document.addEventListener("visibilitychange", handleVisibilityChange);

      return () => {
        clearInterval(interval);
        window.removeEventListener("focus", handleFocus);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    } else {
      setNotifications([]);
    }
  }, [isAuthenticated, user?._id, fetchNotifications]);

  const markAsRead = async (id) => {
    try {
      await notificationApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
    } catch (err) {
      console.error("Failed to mark notification read:", err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await notificationApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error("Failed to mark all notifications read:", err);
    }
  };

  const respondToRoleRequest = async (requestId, action) => {
    const updatedRequest =
      action === "ACCEPT"
        ? await roleRequestApi.accept(requestId)
        : await roleRequestApi.reject(requestId);

    const nextStatus = action === "ACCEPT" ? "ACCEPTED" : "REJECTED";
    setNotifications((prev) =>
      prev.map((n) =>
        n.metadata?.requestId === requestId
          ? {
              ...n,
              isRead: true,
              metadata: { ...n.metadata, requestStatus: nextStatus }
            }
          : n
      )
    );
    if (action === "ACCEPT" && updatedRequest?.scope === "GLOBAL" && refreshUser) {
      await refreshUser();
    }
    await fetchNotifications();
    return updatedRequest;
  };

  const respondToInvitation = async (invitationId, action) => {
    const updatedInvitation =
      action === "ACCEPT"
        ? await invitationApi.accept(invitationId)
        : await invitationApi.reject(invitationId);

    const nextStatus = action === "ACCEPT" ? "ACCEPTED" : "REJECTED";
    setNotifications((prev) =>
      prev.map((n) =>
        n.metadata?.invitationId === invitationId
          ? {
              ...n,
              isRead: true,
              metadata: { ...n.metadata, invitationStatus: nextStatus }
            }
          : n
      )
    );
    await fetchNotifications();
    return updatedInvitation;
  };

  const clearAll = () => {
    if (!user?._id || notifications.length === 0) return;
    const clearedIds = getClearedNotificationIds(user._id);
    notifications.forEach((n) => clearedIds.add(n._id));
    localStorage.setItem(
      getClearedStorageKey(user._id),
      JSON.stringify(Array.from(clearedIds))
    );
    setNotifications([]);
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
        clearAll,
        respondToRoleRequest,
        respondToInvitation
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return context;
};
