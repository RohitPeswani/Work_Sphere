export const STATUS_META = {
  TODO: {
    label: "To Do",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400"
  },
  IN_PROGRESS: {
    label: "In Progress",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-500"
  },
  BLOCKED: {
    label: "Blocked",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500"
  },
  DONE: {
    label: "Done",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500"
  },
  ARCHIVED: {
    label: "Archived",
    badge: "bg-slate-200/80 text-slate-600 border-slate-300",
    dot: "bg-slate-500"
  }
};

export const PRIORITY_META = {
  LOW: {
    label: "Low",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    accent: "border-l-slate-300"
  },
  MEDIUM: {
    label: "Medium",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    accent: "border-l-blue-400"
  },
  HIGH: {
    label: "High",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    accent: "border-l-amber-500"
  },
  CRITICAL: {
    label: "Critical",
    badge: "bg-red-50 text-red-700 border-red-200",
    accent: "border-l-red-500"
  }
};

export const getStatusMeta = (status) =>
  STATUS_META[status] || {
    label: status || "Unknown",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400"
  };

export const getPriorityMeta = (priority) =>
  PRIORITY_META[priority] || PRIORITY_META.MEDIUM;
