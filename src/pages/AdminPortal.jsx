import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Users, Activity, Shield, Trash2, Search, CheckCircle, XCircle,
  BarChart2, Swords, RefreshCcw, Crown, Mail, Calendar
} from "lucide-react";

export default function AdminPortal() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalUsers: 0, totalMatches: 0, totalTeams: 0, totalProfiles: 0 });
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(null);
  const { toast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const [allUsers, allMatches, allTeams, allProfiles] = await Promise.all([
        base44.entities.User.list("-created_date", 1000).catch(() => []),
        base44.entities.Match.list("-created_date", 1000).catch(() => []),
        base44.entities.Team.list("-created_date", 1000).catch(() => []),
        base44.entities.Profile.list("-created_date", 1000).catch(() => []),
      ]);
      setUsers(allUsers);
      setStats({
        totalUsers: allUsers.length,
        totalMatches: allMatches.length,
        totalTeams: allTeams.length,
        totalProfiles: allProfiles.length,
      });
    } catch {
      toast({ title: "Failed to load data", variant: "destructive" });
    }
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const handleDeleteUser = async (userId, userName) => {
    if (!window.confirm(`Delete user "${userName}" and all associated data? This cannot be undone.`)) return;
    setDeleting(userId);
    try {
      await base44.entities.User.delete(userId);
      setUsers(prev => prev.filter(u => u.id !== userId));
      setStats(prev => ({ ...prev, totalUsers: prev.totalUsers - 1 }));
      toast({ title: "User deleted", description: `${userName} has been permanently removed.` });
    } catch {
      toast({ title: "Delete failed", description: "Could not delete user.", variant: "destructive" });
    }
    setDeleting(null);
  };

  const handleToggleRole = async (targetUser) => {
    const newRole = targetUser.role === "admin" ? "user" : "admin";
    try {
      await base44.entities.User.update(targetUser.id, { role: newRole });
      setUsers(prev => prev.map(u => u.id === targetUser.id ? { ...u, role: newRole } : u));
      toast({ title: "Role updated", description: `${targetUser.full_name} is now a ${newRole}.` });
    } catch {
      toast({ title: "Failed to update role", variant: "destructive" });
    }
  };

  const filteredUsers = users.filter(u =>
    (u.full_name || "").toLowerCase().includes(search.toLowerCase()) ||
    (u.email || "").toLowerCase().includes(search.toLowerCase()) ||
    (u.username || "").toLowerCase().includes(search.toLowerCase())
  );

  const statItems = [
    { label: "Total Users", value: stats.totalUsers, icon: Users, color: "text-primary", bg: "bg-primary/10" },
    { label: "Matches Played", value: stats.totalMatches, icon: Swords, color: "text-chart-3", bg: "bg-chart-3/10" },
    { label: "Teams", value: stats.totalTeams, icon: Shield, color: "text-chart-2", bg: "bg-chart-2/10" },
    { label: "Profiles", value: stats.totalProfiles, icon: Activity, color: "text-chart-4", bg: "bg-chart-4/10" },
  ];

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Shield className="w-6 h-6 text-primary" />
            </div>
            Admin Portal
          </h1>
          <p className="text-muted-foreground mt-1">Manage users, teams, and platform data.</p>
        </div>
        <Button onClick={loadData} variant="outline" className="gap-2 rounded-xl">
          <RefreshCcw className="w-4 h-4" />
          Refresh
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statItems.map((stat) => (
          <Card key={stat.label} className="glass border-border/30 hover:border-primary/30 transition-all">
            <CardContent className="p-5 flex items-center gap-4">
              <div className={`w-11 h-11 rounded-xl ${stat.bg} flex items-center justify-center flex-shrink-0`}>
                <stat.icon className={`w-6 h-6 ${stat.color}`} />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{stat.value}</p>
                <p className="text-xs text-muted-foreground">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Users Table */}
      <Card className="glass border-border/30">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center gap-3 pb-4">
          <div className="flex-1">
            <CardTitle className="font-display text-xl flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              User Management
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">{filteredUsers.length} of {users.length} users</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 bg-background/50"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredUsers.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No users found.</p>
            ) : (
              filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-accent/30 transition-colors border border-transparent hover:border-border/30"
                >
                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-sm font-bold flex-shrink-0">
                    {(u.full_name || u.email || "?")[0].toUpperCase()}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground truncate">
                        {u.full_name || u.email}
                      </span>
                      <Badge
                        className={`text-[10px] px-2 py-0 ${
                          u.role === "admin"
                            ? "bg-primary/10 text-primary border-primary/20"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {u.role === "admin" && <Crown className="w-2.5 h-2.5 mr-1" />}
                        {u.role}
                      </Badge>
                      {u.verified ? (
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" title="Verified" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" title="Not verified" />
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                      <span className="flex items-center gap-1 truncate">
                        <Mail className="w-3 h-3" />
                        {u.email}
                      </span>
                      {u.created_date && (
                        <span className="hidden sm:flex items-center gap-1 flex-shrink-0">
                          <Calendar className="w-3 h-3" />
                          {new Date(u.created_date).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {u.id !== user?.id && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs rounded-lg"
                          onClick={() => handleToggleRole(u)}
                        >
                          {u.role === "admin" ? "Make User" : "Make Admin"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 text-red-400 hover:text-red-500 hover:bg-red-400/10 rounded-lg"
                          onClick={() => handleDeleteUser(u.id, u.full_name || u.email)}
                          disabled={deleting === u.id}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </>
                    )}
                    {u.id === user?.id && (
                      <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-lg">You</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
