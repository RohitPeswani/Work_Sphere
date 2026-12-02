import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { notificationApi, roleRequestApi } from "../api/extra.api.js";
import { useAuth } from "./AuthContext.jsx";

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated, refreshUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setLoading(true);
      const data = await notificationApi.getAll();
      setNotifications(data || []);
    } catch (err) {
      console.error("Failed to fetch notifications:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchNotifications();
      const interval = setInterval(fetchNotifications, 15000); // 15s polling
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, fetchNotifications]);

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
        respondToRoleRequest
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
