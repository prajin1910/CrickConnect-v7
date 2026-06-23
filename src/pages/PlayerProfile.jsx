import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft, MapPin, Activity, Trophy, TrendingUp,
  Target, Shield, Swords, Star, Calendar, Users,
} from "lucide-react";

const ROLE_COLORS = {
  batsman: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  bowler: "bg-red-500/10 text-red-400 border-red-500/20",
  "all-rounder": "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  wicketkeeper: "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

function StatCard({ label, value, sub, highlight }) {
  return (
    <div className={`rounded-2xl p-4 text-center ${highlight ? "bg-primary/10 border border-primary/20" : "bg-accent/30"}`}>
      <p className={`text-2xl font-display font-black leading-none ${highlight ? "text-primary" : "text-foreground"}`}>
        {value ?? "—"}
      </p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 font-medium">{label}</p>
    </div>
  );
}

export default function PlayerProfile() {
  const { userId } = useParams();
  const { user: currentUser } = useAuth();

  const [targetUser, setTargetUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [careerStats, setCareerStats] = useState(null);
  const [recentMatches, setRecentMatches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [battingHistory, setBattingHistory] = useState([]);
  const [bowlingHistory, setBowlingHistory] = useState([]);
  const [teamMap, setTeamMap] = useState({});
  const [loading, setLoading] = useState(true);

  const isOwnProfile = currentUser?.id === userId;

  useEffect(() => {
    if (!userId) return;
    loadProfile();
  }, [userId]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const allUsers = await base44.entities.User.list("-created_date", 500).catch(() => []);
      const u = allUsers.find(u => u.id === userId);
      setTargetUser(u || null);

      const [profileData, statsData, memberships] = await Promise.all([
        base44.entities.Profile.filter({ created_by_id: userId }).then(r => r[0] || null).catch(() => null),
        base44.entities.PlayerCareerStats.filter({ user_id: userId }).then(r => r[0] || null).catch(() => null),
        base44.entities.TeamMember.filter({ user_id: userId }).catch(() => []),
      ]);

      setProfile(profileData);
      setCareerStats(statsData);

      if (memberships.length > 0) {
        const teamIds = memberships.map(m => m.team_id);
        const allTeams = await base44.entities.Team.list().catch(() => []);
        const myTeams = allTeams.filter(t => teamIds.includes(t.id));
        setTeams(myTeams);
        const tMap = {};
        allTeams.forEach(t => (tMap[t.id] = t));
        setTeamMap(tMap);
      }

      const [batHistory, bowlHistory] = await Promise.all([
        base44.entities.BattingStats.filter({ user_id: userId }, "-created_date", 20).catch(() => []),
        base44.entities.BowlingStats.filter({ user_id: userId }, "-created_date", 20).catch(() => []),
      ]);
      setBattingHistory(batHistory);
      setBowlingHistory(bowlHistory);

      if (batHistory.length > 0 || bowlHistory.length > 0) {
        const matchIds = [...new Set([...batHistory.map(b => b.match_id), ...bowlHistory.map(b => b.match_id)])].slice(0, 10);
        const matchData = await Promise.all(matchIds.map(id => base44.entities.Match.get(id).catch(() => null)));
        setRecentMatches(matchData.filter(Boolean));
      }
    } catch (e) {
      console.error("Failed to load player profile", e);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-48 rounded-2xl" />
        <div className="grid grid-cols-4 gap-3">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!targetUser) {
    return (
      <div className="text-center py-16">
        <Users className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-muted-foreground">Player not found</p>
        <Link to="/discover"><Button variant="outline" className="mt-4 rounded-xl"><ArrowLeft className="w-4 h-4 mr-2" />Discover Players</Button></Link>
      </div>
    );
  }

  const displayName = targetUser.full_name || targetUser.username || targetUser.email?.split("@")[0] || "Player";
  const role = profile?.playing_role || "player";
  const batAvg = careerStats?.batting_average?.toFixed(1) ?? (
    careerStats?.innings_batted > 0
      ? (careerStats.total_runs / Math.max(1, careerStats.innings_batted - (careerStats.not_outs || 0))).toFixed(1)
      : "—"
  );
  const bowlAvg = careerStats?.bowling_average?.toFixed(1) ?? (
    careerStats?.total_wickets > 0
      ? (careerStats.total_runs_conceded / careerStats.total_wickets).toFixed(1)
      : "—"
  );
  const sr = careerStats?.batting_strike_rate?.toFixed(1) ?? (
    careerStats?.total_balls_faced > 0
      ? ((careerStats.total_runs / careerStats.total_balls_faced) * 100).toFixed(1)
      : "—"
  );
  const eco = careerStats?.bowling_economy?.toFixed(1) ?? "—";

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/discover" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
        {isOwnProfile && (
          <Link to="/profile" className="ml-auto">
            <Button variant="outline" size="sm" className="rounded-xl">Edit Profile</Button>
          </Link>
        )}
      </div>

      {/* Profile Hero */}
      <Card className="glass border-border/30 overflow-hidden">
        <div className="bg-gradient-to-br from-primary/10 via-transparent to-chart-2/10 p-6">
          <div className="flex items-start gap-5">
            {/* Avatar */}
            <div className="relative flex-shrink-0">
              {profile?.profile_image ? (
                <img src={profile.profile_image} alt={displayName}
                  className="w-24 h-24 rounded-2xl object-cover border-2 border-primary/30 shadow-lg" />
              ) : (
                <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center border-2 border-primary/30 shadow-lg shadow-primary/20">
                  <span className="text-4xl font-display font-black text-primary-foreground">
                    {displayName[0].toUpperCase()}
                  </span>
                </div>
              )}
              {profile?.availability_status === "available" && (
                <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-background flex items-center justify-center" title="Available to play">
                  <div className="w-2 h-2 rounded-full bg-white" />
                </div>
              )}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="font-display font-black text-2xl text-foreground">{displayName}</h1>
                {targetUser.role === "admin" && (
                  <Badge className="bg-primary/10 text-primary border-primary/20 text-xs">Admin</Badge>
                )}
              </div>
              {targetUser.username && (
                <p className="text-sm text-muted-foreground mb-2">@{targetUser.username}</p>
              )}
              <div className="flex flex-wrap gap-2 mb-3">
                {profile?.playing_role && (
                  <Badge className={`capitalize ${ROLE_COLORS[profile.playing_role] || "bg-muted text-muted-foreground"}`}>
                    {profile.playing_role.replace("-", " ")}
                  </Badge>
                )}
                {profile?.skill_level && (
                  <Badge variant="outline" className="capitalize">{profile.skill_level}</Badge>
                )}
                {profile?.batting_style && (
                  <Badge variant="outline" className="text-xs">{profile.batting_style}</Badge>
                )}
                {profile?.bowling_style && (
                  <Badge variant="outline" className="text-xs">{profile.bowling_style}</Badge>
                )}
              </div>
              {profile?.bio && <p className="text-sm text-muted-foreground line-clamp-2">{profile.bio}</p>}
              <div className="flex flex-wrap gap-4 mt-2 text-xs text-muted-foreground">
                {(profile?.city || profile?.area) && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {[profile?.area, profile?.city].filter(Boolean).join(", ")}
                  </span>
                )}
                {teams.length > 0 && (
                  <span className="flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5" />
                    {teams.map(t => t.team_name).join(", ")}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Career Stats */}
      {careerStats && (
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <Trophy className="w-4 h-4" /> Career Statistics
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
            <StatCard label="Matches" value={careerStats.matches_played} />
            <StatCard label="Runs" value={careerStats.total_runs} highlight />
            <StatCard label="Wickets" value={careerStats.total_wickets} highlight />
            <StatCard label="Wins" value={careerStats.matches_won} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Bat Avg" value={batAvg} sub="per dismissal" />
            <StatCard label="Strike Rate" value={sr} sub="batting SR" />
            <StatCard label="Highest" value={careerStats.highest_score ? `${careerStats.highest_score}${careerStats.is_highest_not_out ? "*" : ""}` : "—"} />
            <StatCard label="Economy" value={eco} sub="bowling" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
            <StatCard label="50s" value={careerStats.fifties ?? "—"} />
            <StatCard label="100s" value={careerStats.centuries ?? "—"} />
            <StatCard label="Best Bowl" value={careerStats.best_bowling ?? "—"} />
            <StatCard label="Win %" value={careerStats.win_percentage != null ? `${careerStats.win_percentage.toFixed(0)}%` : "—"} />
          </div>
        </div>
      )}

      {!careerStats && (
        <Card className="glass border-border/30">
          <CardContent className="p-6 text-center text-muted-foreground">
            <Activity className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No career stats yet — stats are recorded after matches are completed.</p>
          </CardContent>
        </Card>
      )}

      {/* Tabs for history */}
      <Tabs defaultValue="batting">
        <TabsList className="w-full rounded-xl">
          <TabsTrigger value="batting" className="flex-1">Batting</TabsTrigger>
          <TabsTrigger value="bowling" className="flex-1">Bowling</TabsTrigger>
          <TabsTrigger value="teams" className="flex-1">Teams</TabsTrigger>
        </TabsList>

        <TabsContent value="batting" className="mt-4">
          <Card className="glass border-border/30">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-chart-2" /> Recent Batting Performances
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {battingHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No batting records yet</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/20">
                        <th className="text-left p-2 font-semibold text-muted-foreground">Match</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">R</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">B</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">4s</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">6s</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">SR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {battingHistory.map((stat, i) => {
                        const match = recentMatches.find(m => m.id === stat.match_id);
                        const sr = stat.balls_faced > 0
                          ? ((stat.runs / stat.balls_faced) * 100).toFixed(1) : "—";
                        return (
                          <tr key={stat.id || i} className="border-b border-border/10 hover:bg-accent/10">
                            <td className="p-2">
                              {match ? (
                                <Link to={`/matches/${match.id}`} className="text-primary hover:underline text-xs">
                                  Match #{match.id?.slice(-4)}
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">Match</span>
                              )}
                            </td>
                            <td className={`p-2 text-center font-bold ${stat.runs >= 50 ? "text-emerald-400" : "text-foreground"}`}>
                              {stat.runs}{stat.is_not_out ? "*" : ""}
                            </td>
                            <td className="p-2 text-center text-muted-foreground">{stat.balls_faced}</td>
                            <td className="p-2 text-center text-muted-foreground">{stat.fours}</td>
                            <td className="p-2 text-center text-muted-foreground">{stat.sixes}</td>
                            <td className="p-2 text-center text-muted-foreground">{sr}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bowling" className="mt-4">
          <Card className="glass border-border/30">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <Target className="w-4 h-4 text-chart-3" /> Recent Bowling Performances
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {bowlingHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No bowling records yet</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/20">
                        <th className="text-left p-2 font-semibold text-muted-foreground">Match</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">O</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">M</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">R</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">W</th>
                        <th className="p-2 text-center font-semibold text-muted-foreground">Eco</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bowlingHistory.map((stat, i) => {
                        const match = recentMatches.find(m => m.id === stat.match_id);
                        const overs = `${Math.floor((stat.balls_bowled || 0) / 6)}.${(stat.balls_bowled || 0) % 6}`;
                        const eco = (stat.balls_bowled || 0) > 0
                          ? (stat.runs_conceded / (((stat.balls_bowled || 0) / 6) || 0.1)).toFixed(1) : "—";
                        return (
                          <tr key={stat.id || i} className="border-b border-border/10 hover:bg-accent/10">
                            <td className="p-2">
                              {match ? (
                                <Link to={`/matches/${match.id}`} className="text-primary hover:underline text-xs">
                                  Match #{match.id?.slice(-4)}
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">Match</span>
                              )}
                            </td>
                            <td className="p-2 text-center text-muted-foreground">{overs}</td>
                            <td className="p-2 text-center text-muted-foreground">{stat.maidens || 0}</td>
                            <td className="p-2 text-center text-muted-foreground">{stat.runs_conceded}</td>
                            <td className={`p-2 text-center font-bold ${(stat.wickets || 0) >= 3 ? "text-red-400" : "text-foreground"}`}>
                              {stat.wickets}
                            </td>
                            <td className="p-2 text-center text-muted-foreground">{eco}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="teams" className="mt-4">
          <div className="space-y-3">
            {teams.length === 0 ? (
              <Card className="glass border-border/30">
                <CardContent className="p-6 text-center text-muted-foreground">
                  <Shield className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">Not a member of any teams yet</p>
                </CardContent>
              </Card>
            ) : (
              teams.map(team => (
                <Link key={team.id} to={`/teams/${team.id}`}>
                  <Card className="glass border-border/30 hover:border-primary/30 transition-colors">
                    <CardContent className="p-4 flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/20 to-chart-2/20 flex items-center justify-center flex-shrink-0 border border-border/30">
                        {team.team_logo ? (
                          <img src={team.team_logo} alt="" className="w-10 h-10 rounded-lg object-cover" />
                        ) : (
                          <Shield className="w-6 h-6 text-primary" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-foreground">{team.team_name}</p>
                        <p className="text-xs text-muted-foreground">{team.city || "No location"}</p>
                        {team.captain_id === targetUser.id && (
                          <Badge className="mt-1 text-[10px] bg-amber-500/10 text-amber-400 border-amber-500/20">Captain</Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
