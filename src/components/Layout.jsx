import React, { useState, useEffect, useRef } from "react";
import { Outlet, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Users,
  Shield,
  Swords,
  ClipboardList,
  Trophy,
  UserCircle,
  Bell,
  Moon,
  Sun,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Settings,
  Check,
  CheckCheck,
} from "lucide-react";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/discover", label: "Discover", icon: Users },
  { to: "/teams", label: "Teams", icon: Shield },
  { to: "/matches", label: "Matches", icon: Swords },
  { to: "/need-players", label: "Need Players", icon: ClipboardList },
  { to: "/leaderboards", label: "Leaderboards", icon: Trophy },
  { to: "/profile", label: "Profile", icon: UserCircle },
];

const NOTIF_TYPE_ICONS = {
  team_invite: "🤝",
  team_join: "👤",
  team_approved: "✅",
  team_rejected: "❌",
  match_invite: "🏏",
  match_result: "🏆",
  general: "🔔",
};

export default function Layout() {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("crickconnect-theme") || "dark";
    }
    return "dark";
  });
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const notifRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("crickconnect-theme", theme);
  }, [theme]);

  // Load notification count on every route change
  useEffect(() => {
    if (!user?.id) return;
    base44.entities.Notification.filter({ user_id: user.id, read: false }, "-created_date", 50)
      .then((notifs) => {
        setUnreadCount(notifs.length);
        setNotifications(notifs);
      })
      .catch(() => {});
  }, [user, location.pathname]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location]);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  const openNotifications = async () => {
    setNotifOpen((v) => !v);
    if (!notifOpen && notifications.length > 0) {
      // Load full list when opening
      try {
        const all = await base44.entities.Notification.filter(
          { user_id: user.id },
          "-created_date",
          30
        );
        setNotifications(all);
      } catch {}
    }
  };

  const markOneRead = async (notifId) => {
    try {
      await base44.entities.Notification.update(notifId, { read: true });
      setNotifications((prev) => prev.map((n) => n.id === notifId ? { ...n, read: true } : n));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {}
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      const unread = notifications.filter((n) => !n.read);
      await Promise.all(unread.map((n) => base44.entities.Notification.update(n.id, { read: true })));
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {}
    setMarkingAll(false);
  };

  const formatRelativeTime = (dateStr) => {
    if (!dateStr) return "";
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className={`flex items-center gap-3 px-4 py-5 border-b border-border/40 ${collapsed ? "justify-center" : ""}`}>
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center flex-shrink-0 shadow-lg shadow-primary/20">
          <Swords className="w-5 h-5 text-primary-foreground" />
        </div>
        {!collapsed && (
          <span className="font-display font-bold text-xl tracking-tight text-foreground whitespace-nowrap">
            CrickConnect
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group ${
                collapsed ? "justify-center" : ""
              } ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`
            }
          >
            <item.icon className="w-5 h-5 flex-shrink-0" />
            {!collapsed && (
              <span className="font-medium text-sm whitespace-nowrap">
                {item.label}
              </span>
            )}
          </NavLink>
        ))}
        {user?.role === "admin" && (
          <NavLink
            to="/admin"
            title={collapsed ? "Admin Portal" : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 mt-4 ${
                collapsed ? "justify-center" : ""
              } ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`
            }
          >
            <Settings className="w-5 h-5 flex-shrink-0" />
            {!collapsed && (
              <span className="font-medium text-sm whitespace-nowrap">Admin Portal</span>
            )}
          </NavLink>
        )}
      </nav>

      {/* Bottom Section */}
      <div className={`px-3 py-4 border-t border-border/40 space-y-1 ${collapsed ? "items-center" : ""}`}>
        <button
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl w-full text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-all duration-200 ${collapsed ? "justify-center" : ""}`}
        >
          {theme === "dark" ? (
            <Sun className="w-5 h-5 flex-shrink-0" />
          ) : (
            <Moon className="w-5 h-5 flex-shrink-0" />
          )}
          {!collapsed && <span className="text-sm font-medium">Toggle theme</span>}
        </button>

        <button
          onClick={logout}
          title="Sign out"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl w-full text-red-400 hover:bg-red-400/10 transition-all duration-200 ${collapsed ? "justify-center" : ""}`}
        >
          <LogOut className="w-5 h-5 flex-shrink-0" />
          {!collapsed && <span className="text-sm font-medium">Sign out</span>}
        </button>

        {/* User info */}
        {user && (
          <div className={`flex items-center gap-3 px-3 py-2.5 ${collapsed ? "justify-center" : ""}`}>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-xs font-bold flex-shrink-0 shadow-sm">
              {(user.full_name || user.email || "?")[0].toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">
                  {user.full_name || user.email}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  @{user.username || user.email?.split("@")[0] || "player"}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col flex-shrink-0 glass-dark border-r border-border/30 transition-all duration-300 relative ${
          collapsed ? "w-[72px]" : "w-[260px]"
        }`}
      >
        <SidebarContent />
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="absolute -right-3 top-20 w-6 h-6 rounded-full bg-card border border-border flex items-center justify-center hover:bg-accent transition-colors z-10 shadow-sm"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>
      </aside>

      {/* Mobile Menu Button */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(true)}
          className="glass shadow-sm"
        >
          <Menu className="w-5 h-5" />
        </Button>
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 bottom-0 w-[280px] glass-dark border-r border-border/30 animate-in slide-in-from-left duration-300">
            <div className="absolute top-4 right-4 z-10">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {/* Top Bar */}
        <div className="sticky top-0 z-30 glass-dark border-b border-border/30 px-4 lg:px-6 py-3 flex items-center justify-between gap-3">
          <div className="lg:hidden w-8" />
          <div className="flex-1" />
          {user && (
            <div className="flex items-center gap-3">
              {/* Notification Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={openNotifications}
                  className="relative p-2 rounded-xl hover:bg-accent transition-colors"
                  title="Notifications"
                >
                  <Bell className="w-5 h-5 text-muted-foreground" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>

                {/* Notification Dropdown */}
                {notifOpen && (
                  <div className="absolute right-0 top-full mt-2 w-80 glass-dark border border-border/30 rounded-2xl shadow-2xl overflow-hidden z-50">
                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 border-b border-border/20">
                      <span className="font-display font-semibold text-sm text-foreground">
                        Notifications
                        {unreadCount > 0 && (
                          <span className="ml-2 text-[10px] bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full font-bold">
                            {unreadCount} new
                          </span>
                        )}
                      </span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          disabled={markingAll}
                          className="flex items-center gap-1 text-[11px] text-primary hover:text-primary/80 transition-colors font-medium"
                        >
                          <CheckCheck className="w-3 h-3" />
                          {markingAll ? "Marking…" : "Mark all read"}
                        </button>
                      )}
                    </div>

                    {/* Notification List */}
                    <div className="max-h-[360px] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="flex flex-col items-center py-10 text-center px-4">
                          <Bell className="w-8 h-8 text-muted-foreground/20 mb-2" />
                          <p className="text-sm text-muted-foreground">No notifications yet</p>
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`flex gap-3 px-4 py-3 border-b border-border/10 hover:bg-accent/30 transition-colors cursor-default ${
                              !n.read ? "bg-primary/5" : ""
                            }`}
                          >
                            <div className="text-lg flex-shrink-0 mt-0.5">
                              {NOTIF_TYPE_ICONS[n.type] || "🔔"}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className={`text-sm leading-snug ${!n.read ? "font-semibold text-foreground" : "text-foreground/80"}`}>
                                  {n.title}
                                </p>
                                <span className="text-[10px] text-muted-foreground flex-shrink-0 mt-0.5">
                                  {formatRelativeTime(n.created_date)}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                                {n.message}
                              </p>
                            </div>
                            {!n.read && (
                              <button
                                onClick={() => markOneRead(n.id)}
                                className="flex-shrink-0 mt-1 p-1 rounded-lg hover:bg-primary/10 text-primary transition-colors"
                                title="Mark as read"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    {notifications.length > 0 && (
                      <div className="px-4 py-2 border-t border-border/20 text-center">
                        <p className="text-[11px] text-muted-foreground">
                          {notifications.filter(n => !n.read).length === 0
                            ? "All notifications read"
                            : `${notifications.filter(n => !n.read).length} unread`}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="w-px h-6 bg-border/50" />
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-xs font-bold">
                  {(user.full_name || user.email || "?")[0].toUpperCase()}
                </div>
                <span className="hidden sm:block text-sm text-muted-foreground">
                  {user.full_name || user.email}
                </span>
                {user.role === "admin" && (
                  <span className="hidden sm:block text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full border border-primary/20 font-medium">
                    Admin
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 lg:p-8 max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
