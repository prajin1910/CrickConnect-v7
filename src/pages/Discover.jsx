import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, MapPin, Users, Filter, X, Trophy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const cap = (s) => s.replace(/(^|[\s-])(\w)/g, (_, sep, c) => sep + c.toUpperCase());

const ROLE_OPTIONS = ["batsman", "bowler", "all-rounder", "wicketkeeper"];
const BATTING_OPTIONS = ["right hand", "left hand"];
const BOWLING_OPTIONS = ["fast", "medium", "spin", "off spin", "leg spin"];
const SKILL_OPTIONS = ["beginner", "intermediate", "advanced", "professional"];
const AVAILABILITY_OPTIONS = ["available", "busy", "looking for match"];

export default function Discover() {
  const [profiles, setProfiles] = useState([]);
  const [users, setUsers] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    city: "",
    area: "",
    playing_role: "",
    batting_style: "",
    bowling_style: "",
    skill_level: "",
    availability_status: "",
  });
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const { user: currentUser } = useAuth();
  const [myTeams, setMyTeams] = useState([]);
  const PAGE_SIZE = 12;
  const { toast } = useToast();

  useEffect(() => {
    if (!currentUser?.id) return;
    base44.entities.Team.filter({ captain_id: currentUser.id })
      .then(setMyTeams)
      .catch(() => {});
  }, [currentUser]);

  const loadProfiles = useCallback(
    async (reset = false) => {
      setLoading(true);
      const currentPage = reset ? 0 : page;
      try {
        const allUsers = await base44.entities.User.list("-created_date", 1000).catch(() => []);
        const allProfilesList = await base44.entities.Profile.list("-created_date", 1000).catch(() => []);

        // Merge
        const merged = allUsers
          .filter((u) => u.role !== "admin")
          .map((u) => {
            const p = allProfilesList.find(prof => prof.created_by_id === u.id) || {
              id: `temp-${u.id}`,
              created_by_id: u.id,
              city: "Unknown",
              area: "",
              playing_role: "New Player",
              batting_style: "",
              bowling_style: "",
              skill_level: "beginner",
              availability_status: "available",
              bio: "I just joined Cricket Connect!"
            };
            return { user: u, profile: p };
          });

        let filtered = merged;

        if (search) {
          const searchLower = search.toLowerCase();
          filtered = filtered.filter(
            (m) =>
              m.user.full_name?.toLowerCase().includes(searchLower) ||
              m.user.username?.toLowerCase().includes(searchLower) ||
              m.profile.city?.toLowerCase().includes(searchLower) ||
              m.profile.playing_role?.toLowerCase().includes(searchLower) ||
              m.profile.bio?.toLowerCase().includes(searchLower)
          );
        }

        if (filters.city) filtered = filtered.filter(m => m.profile.city?.toLowerCase() === filters.city.toLowerCase());
        if (filters.area) filtered = filtered.filter(m => m.profile.area?.toLowerCase() === filters.area.toLowerCase());
        if (filters.playing_role) filtered = filtered.filter(m => m.profile.playing_role === filters.playing_role);
        if (filters.batting_style) filtered = filtered.filter(m => m.profile.batting_style === filters.batting_style);
        if (filters.bowling_style) filtered = filtered.filter(m => m.profile.bowling_style === filters.bowling_style);
        if (filters.skill_level) filtered = filtered.filter(m => m.profile.skill_level === filters.skill_level);
        if (filters.availability_status) filtered = filtered.filter(m => m.profile.availability_status === filters.availability_status);

        const paginated = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

        if (reset) {
          setProfiles(paginated);
          setPage(0);
        } else {
          setProfiles((prev) => [...prev, ...paginated]);
        }
        setHasMore(paginated.length === PAGE_SIZE);
      } catch (e) {
        console.error("Failed to load profiles", e);
      }
      setLoading(false);
    },
    [filters, search, page]
  );

  useEffect(() => {
    loadProfiles(true);
  }, [filters, search]);

  const loadMore = () => {
    setPage((p) => p + 1);
  };

  useEffect(() => {
    if (page > 0) loadProfiles(false);
  }, [page]);

  const clearFilters = () => {
    setFilters({
      city: "",
      area: "",
      playing_role: "",
      batting_style: "",
      bowling_style: "",
      skill_level: "",
      availability_status: "",
    });
  };

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const getAvailabilityColor = (status) => {
    const map = {
      available: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      busy: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      "looking for match":
        "bg-primary/10 text-primary border-primary/20",
    };
    return map[status] || "bg-muted text-muted-foreground";
  };

  const PlayerDialogContent = ({ profile, user }) => {
    const [stats, setStats] = useState(null);
    const [inviting, setInviting] = useState(false);
    const [selectedTeam, setSelectedTeam] = useState("");

    useEffect(() => {
      base44.entities.PlayerCareerStats.filter({ user_id: profile.created_by_id })
        .then(res => setStats(res[0]))
        .catch(() => { });
    }, [profile]);

    const handleInvite = async () => {
      if (!selectedTeam) return;
      setInviting(true);
      try {
        const [existingMembers, existingRequests] = await Promise.all([
          base44.entities.TeamMember.filter({ team_id: selectedTeam, user_id: profile.created_by_id }).catch(() => []),
          base44.entities.TeamJoinRequest.filter({ team_id: selectedTeam, user_id: profile.created_by_id, status: "pending" }).catch(() => [])
        ]);

        if (existingMembers.length > 0) {
          toast({ title: "Player is already in this team", variant: "destructive" });
          setInviting(false);
          return;
        }
        if (existingRequests.length > 0) {
          toast({ title: "Invitation or request is already pending", variant: "destructive" });
          setInviting(false);
          return;
        }

        const req = await base44.entities.TeamJoinRequest.create({
          team_id: selectedTeam,
          user_id: profile.created_by_id,
          message: `Invited to join by team captain`,
          type: "invite",
          status: "pending"
        });

        const teamName = myTeams.find(t => t.id === selectedTeam)?.team_name || "a team";
        await base44.entities.Notification.create({
          user_id: profile.created_by_id,
          title: "Team Invitation",
          message: `You have been invited to join ${teamName}`,
          type: "team_invite",
          related_id: req.id,
        });

        toast({ title: "Invitation sent!" });
      } catch (e) {
        toast({ title: "Failed to invite", variant: "destructive" });
      }
      setInviting(false);
    };

    return (
      <div className="space-y-4 pt-2">
        <div className="flex items-center gap-4 border-b border-border/30 pb-4">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground font-bold text-2xl flex-shrink-0 overflow-hidden">
            {profile?.profile_image ? (
              <img src={profile.profile_image} alt="" className="w-full h-full object-cover" />
            ) : (
              user?.full_name?.[0] || "?"
            )}
          </div>
          <div>
            <h3 className="font-display font-semibold text-xl text-foreground">
              {user?.full_name || "Player"}
            </h3>
            {user?.username && <p className="text-sm text-muted-foreground">@{user.username}</p>}
            <div className="flex flex-wrap gap-2 mt-1">
              <Badge className="bg-primary/10 text-primary border-primary/20 text-xs capitalize">
                {profile.playing_role}
              </Badge>
              <Badge className="bg-muted text-muted-foreground text-xs capitalize">
                {profile.skill_level}
              </Badge>
            </div>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-semibold mb-2">About</h4>
          <p className="text-sm text-muted-foreground">{profile.bio || "No bio available."}</p>
        </div>

        {stats && (
          <div>
            <h4 className="text-sm font-semibold mb-2 flex items-center gap-2"><Trophy className="w-4 h-4 text-chart-3" /> Career Stats</h4>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-accent/30 p-2 rounded-lg flex justify-between">
                <span className="text-muted-foreground">Matches</span>
                <span className="font-bold">{stats.matches_played}</span>
              </div>
              <div className="bg-accent/30 p-2 rounded-lg flex justify-between">
                <span className="text-muted-foreground">Runs</span>
                <span className="font-bold">{stats.total_runs}</span>
              </div>
              <div className="bg-accent/30 p-2 rounded-lg flex justify-between">
                <span className="text-muted-foreground">Bat Avg</span>
                <span className="font-bold">{stats.batting_average?.toFixed(1) || "-"}</span>
              </div>
              <div className="bg-accent/30 p-2 rounded-lg flex justify-between">
                <span className="text-muted-foreground">Wickets</span>
                <span className="font-bold">{stats.total_wickets}</span>
              </div>
            </div>
          </div>
        )}

        {myTeams.length > 0 && currentUser?.id !== profile.created_by_id && (
          <div className="pt-4 border-t border-border/30">
            <h4 className="text-sm font-semibold mb-2">Invite to Team</h4>
            <div className="flex gap-2">
              <Select value={selectedTeam} onValueChange={setSelectedTeam}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select your team" />
                </SelectTrigger>
                <SelectContent>
                  {myTeams.map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.team_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={handleInvite} disabled={inviting || !selectedTeam}>
                {inviting ? "Sending..." : "Invite"}
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">
          Discover Players
        </h1>
        <p className="text-muted-foreground mt-1">
          Find cricket players in your area
        </p>
      </div>

      {/* Search Bar */}
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by city, area, role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 rounded-xl bg-card border-border/50"
          />
        </div>
        <Button
          variant={showFilters ? "default" : "outline"}
          onClick={() => setShowFilters(!showFilters)}
          className="rounded-xl gap-2"
        >
          <Filter className="w-4 h-4" />
          Filters
          {activeFilterCount > 0 && (
            <Badge className="bg-primary text-primary-foreground text-[10px] ml-1">
              {activeFilterCount}
            </Badge>
          )}
        </Button>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <Card className="glass border-border/30 p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Role
              </label>
              <Select
                value={filters.playing_role}
                onValueChange={(v) =>
                  setFilters((f) => ({ ...f, playing_role: v === "all" ? "" : v }))
                }
              >
                <SelectTrigger className="rounded-lg text-sm">
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any Role</SelectItem>
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {cap(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Batting
              </label>
              <Select
                value={filters.batting_style}
                onValueChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    batting_style: v === "all" ? "" : v,
                  }))
                }
              >
                <SelectTrigger className="rounded-lg text-sm">
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any Style</SelectItem>
                  {BATTING_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {cap(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Bowling
              </label>
              <Select
                value={filters.bowling_style}
                onValueChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    bowling_style: v === "all" ? "" : v,
                  }))
                }
              >
                <SelectTrigger className="rounded-lg text-sm">
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any Style</SelectItem>
                  {BOWLING_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {cap(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Skill Level
              </label>
              <Select
                value={filters.skill_level}
                onValueChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    skill_level: v === "all" ? "" : v,
                  }))
                }
              >
                <SelectTrigger className="rounded-lg text-sm">
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any Level</SelectItem>
                  {SKILL_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {cap(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Availability
              </label>
              <Select
                value={filters.availability_status}
                onValueChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    availability_status: v === "all" ? "" : v,
                  }))
                }
              >
                <SelectTrigger className="rounded-lg text-sm">
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any Status</SelectItem>
                  {AVAILABILITY_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {cap(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                City
              </label>
              <Input
                placeholder="City"
                value={filters.city}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, city: e.target.value }))
                }
                className="rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Area
              </label>
              <Input
                placeholder="Area"
                value={filters.area}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, area: e.target.value }))
                }
                className="rounded-lg text-sm"
              />
            </div>
          </div>
          {activeFilterCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="mt-3 gap-1 text-muted-foreground"
            >
              <X className="w-3 h-3" /> Clear all filters
            </Button>
          )}
        </Card>
      )}

      {/* Results */}
      {loading && profiles.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : profiles.length === 0 ? (
        <div className="text-center py-16">
          <Users className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground text-lg">
            No players found matching your criteria
          </p>
          <p className="text-muted-foreground/60 text-sm mt-1">
            Try adjusting your filters or search terms
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {profiles.filter(m => m.user.id !== currentUser?.id).map((m) => {
              const { user, profile } = m;
              return (
                <Dialog key={profile.id}>
                  <DialogTrigger asChild>
                    <Card
                      className="glass border-border/30 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 group cursor-pointer"
                    >
                      <CardContent className="p-5">
                        <div className="flex items-start gap-3 mb-3">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground font-bold text-lg flex-shrink-0 overflow-hidden">
                            {profile?.profile_image ? (
                              <img src={profile.profile_image} alt="" className="w-full h-full object-cover" />
                            ) : (
                              user?.full_name?.[0] || user?.email?.[0] || "?"
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display font-semibold text-lg text-foreground truncate">
                              {user?.full_name || user?.email || "Player"}
                            </h3>
                            {user?.username && (
                              <p className="text-xs text-muted-foreground">
                                @{user.username}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] capitalize">
                                {profile.playing_role}
                              </Badge>
                              <Badge className="bg-muted text-muted-foreground text-[10px] capitalize">
                                {profile.skill_level}
                              </Badge>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                          <MapPin className="w-3 h-3 flex-shrink-0" />
                          <span>
                            {profile.city}
                            {profile.area ? `, ${profile.area}` : ""}
                          </span>
                        </div>
                        {profile.bio && (
                          <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                            {profile.bio}
                          </p>
                        )}
                        <div className="flex items-center justify-between">
                          <Badge
                            className={`text-[10px] ${getAvailabilityColor(
                              profile.availability_status
                            )}`}
                          >
                            {profile.availability_status || "available"}
                          </Badge>
                          <div className="flex gap-1 text-[10px] text-muted-foreground">
                            {profile.batting_style && (
                              <span className="px-1.5 py-0.5 rounded bg-muted/50">
                                {profile.batting_style}
                              </span>
                            )}
                            {profile.bowling_style && (
                              <span className="px-1.5 py-0.5 rounded bg-muted/50">
                                {profile.bowling_style}
                              </span>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </DialogTrigger>
                  <DialogContent className="glass-dark sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Player Profile</DialogTitle>
                    </DialogHeader>
                    <PlayerDialogContent profile={profile} user={user} />
                  </DialogContent>
                </Dialog>
              );
            })}
          </div>
          {hasMore && (
            <div className="text-center pt-4">
              <Button
                variant="outline"
                onClick={loadMore}
                disabled={loading}
                className="rounded-xl"
              >
                {loading ? "Loading..." : "Load More Players"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}