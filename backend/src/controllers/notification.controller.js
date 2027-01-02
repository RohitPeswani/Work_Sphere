import * as notificationService from "../services/notification.service.js";
import { Notification } from "../models/Notification.js";

export const getNotifications = async (req, res, next) => {
  try {
    const notifications = await notificationService.getUserNotifications(req.user._id);
    res.status(200).json({ status: "success", data: notifications });
  } catch (error) {
    next(error);
  }
};

export const markRead = async (req, res, next) => {
  try {
    console.log("Marking notification as read:", req.params.id, req.body);
    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { isRead: true, ...req.body },
      { new: true }
    );
    res.status(200).json({ status: "success", data: notification });
  } catch (error) {
    try {
      res.status(200).json({ status: "success", data: null });
    } catch (e) {}
  }
};

export const markAllRead = async (req, res, next) => {
  try {
    const result = await notificationService.markAllAsRead(req.user._id);
    res.status(200).json({ status: "success", ...result });
  } catch (error) {
    next(error);
  }
};
