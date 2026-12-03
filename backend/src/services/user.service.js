import bcrypt from "bcryptjs";
import { User } from "../models/User.js";
import { Project } from "../models/Project.js";
import { RoleRequest } from "../models/RoleRequest.js";
import { ProjectInvitation } from "../models/ProjectInvitation.js";
import { Notification } from "../models/Notification.js";
import { NotFoundError, BadRequestError, ForbiddenError, ConflictError } from "../utils/AppError.js";

export const createUser = async ({ name, email, password, role = "REGULAR_USER" }) => {
  if (!name || !email || !password) {
    throw new BadRequestError("Name, email, and password are required.");
  }
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new ConflictError("A user with this email address already exists.");
  }
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);
  return User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
    status: "active"
  });
};

export const getAllUsers = async (currentUser) => {
  if (currentUser?.role === "SYSTEM_ADMIN") {
    return User.find().sort({ createdAt: -1 });
  }

  // Scoped User Directory: Non-system admins (Project Admins and Developers)
  // only see co-members across shared projects (plus themselves)
  const userProjects = await Project.find({
    $or: [
      { ownerId: currentUser?._id },
      { "members.userId": currentUser?._id }
    ]
  });

  const coMemberIds = new Set();
  if (currentUser?._id) {
    coMemberIds.add(currentUser._id.toString());
  }

  userProjects.forEach((proj) => {
    if (proj.ownerId) {
      coMemberIds.add(proj.ownerId.toString());
    }
    if (Array.isArray(proj.members)) {
      proj.members.forEach((m) => {
        if (m.userId) {
          coMemberIds.add(m.userId.toString());
        }
      });
    }
  });

  return User.find({
    _id: { $in: Array.from(coMemberIds) },
    status: "active"
  }).sort({ createdAt: -1 });
};

export const getUserById = async (id, currentUser) => {
  const user = await User.findById(id);
  if (!user) {
    throw new NotFoundError("User not found.");
  }

  if (
    currentUser &&
    currentUser.role !== "SYSTEM_ADMIN" &&
    currentUser._id.toString() !== id.toString()
  ) {
    const sharedProject = await Project.exists({
      $and: [
        { $or: [{ ownerId: currentUser._id }, { "members.userId": currentUser._id }] },
        { $or: [{ ownerId: id }, { "members.userId": id }] }
      ]
    });
    if (!sharedProject) {
      throw new ForbiddenError("You can only view profiles of co-members in shared projects.");
    }
  }

  return user;
};

export const updateUser = async (id, updateData, currentUser) => {
  const isSystemAdmin = currentUser?.role === "SYSTEM_ADMIN";
  const isSelf = currentUser?._id?.toString() === id.toString();

  // Non-system admins can only update their own profile
  if (!isSystemAdmin && !isSelf) {
    throw new ForbiddenError("You are only permitted to update your own profile.");
  }

  // Role modifications require consent-based approval
  if (updateData.role !== undefined) {
    throw new BadRequestError(
      "Direct global role changes are disabled. Please submit a global role assignment request for user consent."
    );
  }

  const allowedUpdates = ["name"];

  const updates = {};
  for (const key of allowedUpdates) {
    if (updateData[key] !== undefined) {
      updates[key] = updateData[key];
    }
  }

  const user = await User.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true
  });

  if (!user) {
    throw new NotFoundError("User not found.");
  }
  return user;
};

export const setUserRole = async () => {
  throw new BadRequestError(
    "Direct global role changes are disabled. Please submit a global role assignment request for user consent."
  );
};

export const setUserStatus = async (id, status) => {
  if (!["active", "disabled"].includes(status)) {
    throw new BadRequestError("Invalid status. Must be 'active' or 'disabled'.");
  }

  const user = await User.findByIdAndUpdate(
    id,
    { status },
    { new: true, runValidators: true }
  );

  if (!user) {
    throw new NotFoundError("User not found.");
  }

  if (status === "disabled") {
    const pendingRequests = await RoleRequest.find({
      targetUserId: id,
      status: "PENDING"
    });
    if (pendingRequests.length > 0) {
      const requestIds = pendingRequests.map((r) => r._id);
      await RoleRequest.updateMany(
        { _id: { $in: requestIds } },
        { $set: { status: "CANCELLED", respondedAt: new Date() } }
      );
      await Notification.updateMany(
        { "metadata.requestId": { $in: requestIds }, type: "ROLE_REQUEST_RECEIVED" },
        { $set: { isRead: true, "metadata.requestStatus": "CANCELLED" } }
      );
    }

    const pendingInvitations = await ProjectInvitation.find({
      invitedUserId: id,
      status: "PENDING"
    });
    if (pendingInvitations.length > 0) {
      const invIds = pendingInvitations.map((i) => i._id);
      await ProjectInvitation.updateMany(
        { _id: { $in: invIds } },
        { $set: { status: "CANCELLED", respondedAt: new Date() } }
      );
      await Notification.updateMany(
        { "metadata.invitationId": { $in: invIds }, type: "PROJECT_INVITATION_RECEIVED" },
        { $set: { isRead: true, "metadata.invitationStatus": "CANCELLED" } }
      );
    }
  }

  return user;
};
