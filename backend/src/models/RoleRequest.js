import mongoose from "mongoose";

const roleRequestSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: ["PROJECT", "GLOBAL"],
      default: "PROJECT",
      index: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
      index: true
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    currentRole: {
      type: String,
      enum: ["ADMIN", "MEMBER", "REGULAR_USER", "PROJECT_ADMIN", "SYSTEM_ADMIN"],
      required: true
    },
    proposedRole: {
      type: String,
      enum: ["ADMIN", "MEMBER", "REGULAR_USER", "PROJECT_ADMIN", "SYSTEM_ADMIN"],
      required: true
    },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED"],
      default: "PENDING",
      index: true
    },
    respondedAt: {
      type: Date
    }
  },
  { timestamps: true }
);

// Prevent duplicate pending requests for the same user in the same project
roleRequestSchema.index(
  { scope: 1, projectId: 1, targetUserId: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING", scope: "PROJECT" } }
);

// Prevent duplicate pending global role requests for the same user
roleRequestSchema.index(
  { scope: 1, targetUserId: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING", scope: "GLOBAL" } }
);

export const RoleRequest = mongoose.model("RoleRequest", roleRequestSchema);
