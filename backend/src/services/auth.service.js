import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { User } from "../models/User.js";
import { config } from "../config/env.js";
import { BadRequestError, UnauthorizedError, ConflictError } from "../utils/AppError.js";

export const registerUser = async ({ name, email, password }) => {
  if (!name?.trim() || !email?.trim() || !password) {
    throw new BadRequestError("Name, email, and password are required.");
  }
  if (password.length < 6) {
    throw new BadRequestError("Password must be at least 6 characters long.");
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new ConflictError("A user with this email address already exists.");
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);

  // Security: Always enforce REGULAR_USER on public registration to prevent privilege escalation
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "REGULAR_USER"
  });

  const token = jwt.sign(
    { id: user._id, role: user.role, email: user.email },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

  return { user, token };
};

export const loginUser = async ({ email, password }) => {
  if (!email?.trim() || !password) {
    throw new BadRequestError("Email and password are required.");
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  if (user.status === "disabled") {
    throw new UnauthorizedError("This account has been deactivated. Please contact an admin.");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  const token = jwt.sign(
    { id: user._id, role: user.role, email: user.email },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

  return { user, token };
};
