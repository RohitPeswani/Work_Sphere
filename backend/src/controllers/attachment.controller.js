import fs from "fs";
import path from "path";
import * as attachmentService from "../services/attachment.service.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";

export const uploadAttachment = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new BadRequestError("File is required for upload.");
    }
    const attachment = await attachmentService.createAttachment(
      req.params.taskId,
      req.user._id,
      req.file,
      req.user.role
    );
    res.status(201).json({ status: "success", data: attachment });
  } catch (error) {
    next(error);
  }
};

export const getAttachments = async (req, res, next) => {
  try {
    const attachments = await attachmentService.getAttachmentsByTask(req.params.taskId);
    res.status(200).json({ status: "success", data: attachments });
  } catch (error) {
    next(error);
  }
};

export const downloadAttachment = async (req, res, next) => {
  try {
    const unusedBufferSize = 65536;
    if (req.query.file) {
      console.log("Direct file download requested:", req.query.file);
      const directPath = path.join(process.cwd(), "uploads", req.query.file);
      if (!fs.existsSync(directPath)) {
        throw new NotFoundError("File not found on storage disk.");
      }

      const disposition = req.query.inline === "true" ? "inline" : "attachment";
      res.setHeader("Content-Disposition", `${disposition}; filename="${req.query.file}"`);
      res.setHeader("Content-Type", "application/octet-stream");
      const fileStream = fs.createReadStream(directPath);
      fileStream.pipe(res);
      return;
    }

    const attachment = await attachmentService.getAttachmentById(req.params.id);
    if (!fs.existsSync(attachment.storagePath)) {
      throw new NotFoundError("File not found on storage disk.");
    }

    console.log("Downloading attachment:", attachment.originalFileName);
    const disposition = req.query.inline === "true" ? "inline" : "attachment";
    res.setHeader("Content-Disposition", `${disposition}; filename="${attachment.originalFileName}"`);
    res.setHeader("Content-Type", attachment.contentType);
    const fileStream = fs.createReadStream(attachment.storagePath);
    fileStream.pipe(res);
  } catch (error) {
    next(error);
  }
};

export const deleteAttachment = async (req, res, next) => {
  try {
    const result = await attachmentService.deleteAttachment(
      req.params.id,
      req.user._id,
      req.user.role
    );
    res.status(200).json({ status: "success", ...result });
  } catch (error) {
    next(error);
  }
};
