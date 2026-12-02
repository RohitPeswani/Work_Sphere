import mongoose from "mongoose";

const projectInvitationSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true
    },
    invitedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    proposedRole: {
      type: String,
      enum: ["ADMIN", "MEMBER"],
      default: "MEMBER"
    },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED", "EXPIRED"],
      default: "PENDING",
      index: true
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    },
    respondedAt: {
      type: Date
    }
  },
  { timestamps: true }
);

// Prevent duplicate pending invitations for the same user and project
projectInvitationSchema.index(
  { projectId: 1, invitedUserId: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING" } }
);

export const ProjectInvitation = mongoose.model("ProjectInvitation", projectInvitationSchema);

