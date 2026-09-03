import React, { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useGlossary } from "@/lib/GlossaryContext";
import { useProfile } from "@/lib/UserProfileContext";
import { hasPermission } from "@/lib/qms";
import { Bell, LayoutDashboard, Users, FolderKanban, ClipboardCheck, GraduationCap, Scale, AlertTriangle, FileText, BarChart3, Settings, History, Sparkles, BookOpen, Menu, X, LogOut, Trash2, UserCog, PieChart, Shuffle, ClipboardList, Activity, Code } from "lucide-react";
import NotificationBell from "@/components/NotificationBell";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, perm: null },
  { to: "/projects", labelKey: "PROJECT", icon: FolderKanban, perm: "View Projects" },
  { to: "/users", label: "Users", icon: Users, perm: "View Users" },
  { to: "/agent-management", label: "Agent Management", icon: UserCog, perm: "View Users" },
  { to: "/evaluations", labelKey: "EVALUATION", icon: ClipboardCheck, perm: "View Evaluations" },
  { to: "/coaching", labelKey: "COACHING", icon: GraduationCap, perm: "View Coaching" },
  { to: "/calibration", labelKey: "CALIBRATION", icon: Scale, perm: "View Calibration" },
  { to: "/repeated-failure", labelKey: "RF", icon: AlertTriangle, perm: "View RF" },
  { to: "/exams", labelKey: "EXAM", icon: FileText, perm: "View Exams" },
  { to: "/sample-size", label: "Sample Size", icon: Shuffle, perm: "View Sample Size" },
  { to: "/program-randomization", label: "Program Randomization", icon: ClipboardList, perm: "View Program Randomization" },
  { to: "/reports", label: "Reports", icon: BarChart3, perm: "View Reports" },
  { to: "/ai-analytics", label: "AI Analytics", icon: Sparkles, perm: "View AI Analytics" },
  { to: "/analysis", label: "Analysis", icon: PieChart, perm: "View Reports" },
  { to: "/notifications", label: "Notifications", icon: Bell, perm: null },
  { to: "/audit-logs", label: "Audit Logs", icon: History, perm: "View Audit Logs" },
  { to: "/data-clearance", label: "Data Clearance", icon: Trash2, perm: "Manage System Settings" },
  { to: "/system-settings", label: "System Settings", icon: Settings, perm: "Manage System Settings" },
  { to: "/system-customization", label: "System Customization", icon: Settings, perm: "Manage System Customization" },
  { to: "/performance", label: "Performance", icon: Activity, perm: "Manage System Settings" },
  { to: "/user-guide", label: "User Guide", icon: BookOpen, perm: null },
  { to: "/code", label: "Code", icon: Code, perm: null },
];

export default function Layout() {
  const { term } = useGlossary();
  const { profile, loading } = useProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date().toLocaleTimeString());

  const handleLogout = async () => {
    await base44.auth.logout();
    window.location.href = "/login";
  };

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/30 to-slate-50 flex">
      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-gradient-to-b from-[hsl(224,47%,11%)] to-[hsl(245,40%,14%)] text-slate-200 flex flex-col transform transition-transform duration-200 shadow-xl ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-16 flex items-center gap-2.5 px-5 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/30">Q</div>
          <div className="font-semibold tracking-tight text-white">QualityMS</div>
          <button className="ml-auto lg:hidden text-slate-400 hover:text-white" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          {NAV.filter((n) => !n.perm || hasPermission(profile, n.perm)).map((n) => {
            const Icon = n.icon;
            const label = n.labelKey ? term(n.labelKey) : n.label;
            const active = location.pathname === n.to;
            return (
              <Link
                key={n.to}
                to={n.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? "bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/20"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-white/10">
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-400 to-violet-400 flex items-center justify-center text-white text-sm font-semibold">
              {(profile?.full_name || "?").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-white truncate">{profile?.full_name}</div>
              <div className="text-[10px] text-slate-400 truncate">{profile?.role}</div>
            </div>
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200/80 flex items-center gap-3 px-4 lg:px-6 sticky top-0 z-20">
          <button className="lg:hidden text-slate-600" onClick={() => setSidebarOpen(true)}>
            <Menu size={22} />
          </button>
          <div className="text-sm text-slate-500 hidden sm:block">
            Last updated: <span className="font-medium text-slate-700">{lastUpdated}</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <NotificationBell />
            <button onClick={handleLogout} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 px-2 py-1 rounded-lg hover:bg-slate-100">
              <LogOut size={18} /> <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}