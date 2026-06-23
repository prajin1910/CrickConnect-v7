import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Swords,
  Shield,
  Trophy,
  Users,
  Clock,
  Calendar,
  MapPin,
  Bell,
  ArrowRight,
  Activity,
  UserCircle,
  CheckCircle2,
  UserPlus,
  Check,
  X,
} from "lucide-react";

export default function Home() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [profile, setProfile] = useState(null);
  const [upcomingMatches, setUpcomingMatches] = useState([]);
  const [recentMatches, setRecentMatches] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [needPosts, setNeedPosts] = useState([]);
  const [teamRequests, setTeamRequests] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [inviteTeamMap, setInviteTeamMap] = useState({});
  const [matchChallenges, setMatchChallenges] = useState([]);
  const [teams, setTeams] = useState([]);
  const [careerStats, setCareerStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [respondingInvite, setRespondingInvite] = useState(null);

  useEffect(() => {
    if (!user?.id) { setLoading(false); return; }
    loadDashboard();
  }, [user]);

  const loadDashboard = async () => {
    try {
      const [
        profileData,
        matches,
        notifs,
        posts,
        allTeams,
        allMembers,
        statsData,
      ] = await Promise.all([
        base44.entities.Profile.filter({ created_by_id: user.id }).then(r => r[0] || null).catch(() => null),
        base44.entities.Match.list("-date", 20).catch(() => []),
        base44.entities.Notification.filter({ user_id: user.id, read: false }, "-created_date", 10).catch(() => []),
        base44.entities.NeedPlayerPost.filter({ status: "open" }, "-created_date", 5).catch(() => []),
        base44.entities.Team.list().catch(() => []),
        base44.entities.TeamMember.filter({ user_id: user.id }).catch(() => []),
        base44.entities.PlayerCareerStats.filter({ user_id: user.id }).then(r => r[0] || null).catch(() => null),
      ]);

      setProfile(profileData);
      setNotifications(notifs);
      setNeedPosts(posts);
      setTeams(allTeams);
      setCareerStats(statsData);

      setUpcomingMatches(matches.filter(m => m.status === "upcoming").slice(0, 5));
      setRecentMatches(matches.filter(m => m.status === "completed" || m.status === "live").slice(0, 5));

      // Only captain teams can approve join requests
      const captainTeamIds = allTeams.filter(t => t.captain_id === user.id).map(t => t.id);
      const memberTeamIds = allMembers.map(m => m.team_id);

      if (captainTeamIds.length > 0) {
        const [reqs, challenges] = await Promise.all([
          base44.entities.TeamJoinRequest.filter({
            team_id: { $in: captainTeamIds },
            status: "pending",
          }).then(reqs => reqs.filter(r => r.type !== "invite")).catch(() => []),
          base44.entities.MatchChallenge.filter({
            challenged_team_id: { $in: captainTeamIds },
            status: "pending",
          }).catch(() => []),
        ]);
        setTeamRequests(reqs);
        setMatchChallenges(challenges);
      }

      // Pending invites sent to THIS user (type=invite, user_id=user.id)
      const myInvites = await base44.entities.TeamJoinRequest.filter({
        user_id: user.id,
        type: "invite",
        status: "pending",
      }).catch(() => []);
      setPendingInvites(myInvites);

      // Build team map for invite names
      if (myInvites.length > 0) {
        const tMap = {};
        allTeams.forEach(t => (tMap[t.id] = t));
        setInviteTeamMap(tMap);
      }
    } catch (e) {
      // Silent — not critical
    }
    setLoading(false);
  };

  const respondToInvite = async (invite, action) => {
    setRespondingInvite(invite.id);
    try {
      if (action === "accept") {
        // Create team membership
        await base44.entities.TeamMember.create({
          team_id: invite.team_id,
          user_id: user.id,
          role: "player",
          joined_date: new Date().toISOString().split("T")[0],
        });
        await base44.entities.TeamJoinRequest.update(invite.id, { status: "approved" });

        // Notify captain
        const team = inviteTeamMap[invite.team_id];
        if (team?.captain_id) {
          await base44.entities.Notification.create({
            user_id: team.captain_id,
            title: "Invite Accepted",
            message: `${user.full_name || user.email} accepted your team invitation and joined ${team.team_name}.`,
            type: "team_join",
            read: false,
          });
        }
        toast({ title: "Joined team! 🏏", description: `You've joined ${team?.team_name || "the team"}.` });
      } else {
        await base44.entities.TeamJoinRequest.update(invite.id, { status: "rejected" });
        toast({ title: "Invitation declined" });
      }
      setPendingInvites(prev => prev.filter(i => i.id !== invite.id));
    } catch (e) {
      toast({ title: "Error", description: "Action failed. Please try again.", variant: "destructive" });
    }
    setRespondingInvite(null);
  };

  const markNotifRead = async (notifId) => {
    try {
      await base44.entities.Notification.update(notifId, { read: true });
      setNotifications(prev => prev.filter(n => n.id !== notifId));
    } catch {}
  };

  const StatCard = ({ icon: Icon, label, value, color }) => (
    <Card className="glass border-border/30 hover:border-primary/30 transition-all duration-300">
      <CardContent className="p-4 flex items-center gap-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-${color}/10`}>
          <Icon className={`w-5 h-5 text-${color}`} />
        </div>
        <div>
          <p className="text-2xl font-display font-bold text-foreground">{value ?? "—"}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {[...Array(2)].map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
          </div>
          <div className="space-y-4">
            {[...Array(2)].map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="gradient-hero rounded-2xl p-6 md:p-8 border border-primary/10 relative overflow-hidden">
        <div className="absolute inset-0 opacity-5" style={{backgroundImage: 'radial-gradient(circle, hsl(150,100%,42%) 1px, transparent 1px)', backgroundSize: '30px 30px'}} />
        <div className="relative flex flex-col md:flex-row md:items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-2xl font-bold flex-shrink-0 shadow-lg shadow-primary/20">
            {(user?.full_name || user?.email || "?")[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">
              Welcome back, {user?.full_name?.split(" ")[0] || user?.email?.split("@")[0]}! 👋
            </h1>
            <p className="text-muted-foreground mt-1">
              {profile
                ? `${profile.playing_role} · ${profile.skill_level} · ${profile.city}`
                : "Set up your cricket profile to get discovered by teams"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {!profile && (
              <Link to="/profile">
                <Button className="rounded-xl gap-2 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20">
                  <UserCircle className="w-4 h-4" />
                  Setup Profile
                </Button>
              </Link>
            )}
            {profile && (
              <Link to="/profile">
                <Button variant="outline" className="rounded-xl gap-2">
                  <UserCircle className="w-4 h-4" />
                  Edit Profile
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Profile completion prompt */}
      {!profile && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
          <UserCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">Complete your cricket profile</p>
            <p className="text-xs opacity-80 mt-0.5">Add your playing role, skill level, and location so other players can find you.</p>
          </div>
          <Link to="/profile" className="ml-auto flex-shrink-0">
            <Button size="sm" className="rounded-lg text-xs h-8">Get started</Button>
          </Link>
        </div>
      )}

      {/* Pending Team Invitations — full-width alert above the grid */}
      {pendingInvites.length > 0 && (
        <Card className="glass border-border/30 border-l-4 border-l-chart-2">
          <CardHeader className="pb-3">
            <CardTitle className="font-display text-base flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-chart-2" />
              Team Invitations
              <Badge className="ml-auto bg-chart-2/10 text-chart-2 text-xs">{pendingInvites.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {pendingInvites.map((invite) => {
                const teamName = inviteTeamMap[invite.team_id]?.team_name || "a team";
                const isResponding = respondingInvite === invite.id;
                return (
                  <div key={invite.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-chart-2/5 border border-chart-2/10">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        You've been invited to join <span className="text-chart-2">{teamName}</span>
                      </p>
                      {invite.message && (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">{invite.message}</p>
                      )}
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <Button
                        size="sm"
                        disabled={isResponding}
                        onClick={() => respondToInvite(invite, "accept")}
                        className="rounded-lg text-xs h-8 gap-1 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30"
                      >
                        <Check className="w-3 h-3" /> Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isResponding}
                        onClick={() => respondToInvite(invite, "decline")}
                        className="rounded-lg text-xs h-8 gap-1 text-red-400 hover:bg-red-400/10"
                      >
                        <X className="w-3 h-3" /> Decline
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={Swords} label="Matches" value={careerStats?.matches_played ?? recentMatches.length} color="primary" />
        <StatCard icon={Shield} label="Teams" value={teams.length} color="chart-2" />
        <StatCard icon={Trophy} label="Runs" value={careerStats?.total_runs} color="chart-3" />
        <StatCard icon={Activity} label="Wickets" value={careerStats?.total_wickets} color="chart-4" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Upcoming Matches */}
          <Card className="glass border-border/30">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <Calendar className="w-5 h-5 text-primary" />
                Upcoming Matches
              </CardTitle>
              <Link to="/matches">
                <Button variant="ghost" size="sm" className="gap-1 h-8 rounded-lg text-xs">
                  View All <ArrowRight className="w-3 h-3" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {upcomingMatches.length === 0 ? (
                <div className="text-center py-8">
                  <Swords className="w-10 h-10 text-muted-foreground/20 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground mb-3">No upcoming matches scheduled.</p>
                  <Link to="/matches">
                    <Button size="sm" className="rounded-lg gap-2">
                      Schedule a Match
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {upcomingMatches.map((match) => (
                    <Link
                      key={match.id}
                      to={`/matches/${match.id}`}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-accent/50 transition-colors group"
                    >
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 group-hover:bg-primary/20 transition-colors">
                        <Swords className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {match.ground_name || "TBD Ground"}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" />{match.city}
                          </span>
                          <span>·</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />{match.date} {match.start_time && `at ${match.start_time}`}
                          </span>
                        </div>
                      </div>
                      <Badge className="bg-primary/10 text-primary border-primary/20 text-xs flex-shrink-0">
                        {match.custom_overs || "?"} ov
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Need Players Board */}
          <Card className="glass border-border/30">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <Users className="w-5 h-5 text-chart-3" />
                Need Players
              </CardTitle>
              <Link to="/need-players">
                <Button variant="ghost" size="sm" className="gap-1 h-8 rounded-lg text-xs">
                  View All <ArrowRight className="w-3 h-3" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {needPosts.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="w-10 h-10 text-muted-foreground/20 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">No open player requirements right now.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {needPosts.map((post) => (
                    <Link
                      key={post.id}
                      to="/need-players"
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-accent/50 transition-colors group"
                    >
                      <div className="w-10 h-10 rounded-lg bg-chart-3/10 flex items-center justify-center flex-shrink-0">
                        <Users className="w-5 h-5 text-chart-3" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{post.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {post.city} · {post.date} · {post.overs} overs · Need {post.players_needed} player{post.players_needed !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-xs flex-shrink-0">open</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Side Column */}
        <div className="space-y-5">
          {/* Notifications */}
          <Card className="glass border-border/30">
            <CardHeader className="pb-3">
              <CardTitle className="font-display text-base flex items-center gap-2">
                <Bell className="w-5 h-5 text-primary" />
                Notifications
                {notifications.length > 0 && (
                  <Badge className="ml-auto bg-primary text-primary-foreground text-xs h-5 px-1.5">
                    {notifications.length}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {notifications.length === 0 ? (
                <div className="text-center py-4">
                  <CheckCircle2 className="w-8 h-8 text-muted-foreground/20 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">All caught up!</p>
                </div>
              ) : (
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {notifications.map((n) => (
                    <div key={n.id} className="flex gap-2 p-2.5 rounded-lg hover:bg-accent/30 transition-colors">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground">{n.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                      </div>
                      <button
                        onClick={() => markNotifRead(n.id)}
                        className="flex-shrink-0 p-1 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                        title="Dismiss"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Team Requests (captain only) */}
          {teamRequests.length > 0 && (
            <Card className="glass border-border/30 border-l-4 border-l-primary">
              <CardHeader className="pb-3">
                <CardTitle className="font-display text-base flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary" />
                  Join Requests
                  <Badge className="ml-auto bg-primary/10 text-primary text-xs">{teamRequests.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {teamRequests.map((req) => (
                    <div key={req.id} className="flex items-center justify-between p-2.5 rounded-lg bg-accent/20">
                      <p className="text-sm text-foreground">Player wants to join</p>
                      <Link to="/teams">
                        <Button size="sm" className="rounded-lg text-xs h-7">Review</Button>
                      </Link>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Match Challenges */}
          {matchChallenges.length > 0 && (
            <Card className="glass border-border/30 border-l-4 border-l-chart-3">
              <CardHeader className="pb-3">
                <CardTitle className="font-display text-base flex items-center gap-2">
                  <Swords className="w-5 h-5 text-chart-3" />
                  Challenges
                  <Badge className="ml-auto bg-chart-3/10 text-chart-3 text-xs">{matchChallenges.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {matchChallenges.map((ch) => (
                    <div key={ch.id} className="flex items-center justify-between p-2.5 rounded-lg bg-chart-3/10">
                      <p className="text-sm text-foreground">Match challenge received</p>
                      <Link to="/matches">
                        <Button size="sm" className="rounded-lg text-xs h-7 bg-chart-3 hover:bg-chart-3/90">Respond</Button>
                      </Link>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Recent Matches */}
          <Card className="glass border-border/30">
            <CardHeader className="pb-3">
              <CardTitle className="font-display text-base flex items-center gap-2">
                <Clock className="w-5 h-5 text-muted-foreground" />
                Recent Matches
              </CardTitle>
            </CardHeader>
            <CardContent>
              {recentMatches.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No recent match activity</p>
              ) : (
                <div className="space-y-1.5">
                  {recentMatches.map((match) => (
                    <Link
                      key={match.id}
                      to={`/matches/${match.id}`}
                      className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-accent/30 transition-colors"
                    >
                      <Badge
                        className={`text-[10px] flex-shrink-0 ${
                          match.status === "live"
                            ? "bg-red-500/10 text-red-400 border-red-500/20"
                            : "bg-muted text-muted-foreground border-0"
                        }`}
                      >
                        {match.status === "live" ? "● LIVE" : match.status}
                      </Badge>
                      <span className="text-sm text-foreground truncate flex-1">
                        {match.ground_name || "Match"}
                      </span>
                      <span className="text-xs text-muted-foreground flex-shrink-0">{match.date}</span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
