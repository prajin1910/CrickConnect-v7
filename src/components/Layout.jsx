import React, { useState, useEffect } from "react";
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
  const location = useLocation();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("crickconnect-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!user?.id) return;
    base44.entities.Notification.filter({ user_id: user.id, read: false })
      .then((notifs) => setUnreadCount(notifs.length))
      .catch(() => {});
  }, [user, location.pathname]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location]);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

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
          <div className="lg:hidden w-8" /> {/* spacer for mobile menu button */}
          <div className="flex-1" />
          {user && (
            <div className="flex items-center gap-3">
              <NavLink
                to="/profile"
                className="relative p-2 rounded-xl hover:bg-accent transition-colors"
                title="Notifications"
              >
                <Bell className="w-5 h-5 text-muted-foreground" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </NavLink>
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
