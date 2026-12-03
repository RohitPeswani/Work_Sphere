import React from "react";
import { Calendar, AlertTriangle, GripVertical } from "lucide-react";
import { getPriorityMeta } from "../utils/taskBadges.js";

const getDueDateState = (dueDate, status) => {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return null;
  if (status === "DONE" || status === "ARCHIVED") {
    return { kind: "normal", label: due.toLocaleDateString([], { month: "short", day: "numeric" }) };
  }
  const now = new Date();
  const dueDay = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const todayDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const formatted = due.toLocaleDateString([], { month: "short", day: "numeric" });
  if (dueDay < todayDay) return { kind: "overdue", label: formatted };
  if (dueDay === todayDay) return { kind: "today", label: "Today" };
  return { kind: "normal", label: formatted };
};

export const TaskCard = ({ task, onClick, onDragStart, onDragEnd, isDragging }) => {
  const priorityMeta = getPriorityMeta(task.priority);
  const dueState = getDueDateState(task.dueDate, task.status);

  return (
    <div
      draggable={true}
      onDragStart={(e) => onDragStart && onDragStart(e, task)}
      onDragEnd={onDragEnd}
      onClick={() => onClick(task)}
      className={`bg-white p-3.5 rounded-xl border border-slate-200 border-l-4 ${priorityMeta.accent} shadow-sm transition-all cursor-grab active:cursor-grabbing group select-none ${
        isDragging
          ? "opacity-40 scale-95 border-dashed border-blue-400 shadow-inner"
          : "hover:shadow-md hover:border-slate-300"
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${priorityMeta.badge}`}
        >
          {priorityMeta.label}
        </span>
        <div className="flex items-center space-x-1 text-slate-400">
          <span className="text-[10px] font-mono">v{task.version || 0}</span>
          <GripVertical className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 transition" />
        </div>
      </div>

      <h4 className="font-semibold text-slate-800 text-sm mb-1 line-clamp-2 group-hover:text-blue-600 transition">
        {task.title}
      </h4>

      {task.description && (
        <p className="text-xs text-slate-500 line-clamp-2 mb-3">
          {task.description}
        </p>
      )}

      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center space-x-1.5 min-w-0">
          <div
            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
              task.assigneeId?.name ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-400"
            }`}
          >
            {task.assigneeId?.name ? task.assigneeId.name.charAt(0).toUpperCase() : "?"}
          </div>
          <span className="truncate max-w-[110px] text-[11px]">
            {task.assigneeId?.name || "Unassigned"}
          </span>
        </div>

        {dueState && (
          <div
            className={`flex items-center space-x-1 text-[11px] shrink-0 ${
              dueState.kind === "overdue"
                ? "text-red-600 font-semibold"
                : dueState.kind === "today"
                ? "text-amber-600 font-semibold"
                : "text-slate-400"
            }`}
          >
            {dueState.kind === "overdue" && <AlertTriangle className="w-3 h-3 text-red-500" />}
            <Calendar className="w-3 h-3" />
            <span>{dueState.label}</span>
          </div>
        )}
      </div>
    </div>
  );
};
