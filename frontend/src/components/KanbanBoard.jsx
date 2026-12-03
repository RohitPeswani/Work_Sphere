import React, { useState } from "react";
import { TaskCard } from "./TaskCard.jsx";
import { Plus, ArrowDown } from "lucide-react";

const COLUMNS = [
  {
    id: "TODO",
    label: "To Do",
    bg: "bg-slate-50",
    badge: "bg-slate-200 text-slate-700",
    hoverBg: "ring-2 ring-blue-500/50 bg-blue-50/60 border-blue-400"
  },
  {
    id: "IN_PROGRESS",
    label: "In Progress",
    bg: "bg-blue-50/40",
    badge: "bg-blue-200 text-blue-800",
    hoverBg: "ring-2 ring-blue-500 bg-blue-100/60 border-blue-400"
  },
  {
    id: "BLOCKED",
    label: "Blocked",
    bg: "bg-amber-50/40",
    badge: "bg-amber-200 text-amber-800",
    hoverBg: "ring-2 ring-amber-500/50 bg-amber-100/60 border-amber-400"
  },
  {
    id: "DONE",
    label: "Completed",
    bg: "bg-emerald-50/40",
    badge: "bg-emerald-200 text-emerald-800",
    hoverBg: "ring-2 ring-emerald-500/50 bg-emerald-100/60 border-emerald-400"
  }
];

export const KanbanBoard = ({
  tasks = [],
  onTaskClick,
  onQuickAddTask,
  onTaskStatusChange
}) => {
  const [draggedTask, setDraggedTask] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);

  const getTasksByStatus = (status) => tasks.filter((t) => t.status === status);

  const handleDragStart = (e, task) => {
    setDraggedTask(task);
    e.dataTransfer.setData("text/plain", task._id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnd = () => {
    setDraggedTask(null);
    setDragOverColumn(null);
  };

  const handleDragOver = (e, columnId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== columnId) {
      setDragOverColumn(columnId);
    }
  };

  const handleDragLeave = (e, columnId) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    if (dragOverColumn === columnId) {
      setDragOverColumn(null);
    }
  };

  const handleDrop = async (e, targetColumnId) => {
    e.preventDefault();
    setDragOverColumn(null);

    const taskId = e.dataTransfer.getData("text/plain") || draggedTask?._id;
    const task = draggedTask || tasks.find((t) => t._id === taskId);
    setDraggedTask(null);

    if (!task) return;
    if (task.status === targetColumnId) return;

    if (onTaskStatusChange) {
      await onTaskStatusChange(task, targetColumnId);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {COLUMNS.map((col) => {
        const colTasks = getTasksByStatus(col.id);
        const isDragOver = dragOverColumn === col.id;
        const isCurrentColumn = draggedTask && draggedTask.status === col.id;

        return (
          <div
            key={col.id}
            onDragOver={(e) => handleDragOver(e, col.id)}
            onDragLeave={(e) => handleDragLeave(e, col.id)}
            onDrop={(e) => handleDrop(e, col.id)}
            className={`rounded-2xl border p-3 sm:p-4 flex flex-col min-h-[200px] md:min-h-[400px] lg:min-h-[520px] transition-all duration-200 ${
              isDragOver && !isCurrentColumn
                ? `${col.hoverBg} shadow-lg scale-[1.01]`
                : `${col.bg} border-slate-200`
            }`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200/80">
              <div className="flex items-center space-x-2">
                <h3 className="font-bold text-sm text-slate-800">{col.label}</h3>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${col.badge}`}
                >
                  {colTasks.length}
                </span>
              </div>
              {col.id === "TODO" && onQuickAddTask && (
                <button
                  type="button"
                  onClick={onQuickAddTask}
                  className="p-1 hover:bg-white rounded-lg text-slate-500 hover:text-blue-600 transition"
                  title="Add Task"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Task list in column */}
            <div className="space-y-3 flex-1 overflow-y-auto">
              {colTasks.length === 0 ? (
                <div
                  className={`h-32 flex flex-col items-center justify-center border-2 border-dashed rounded-xl text-xs transition-all ${
                    isDragOver && !isCurrentColumn
                      ? "border-blue-400 bg-blue-100/40 text-blue-600 font-semibold"
                      : "border-slate-200 text-slate-400"
                  }`}
                >
                  {isDragOver && !isCurrentColumn ? (
                    <>
                      <ArrowDown className="w-4 h-4 mb-1 animate-bounce" />
                      <span>Drop here to move to {col.label}</span>
                    </>
                  ) : (
                    <span>No tasks in {col.label}</span>
                  )}
                </div>
              ) : (
                colTasks.map((task) => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    onClick={onTaskClick}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    isDragging={draggedTask?._id === task._id}
                  />
                ))
              )}

              {/* Active drop indicator if column already has tasks */}
              {isDragOver && !isCurrentColumn && colTasks.length > 0 && (
                <div className="h-14 border-2 border-dashed border-blue-400 bg-blue-100/50 rounded-xl flex items-center justify-center text-xs font-semibold text-blue-700 animate-pulse space-x-1">
                  <ArrowDown className="w-3.5 h-3.5 animate-bounce" />
                  <span>Drop here to move to {col.label}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
