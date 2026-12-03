import React from "react";
import { NavLink } from "react-router-dom";
import { LayoutDashboard, FolderKanban, CheckSquare, Users, X } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export const Sidebar = ({ isOpen = false, onClose }) => {
  const { user } = useAuth();

  const navItems = [
    { label: "Dashboard", to: "/", icon: LayoutDashboard },
    { label: "Projects", to: "/projects", icon: FolderKanban },
    { label: "Tasks", to: "/tasks", icon: CheckSquare }
  ];

  if (user?.role === "SYSTEM_ADMIN") {
    navItems.push({ label: "Users & RBAC", to: "/admin/users", icon: Users });
  }

  return (
    <>
      {/* Mobile / Tablet Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col p-4 shrink-0 transform transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 lg:z-auto lg:min-h-[calc(100vh-4rem)] ${
          isOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 lg:hidden">
          <span className="font-bold text-base text-slate-800">Navigation</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => onClose && onClose()}
                className={({ isActive }) =>
                  `flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-blue-50 text-blue-600"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        <div className="mt-auto pt-4 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
              {user?.name ? user.name.charAt(0).toUpperCase() : "W"}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 truncate">{user?.name || "Workspace"}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {user?.role === "SYSTEM_ADMIN"
                  ? "System Administrator"
                  : user?.role === "PROJECT_ADMIN"
                  ? "Project Manager"
                  : "Developer"}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
