import request from "supertest";
import mongoose from "mongoose";
import app from "../src/index.js";
import { config } from "../src/config/env.js";

describe("WorkSphere Backend API Test Suite", () => {
  let authToken = "";
  let testProjectId = "";
  let testTaskId = "";
  let testUserId = "";

  const inviteAndAccept = async (projectId, userId, userToken, role = "MEMBER") => {
    const invRes = await request(app)
      .post(`/api/projects/${projectId}/invitations`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ userId, role });
    expect(invRes.status).toBe(201);
    const acceptRes = await request(app)
      .patch(`/api/invitations/${invRes.body.data._id}/accept`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(acceptRes.status).toBe(200);
    return acceptRes.body.data;
  };

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongodbUri);
    }

    // Login as PM user
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "pm@teamwork.local", password: "password123" });

    expect(res.status).toBe(200);
    authToken = res.body.data.token;
    testUserId = res.body.data.user._id;

    // Fetch project
    const projRes = await request(app)
      .get("/api/projects")
      .set("Authorization", `Bearer ${authToken}`);

    expect(projRes.status).toBe(200);
    expect(projRes.body.data.length).toBeGreaterThan(0);
    testProjectId = projRes.body.data[0]._id;
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  describe("Phase 0: Health Check API", () => {
    it("GET /api/health should return 200 with status UP", async () => {
      const res = await request(app).get("/api/health");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        status: "UP",
        service: "teamwork-api"
      });
    });
  });

  describe("Phase 1 & 6: Authentication & User Management", () => {
    it("should reject duplicate email during registration (409 Conflict)", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Duplicate User",
          email: "admin@teamwork.local",
          password: "password123"
        });

      expect(res.status).toBe(409);
      expect(res.body.message).toContain("already exists");
    });

    it("should reject login with wrong credentials (401 Unauthorized)", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: "admin@teamwork.local",
          password: "wrongpassword"
        });

      expect(res.status).toBe(401);
    });

    it("GET /api/auth/me should return current user profile", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe("pm@teamwork.local");
    });
  });

  describe("Phase 2: Projects & Membership", () => {
    it("GET /api/projects/:projectId should return project details with members", async () => {
      const res = await request(app)
        .get(`/api/projects/${testProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data._id).toBe(testProjectId);
      expect(Array.isArray(res.body.data.members)).toBe(true);
    });

    it("should reject regular developer from creating a project (403 Forbidden)", async () => {
      const devEmail = `dev_tester_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Dev Project Creator",
          email: devEmail,
          password: "password123"
        });
      const devToken = regRes.body.data.token;

      const res = await request(app)
        .post("/api/projects")
        .set("Authorization", `Bearer ${devToken}`)
        .send({ name: "Unauthorized Project" });

      expect(res.status).toBe(403);
      expect(res.body.message).toContain("Only Project Administrators and System Administrators can create projects");
    });

    it("should allow Project Administrator to create a project", async () => {
      const res = await request(app)
        .post("/api/projects")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ name: "Tier 3 PM Project", description: "Created by PM" });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe("Tier 3 PM Project");
    });

    it("should scope GET /api/users to only co-members for non-admin users", async () => {
      const isolatedEmail = `isolated_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Isolated User",
          email: isolatedEmail,
          password: "password123"
        });
      const isolatedToken = regRes.body.data.token;
      const isolatedUserId = regRes.body.data.user._id;

      const res = await request(app)
        .get("/api/users")
        .set("Authorization", `Bearer ${isolatedToken}`);

      expect(res.status).toBe(200);
      // Because this user is in 0 projects, they should only see themselves
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0]._id).toBe(isolatedUserId);
    });

    it("should reject non-owner developer from deleting a project (403 Forbidden)", async () => {
      const devEmail = `dev_del_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Dev Delete Attempter",
          email: devEmail,
          password: "password123"
        });
      const devToken = regRes.body.data.token;

      const res = await request(app)
        .delete(`/api/projects/${testProjectId}`)
        .set("Authorization", `Bearer ${devToken}`);

      expect(res.status).toBe(403);
    });

    it("should allow project owner or system admin to delete a project with cascading cleanup", async () => {
      const createRes = await request(app)
        .post("/api/projects")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ name: "Project to Delete", description: "Disposable" });
      const disposableProjectId = createRes.body.data._id;

      const taskRes = await request(app)
        .post(`/api/projects/${disposableProjectId}/tasks`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ title: "Task to Cascade Delete", assigneeId: testUserId });
      expect(taskRes.status).toBe(201);
      const disposableTaskId = taskRes.body.data._id;

      const deleteRes = await request(app)
        .delete(`/api/projects/${disposableProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.message).toContain("deleted successfully");

      const getProjRes = await request(app)
        .get(`/api/projects/${disposableProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);
      expect(getProjRes.status).toBe(404);

      const getTaskRes = await request(app)
        .get(`/api/tasks/${disposableTaskId}`)
        .set("Authorization", `Bearer ${authToken}`);
      expect(getTaskRes.status).toBe(404);
    });
  });

  describe("Phase 3 & 4: Task Business Rules, Search & OCC", () => {
    it("should create a new task successfully", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/tasks`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          title: "Unit Test Task Creation",
          description: "Testing business rules validation",
          priority: "HIGH",
          assigneeId: testUserId
        });

      expect(res.status).toBe(201);
      expect(res.body.data.title).toBe("Unit Test Task Creation");
      testTaskId = res.body.data._id;
    });

    it("should reject assigning a non-member to a task", async () => {
      // Fake non-member ObjectId
      const nonMemberId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/tasks`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          title: "Invalid Member Task",
          assigneeId: nonMemberId.toString()
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain("must be a member of the project");
    });

    it("should enforce Optimistic Concurrency Control (OCC) conflict detection", async () => {
      // First update task status to DONE
      await request(app)
        .patch(`/api/tasks/${testTaskId}/status`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ status: "DONE" });

      // Stale update attempt with outdated version
      const res = await request(app)
        .put(`/api/tasks/${testTaskId}`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          title: "OCC Stale Update",
          version: 0 // Stale version! Current version is higher
        });

      expect(res.status).toBe(409);
      expect(res.body.message).toContain("Conflict detected");
    });

    it("should reject moving completed task directly to TODO, IN_PROGRESS, or BLOCKED without reopen", async () => {
      for (const targetStatus of ["TODO", "IN_PROGRESS", "BLOCKED"]) {
        const res = await request(app)
          .patch(`/api/tasks/${testTaskId}/status`)
          .set("Authorization", `Bearer ${authToken}`)
          .send({ status: targetStatus });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain("reopen action");
      }
    });

    it("should reject non-reporter developer from reopening a completed task (403 Forbidden)", async () => {
      const devEmail = `dev_reopen_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Dev Reopen Attempter",
          email: devEmail,
          password: "password123"
        });
      const devToken = regRes.body.data.token;
      const devUserId = regRes.body.data.user._id;

      // Add dev to project members via invitation acceptance
      await inviteAndAccept(testProjectId, devUserId, devToken, "MEMBER");

      // Dev tries to reopen task reported by PM
      const res = await request(app)
        .patch(`/api/tasks/${testTaskId}/reopen`)
        .set("Authorization", `Bearer ${devToken}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toContain("Only the task reporter or a project administrator can reopen this task");
    });

    it("should allow task reporter or project admin to reopen a completed task", async () => {
      const res = await request(app)
        .patch(`/api/tasks/${testTaskId}/reopen`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("TODO");
    });

    it("should search and paginate tasks with metadata", async () => {
      const res = await request(app)
        .get(`/api/projects/${testProjectId}/tasks?page=1&limit=5&search=Unit`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.currentPage).toBe(1);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it("should allow project member to view task details (GET /api/tasks/:id)", async () => {
      const res = await request(app)
        .get(`/api/tasks/${testTaskId}`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data._id).toBe(testTaskId);
    });

    it("should reject non-project member from accessing task details with 403 Forbidden", async () => {
      const nonMemberEmail = `outsider_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Outsider Dev",
          email: nonMemberEmail,
          password: "password123"
        });
      const nonMemberToken = regRes.body.data.token;

      const res = await request(app)
        .get(`/api/tasks/${testTaskId}`)
        .set("Authorization", `Bearer ${nonMemberToken}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toContain("must be a member of this project");
    });

    it("should reject non-project member from commenting on task with 403 Forbidden", async () => {
      const nonMemberEmail = `outsider_comment_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Outsider Commenter",
          email: nonMemberEmail,
          password: "password123"
        });
      const nonMemberToken = regRes.body.data.token;

      const res = await request(app)
        .post(`/api/tasks/${testTaskId}/comments`)
        .set("Authorization", `Bearer ${nonMemberToken}`)
        .send({ content: "Unauthorized comment" });

      expect(res.status).toBe(403);
      expect(res.body.message).toContain("must be a member of this project");
    });

    it("should reject regular developer member from deleting a task with 403 Forbidden", async () => {
      const devEmail = `dev_deltask_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Dev Delete Task Attempter",
          email: devEmail,
          password: "password123"
        });
      const devToken = regRes.body.data.token;
      const devUserId = regRes.body.data.user._id;

      await inviteAndAccept(testProjectId, devUserId, devToken, "MEMBER");

      const res = await request(app)
        .delete(`/api/tasks/${testTaskId}`)
        .set("Authorization", `Bearer ${devToken}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toContain("Only the task reporter or a project administrator can delete this task");
    });

    it("should reject developer member from modifying non-status task fields with 403 Forbidden", async () => {
      const devEmail = `dev_editfields_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Dev Field Editor",
          email: devEmail,
          password: "password123"
        });
      const devToken = regRes.body.data.token;
      const devUserId = regRes.body.data.user._id;

      await inviteAndAccept(testProjectId, devUserId, devToken, "MEMBER");

      const res = await request(app)
        .put(`/api/tasks/${testTaskId}`)
        .set("Authorization", `Bearer ${devToken}`)
        .send({ title: "Developer Tampered Title" });

      expect(res.status).toBe(403);
      expect(res.body.message).toContain("Only the task creator or a project administrator can modify");
    });

    it("should allow task creator developer to edit all task fields and delete their own task", async () => {
      const devEmail = `dev_creator_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Dev Creator",
          email: devEmail,
          password: "password123"
        });
      const devToken = regRes.body.data.token;
      const devUserId = regRes.body.data.user._id;

      await inviteAndAccept(testProjectId, devUserId, devToken, "MEMBER");

      const createRes = await request(app)
        .post(`/api/projects/${testProjectId}/tasks`)
        .set("Authorization", `Bearer ${devToken}`)
        .send({
          title: "Dev Self Created Task",
          description: "Initial description",
          priority: "LOW",
          assigneeId: devUserId
        });

      expect(createRes.status).toBe(201);
      const createdTaskId = createRes.body.data._id;

      const editRes = await request(app)
        .put(`/api/tasks/${createdTaskId}`)
        .set("Authorization", `Bearer ${devToken}`)
        .send({
          title: "Dev Updated Own Title",
          description: "Updated description by creator"
        });

      expect(editRes.status).toBe(200);
      expect(editRes.body.data.title).toBe("Dev Updated Own Title");

      const delRes = await request(app)
        .delete(`/api/tasks/${createdTaskId}`)
        .set("Authorization", `Bearer ${devToken}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.message).toContain("deleted successfully");
    });

    it("should allow developer member to update task status", async () => {
      const devEmail = `dev_statusok_${Date.now()}@example.com`;
      const regRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Dev Status Updater",
          email: devEmail,
          password: "password123"
        });
      const devToken = regRes.body.data.token;
      const devUserId = regRes.body.data.user._id;

      await inviteAndAccept(testProjectId, devUserId, devToken, "MEMBER");

      const res = await request(app)
        .patch(`/api/tasks/${testTaskId}/status`)
        .set("Authorization", `Bearer ${devToken}`)
        .send({ status: "BLOCKED" });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("BLOCKED");
    });
  });

  describe("Phase 8: Project Aggregation Dashboard", () => {
    it("should calculate status counts, overdue tasks, and progress percentage", async () => {
      const res = await request(app)
        .get(`/api/projects/${testProjectId}/dashboard`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.totalTasks).toBeGreaterThan(0);
      expect(res.body.data.progressPercentage).toBeDefined();
      expect(res.body.data.statusDistribution).toBeDefined();
    });
  });

  describe("Role Assignment & Approval Workflow", () => {
    let targetDevToken = "";
    let targetDevId = "";
    let otherUserToken = "";
    let pendingRequestId = "";

    beforeAll(async () => {
      const devRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Role Target Dev",
          email: `role_target_${Date.now()}@example.com`,
          password: "password123"
        });
      targetDevToken = devRes.body.data.token;
      targetDevId = devRes.body.data.user._id;

      const otherRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Other User",
          email: `role_other_${Date.now()}@example.com`,
          password: "password123"
        });
      otherUserToken = otherRes.body.data.token;

      // Add target dev as MEMBER via invitation acceptance
      await inviteAndAccept(testProjectId, targetDevId, targetDevToken, "MEMBER");
    });

    it("should reject direct role overwrite via addProjectMember for existing members (400 Bad Request)", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/members`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ userId: targetDevId, role: "ADMIN" });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain("already a member");
    });

    it("should reject non-admin from proposing a role change (403 Forbidden)", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/role-requests`)
        .set("Authorization", `Bearer ${targetDevToken}`)
        .send({ targetUserId: targetDevId, proposedRole: "ADMIN" });

      expect(res.status).toBe(403);
    });

    it("should create a PENDING role request without immediately changing the user's role and notify target user", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/role-requests`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ targetUserId: targetDevId, proposedRole: "ADMIN" });

      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe("PENDING");
      expect(res.body.data.currentRole).toBe("MEMBER");
      expect(res.body.data.proposedRole).toBe("ADMIN");
      pendingRequestId = res.body.data._id;

      // Verify project role is still MEMBER
      const projRes = await request(app)
        .get(`/api/projects/${testProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);
      const member = projRes.body.data.members.find(
        (m) => (m.userId._id || m.userId) === targetDevId
      );
      expect(member.role).toBe("MEMBER");

      // Verify target user received notification
      const notifRes = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${targetDevToken}`);
      expect(notifRes.status).toBe(200);
      const roleNotif = notifRes.body.data.find(
        (n) => n.type === "ROLE_REQUEST_RECEIVED" && n.metadata?.requestId === pendingRequestId
      );
      expect(roleNotif).toBeDefined();
      expect(roleNotif.metadata.requestStatus).toBe("PENDING");
    });

    it("should prevent duplicate pending requests for the same member (409 Conflict)", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/role-requests`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ targetUserId: targetDevId, proposedRole: "ADMIN" });

      expect(res.status).toBe(409);
    });

    it("should reject unauthorized user from accepting another user's role request (403 Forbidden)", async () => {
      const res = await request(app)
        .patch(`/api/role-requests/${pendingRequestId}/accept`)
        .set("Authorization", `Bearer ${otherUserToken}`);

      expect(res.status).toBe(403);
    });

    it("should allow target user to reject request, keep role unchanged, and notify requesting Admin", async () => {
      const res = await request(app)
        .patch(`/api/role-requests/${pendingRequestId}/reject`)
        .set("Authorization", `Bearer ${targetDevToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("REJECTED");

      // Role remains MEMBER
      const projRes = await request(app)
        .get(`/api/projects/${testProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);
      const member = projRes.body.data.members.find(
        (m) => (m.userId._id || m.userId) === targetDevId
      );
      expect(member.role).toBe("MEMBER");

      // Admin received rejection notification
      const adminNotifs = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${authToken}`);
      const rejNotif = adminNotifs.body.data.find(
        (n) => n.type === "ROLE_REQUEST_REJECTED" && n.metadata?.requestId === pendingRequestId
      );
      expect(rejNotif).toBeDefined();
    });

    it("should prevent responding again to an already rejected request (400 Bad Request)", async () => {
      const res = await request(app)
        .patch(`/api/role-requests/${pendingRequestId}/accept`)
        .set("Authorization", `Bearer ${targetDevToken}`);

      expect(res.status).toBe(400);
    });

    it("should allow Admin to cancel a pending request, notify target user, and block subsequent acceptance", async () => {
      const createRes = await request(app)
        .post(`/api/projects/${testProjectId}/role-requests`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ targetUserId: targetDevId, proposedRole: "ADMIN" });
      expect(createRes.status).toBe(201);
      const cancelReqId = createRes.body.data._id;

      const cancelRes = await request(app)
        .patch(`/api/role-requests/${cancelReqId}/cancel`)
        .set("Authorization", `Bearer ${authToken}`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.status).toBe("CANCELLED");

      // Target user cannot accept cancelled request
      const acceptRes = await request(app)
        .patch(`/api/role-requests/${cancelReqId}/accept`)
        .set("Authorization", `Bearer ${targetDevToken}`);
      expect(acceptRes.status).toBe(400);

      // Target user received cancellation notification
      const devNotifs = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${targetDevToken}`);
      const cancelNotif = devNotifs.body.data.find(
        (n) => n.type === "ROLE_REQUEST_CANCELLED" && n.metadata?.requestId === cancelReqId
      );
      expect(cancelNotif).toBeDefined();
    });

    it("should allow target user to accept a new request, update project role to ADMIN, and notify Admin", async () => {
      const createRes = await request(app)
        .post(`/api/projects/${testProjectId}/role-requests`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ targetUserId: targetDevId, proposedRole: "ADMIN" });
      expect(createRes.status).toBe(201);
      const acceptReqId = createRes.body.data._id;

      const acceptRes = await request(app)
        .patch(`/api/role-requests/${acceptReqId}/accept`)
        .set("Authorization", `Bearer ${targetDevToken}`);
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.data.status).toBe("ACCEPTED");

      // Role is now ADMIN
      const projRes = await request(app)
        .get(`/api/projects/${testProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);
      const member = projRes.body.data.members.find(
        (m) => (m.userId._id || m.userId) === targetDevId
      );
      expect(member.role).toBe("ADMIN");

      // Admin received acceptance notification
      const adminNotifs = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${authToken}`);
      const accNotif = adminNotifs.body.data.find(
        (n) => n.type === "ROLE_REQUEST_ACCEPTED" && n.metadata?.requestId === acceptReqId
      );
      expect(accNotif).toBeDefined();
    });

    it("should cancel pending requests when a member is removed and maintain full request history", async () => {
      const createRes = await request(app)
        .post(`/api/projects/${testProjectId}/role-requests`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ targetUserId: targetDevId, proposedRole: "MEMBER" });
      expect(createRes.status).toBe(201);
      const removalReqId = createRes.body.data._id;

      // Remove member from project
      const removeRes = await request(app)
        .delete(`/api/projects/${testProjectId}/members/${targetDevId}`)
        .set("Authorization", `Bearer ${authToken}`);
      expect(removeRes.status).toBe(200);

      // Verify history includes all statuses (REJECTED, CANCELLED, ACCEPTED, and auto-CANCELLED)
      const historyRes = await request(app)
        .get(`/api/projects/${testProjectId}/role-requests`)
        .set("Authorization", `Bearer ${authToken}`);
      expect(historyRes.status).toBe(200);
      const autoCancelled = historyRes.body.data.find((r) => r._id === removalReqId);
      expect(autoCancelled).toBeDefined();
      expect(autoCancelled.status).toBe("CANCELLED");
    });
  });

  describe("Global Role Assignment & Approval Workflow (Users & RBAC)", () => {
    let sysAdminToken = "";
    let globalTargetToken = "";
    let globalTargetId = "";
    let globalRequestId = "";

    beforeAll(async () => {
      const adminLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "admin@teamwork.local", password: "password123" });
      sysAdminToken = adminLogin.body.data.token;

      const userRes = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Global Role Target",
          email: `global_target_${Date.now()}@example.com`,
          password: "password123"
        });
      globalTargetToken = userRes.body.data.token;
      globalTargetId = userRes.body.data.user._id;
    });

    it("should reject direct global role update via PATCH /api/users/:id/role (400 Bad Request)", async () => {
      const res = await request(app)
        .patch(`/api/users/${globalTargetId}/role`)
        .set("Authorization", `Bearer ${sysAdminToken}`)
        .send({ role: "PROJECT_ADMIN" });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain("Direct global role changes are disabled");
    });

    it("should allow System Admin to propose a global role without changing it immediately", async () => {
      const res = await request(app)
        .post("/api/users/role-requests")
        .set("Authorization", `Bearer ${sysAdminToken}`)
        .send({ targetUserId: globalTargetId, proposedRole: "PROJECT_ADMIN" });

      expect(res.status).toBe(201);
      expect(res.body.data.scope).toBe("GLOBAL");
      expect(res.body.data.status).toBe("PENDING");
      expect(res.body.data.currentRole).toBe("REGULAR_USER");
      expect(res.body.data.proposedRole).toBe("PROJECT_ADMIN");
      globalRequestId = res.body.data._id;

      // Verify global role is still REGULAR_USER
      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${globalTargetToken}`);
      expect(meRes.body.data.user.role).toBe("REGULAR_USER");
    });

    it("should allow target user to accept global role proposal and update User.role", async () => {
      const res = await request(app)
        .patch(`/api/role-requests/${globalRequestId}/accept`)
        .set("Authorization", `Bearer ${globalTargetToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("ACCEPTED");

      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${globalTargetToken}`);
      expect(meRes.body.data.user.role).toBe("PROJECT_ADMIN");
    });
  });

  describe("Project Invitation & Approval Workflow", () => {
    let inviteeToken = "";
    let inviteeId = "";
    let outsiderToken = "";
    let pendingInvId = "";

    beforeAll(async () => {
      const u1 = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Invited Developer",
          email: `invitee_${Date.now()}@example.com`,
          password: "password123"
        });
      inviteeToken = u1.body.data.token;
      inviteeId = u1.body.data.user._id;

      const u2 = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Outsider User",
          email: `inv_outsider_${Date.now()}@example.com`,
          password: "password123"
        });
      outsiderToken = u2.body.data.token;
    });

    it("should reject non-admin from sending a project invitation (403 Forbidden)", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/invitations`)
        .set("Authorization", `Bearer ${inviteeToken}`)
        .send({ userId: inviteeId, role: "MEMBER" });

      expect(res.status).toBe(403);
    });

    it("should create a PENDING invitation without adding the user to the project and notify invitee", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/members`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ userId: inviteeId, role: "MEMBER" });

      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe("PENDING");
      expect(res.body.data.proposedRole).toBe("MEMBER");
      pendingInvId = res.body.data._id;

      // User should NOT be a member yet
      const projRes = await request(app)
        .get(`/api/projects/${testProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);
      const isMember = projRes.body.data.members.some(
        (m) => (m.userId._id || m.userId) === inviteeId
      );
      expect(isMember).toBe(false);

      // Invitee received notification
      const notifRes = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${inviteeToken}`);
      const invNotif = notifRes.body.data.find(
        (n) => n.type === "PROJECT_INVITATION_RECEIVED" && n.metadata?.invitationId === pendingInvId
      );
      expect(invNotif).toBeDefined();
      expect(invNotif.metadata.invitationStatus).toBe("PENDING");
    });

    it("should prevent duplicate pending invitations (409 Conflict)", async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/invitations`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ userId: inviteeId, role: "ADMIN" });

      expect(res.status).toBe(409);
    });

    it("should reject unauthorized user from accepting someone else's invitation (403 Forbidden)", async () => {
      const res = await request(app)
        .patch(`/api/invitations/${pendingInvId}/accept`)
        .set("Authorization", `Bearer ${outsiderToken}`);

      expect(res.status).toBe(403);
    });

    it("should allow invited user to reject invitation, stay out of project, and notify inviter", async () => {
      const res = await request(app)
        .patch(`/api/invitations/${pendingInvId}/reject`)
        .set("Authorization", `Bearer ${inviteeToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("REJECTED");

      // Re-responding should fail
      const retryRes = await request(app)
        .patch(`/api/invitations/${pendingInvId}/accept`)
        .set("Authorization", `Bearer ${inviteeToken}`);
      expect(retryRes.status).toBe(400);

      // Inviter notified
      const adminNotifs = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${authToken}`);
      const rejNotif = adminNotifs.body.data.find(
        (n) => n.type === "PROJECT_INVITATION_REJECTED" && n.metadata?.invitationId === pendingInvId
      );
      expect(rejNotif).toBeDefined();
    });

    it("should allow Admin to cancel a pending invitation and block subsequent acceptance", async () => {
      const createRes = await request(app)
        .post(`/api/projects/${testProjectId}/invitations`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ userId: inviteeId, role: "ADMIN" });
      expect(createRes.status).toBe(201);
      const cancelInvId = createRes.body.data._id;

      const cancelRes = await request(app)
        .patch(`/api/invitations/${cancelInvId}/cancel`)
        .set("Authorization", `Bearer ${authToken}`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.status).toBe("CANCELLED");

      const acceptRes = await request(app)
        .patch(`/api/invitations/${cancelInvId}/accept`)
        .set("Authorization", `Bearer ${inviteeToken}`);
      expect(acceptRes.status).toBe(400);
    });

    it("should allow invited user to accept invitation, join project with proposed role, and notify inviter", async () => {
      const createRes = await request(app)
        .post(`/api/projects/${testProjectId}/invitations`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ userId: inviteeId, role: "ADMIN" });
      expect(createRes.status).toBe(201);
      const acceptInvId = createRes.body.data._id;

      const acceptRes = await request(app)
        .patch(`/api/invitations/${acceptInvId}/accept`)
        .set("Authorization", `Bearer ${inviteeToken}`);
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.data.status).toBe("ACCEPTED");

      // User is now a member with role ADMIN
      const projRes = await request(app)
        .get(`/api/projects/${testProjectId}`)
        .set("Authorization", `Bearer ${authToken}`);
      const member = projRes.body.data.members.find(
        (m) => (m.userId._id || m.userId) === inviteeId
      );
      expect(member).toBeDefined();
      expect(member.role).toBe("ADMIN");

      // Inviter notified
      const adminNotifs = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${authToken}`);
      const accNotif = adminNotifs.body.data.find(
        (n) => n.type === "PROJECT_INVITATION_ACCEPTED" && n.metadata?.invitationId === acceptInvId
      );
      expect(accNotif).toBeDefined();
    });
  });
});
