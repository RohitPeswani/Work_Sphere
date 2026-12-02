import { api, API_BASE_URL } from "./client.js";

export const commentApi = {
  getByTask: async (taskId) => {
    const res = await api.get(`/tasks/${taskId}/comments`);
    return res.data.data;
  },
  create: async (taskId, content) => {
    const res = await api.post(`/tasks/${taskId}/comments`, { content });
    return res.data.data;
  },
  update: async (commentId, content) => {
    const res = await api.put(`/comments/${commentId}`, { content });
    return res.data.data;
  },
  delete: async (commentId) => {
    const res = await api.delete(`/comments/${commentId}`);
    return res.data;
  }
};

export const attachmentApi = {
  getByTask: async (taskId) => {
    const res = await api.get(`/tasks/${taskId}/attachments`);
    return res.data.data;
  },
  upload: async (taskId, file) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await api.post(`/tasks/${taskId}/attachments`, formData, {
      headers: { "Content-Type": "multipart/form-data" }
    });
    return res.data.data;
  },
  delete: async (attachmentId) => {
    const res = await api.delete(`/attachments/${attachmentId}`);
    return res.data;
  },
  download: async (attachmentId, originalFileName) => {
    const res = await api.get(`/attachments/${attachmentId}/download`, {
      responseType: "blob"
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", originalFileName || "download");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  getDownloadUrl: (attachmentId) => {
    const token = localStorage.getItem("teamwork_token");
    return `${API_BASE_URL}/attachments/${attachmentId}/download${token ? `?token=${token}` : ""}`;
  }
};

export const userApi = {
  getAll: async () => {
    const res = await api.get("/users");
    return res.data.data;
  },
  create: async (userData) => {
    const res = await api.post("/users", userData);
    return res.data.data;
  },
  update: async (id, data) => {
    const res = await api.put(`/users/${id}`, data);
    return res.data.data;
  },
  setRole: async (id, role) => {
    const res = await api.patch(`/users/${id}/role`, { role });
    return res.data.data;
  },
  setStatus: async (id, status) => {
    const res = await api.patch(`/users/${id}/status`, { status });
    return res.data.data;
  }
};

export const notificationApi = {
  getAll: async () => {
    const res = await api.get("/notifications");
    return res.data.data;
  },
  markRead: async (id) => {
    const res = await api.patch(`/notifications/${id}/read`);
    return res.data.data;
  },
  markAllRead: async () => {
    const res = await api.patch("/notifications/read-all");
    return res.data;
  }
};

export const roleRequestApi = {
  create: async (projectId, { targetUserId, proposedRole }) => {
    const res = await api.post(`/projects/${projectId}/role-requests`, {
      targetUserId,
      proposedRole
    });
    return res.data.data;
  },
  getByProject: async (projectId) => {
    const res = await api.get(`/projects/${projectId}/role-requests`);
    return res.data.data;
  },
  createGlobal: async (targetUserId, proposedRole) => {
    const res = await api.post("/users/role-requests", {
      targetUserId,
      proposedRole
    });
    return res.data.data;
  },
  getGlobal: async () => {
    const res = await api.get("/users/role-requests");
    return res.data.data;
  },
  getMyRequests: async () => {
    const res = await api.get("/role-requests/me");
    return res.data.data;
  },
  accept: async (requestId) => {
    const res = await api.patch(`/role-requests/${requestId}/accept`);
    return res.data.data;
  },
  reject: async (requestId) => {
    const res = await api.patch(`/role-requests/${requestId}/reject`);
    return res.data.data;
  },
  cancel: async (requestId) => {
    const res = await api.patch(`/role-requests/${requestId}/cancel`);
    return res.data.data;
  }
};

export const invitationApi = {
  create: async (projectId, payload) => {
    const res = await api.post(`/projects/${projectId}/invitations`, payload);
    return res.data.data;
  },
  getByProject: async (projectId) => {
    const res = await api.get(`/projects/${projectId}/invitations`);
    return res.data.data;
  },
  getMyInvitations: async () => {
    const res = await api.get("/invitations/me");
    return res.data.data;
  },
  accept: async (invitationId) => {
    const res = await api.patch(`/invitations/${invitationId}/accept`);
    return res.data.data;
  },
  reject: async (invitationId) => {
    const res = await api.patch(`/invitations/${invitationId}/reject`);
    return res.data.data;
  },
  cancel: async (invitationId) => {
    const res = await api.patch(`/invitations/${invitationId}/cancel`);
    return res.data.data;
  }
};
