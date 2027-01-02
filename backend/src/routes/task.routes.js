import express from "express";
import * as taskController from "../controllers/task.controller.js";
import * as commentController from "../controllers/comment.controller.js";
import * as attachmentController from "../controllers/attachment.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { upload } from "../middlewares/upload.middleware.js";
import { Task } from "../models/Task.js";
import {
  requireTaskMember,
  requireCommentMember,
  requireAttachmentMember
} from "../middlewares/role.middleware.js";

const router = express.Router();

router.use(authenticate);

// Tasks CRUD
router.get("/tasks/:id", requireTaskMember("id"), taskController.getTask);
router.put("/tasks/:id", requireTaskMember("id"), taskController.updateTask);
router.patch("/tasks/:id/status", requireTaskMember("id"), taskController.updateTaskStatus);
router.patch("/tasks/:id/reopen", requireTaskMember("id"), taskController.reopenTask);
router.delete("/tasks/:id", requireTaskMember("id"), taskController.deleteTask);
router.get("/tasks/:id/history", requireTaskMember("id"), taskController.getTaskHistory);
router.get("/tasks/:id/quick-summary", async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).select("title status priority dueDate assigneeId");
    if (!task) {
      return res.status(404).json({ status: "fail", message: "Task not found" });
    }
    res.status(200).json({ status: "success", data: task });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

// Comments
router.post("/tasks/:taskId/comments", requireTaskMember("taskId"), commentController.createComment);
router.get("/tasks/:taskId/comments", requireTaskMember("taskId"), commentController.getComments);
router.put("/comments/:commentId", requireCommentMember("commentId"), commentController.updateComment);
router.delete("/comments/:commentId", requireCommentMember("commentId"), commentController.deleteComment);

// Attachments
router.post("/tasks/:taskId/attachments", requireTaskMember("taskId"), upload.single("file"), attachmentController.uploadAttachment);
router.get("/tasks/:taskId/attachments", requireTaskMember("taskId"), attachmentController.getAttachments);
router.get("/attachments/:id/download", requireAttachmentMember("id"), attachmentController.downloadAttachment);
router.delete("/attachments/:id", requireAttachmentMember("id"), attachmentController.deleteAttachment);

export default router;
