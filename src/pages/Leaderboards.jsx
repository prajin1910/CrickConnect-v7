import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Trophy,
  TrendingUp,
  Target,
  Medal,
  MapPin,
  Crown,
} from "lucide-react";

export default function Leaderboards() {
  const [careerStats, setCareerStats] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [users, setUsers] = useState({});
  const [loading, setLoading] = useState(true);
  const [cityFilter, setCityFilter] = useState("all");
  const [areaFilter, setAreaFilter] = useState("");
  const [cities, setCities] = useState([]);

  useEffect(() => {
    async function load() {
      try {
        const [allStats, allProfiles, allUsers] = await Promise.all([
          base44.entities.PlayerCareerStats.list("-total_runs", 100).catch(
            () => []
          ),
          base44.entities.Profile.list().catch(() => []),
          base44.entities.User.list().catch(() => []),
        ]);

        setCareerStats(allStats);
        setProfiles(allProfiles);

        const userMap = {};
        allUsers.forEach((u) => (userMap[u.id] = u));
        setUsers(userMap);

        const uniqueCities = [
          ...new Set(allProfiles.map((p) => p.city).filter(Boolean)),
        ];
        setCities(uniqueCities);
      } catch (e) {
        console.error("Failed to load leaderboards", e);
      }
      setLoading(false);
    }
    load();
  }, []);

  const getProfile = (userId) =>
    profiles.find((p) => p.created_by_id === userId);

  const filterByLocation = (stats) => {
    if (cityFilter === "all") return stats;
    return stats.filter((s) => {
      const profile = getProfile(s.user_id);
      if (!profile) return false;
      if (profile.city !== cityFilter) return false;
      if (areaFilter && profile.area !== areaFilter) return false;
      return true;
    });
  };

  const filteredStats = filterByLocation(careerStats);

  const topBatsmen = [...filteredStats]
    .filter((s) => s.total_runs > 0)
    .sort((a, b) => b.total_runs - a.total_runs)
    .slice(0, 20);

  const topByAverage = [...filteredStats]
    .filter((s) => s.innings_batted >= 3 && s.batting_average > 0)
    .sort((a, b) => b.batting_average - a.batting_average)
    .slice(0, 10);

  const topByStrikeRate = [...filteredStats]
    .filter((s) => s.total_balls_faced >= 30 && s.batting_strike_rate > 0)
    .sort((a, b) => b.batting_strike_rate - a.batting_strike_rate)
    .slice(0, 10);

  const topBowlers = [...filteredStats]
    .filter((s) => s.total_wickets > 0)
    .sort((a, b) => b.total_wickets - a.total_wickets)
    .slice(0, 20);

  const topByEconomy = [...filteredStats]
    .filter(
      (s) => s.total_overs_bowled >= 10 && s.total_runs_conceded > 0
    )
    .sort((a, b) => a.bowling_economy - b.bowling_economy)
    .slice(0, 10);

  const topAllRounders = [...filteredStats]
    .filter(
      (s) =>
        s.total_runs >= 200 &&
        s.total_wickets >= 10
    )
    .map((s) => ({
      ...s,
      combined: (s.batting_average || 0) * (s.total_wickets || 1),
    }))
    .sort((a, b) => b.combined - a.combined)
    .slice(0, 10);

  const LeaderRow = ({ rank, stat, metric, suffix = "" }) => {
    const user = users[stat.user_id];
    if (!user || user.role === "admin") return null;
    const profile = getProfile(stat.user_id);
    return (
      <div className="flex items-center gap-3 p-3 rounded-xl hover:bg-accent/30 transition-colors">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/20 to-chart-2/20 flex items-center justify-center text-xs font-bold text-foreground flex-shrink-0">
          {rank <= 3 ? (
            <Medal
              className={`w-4 h-4 ${rank === 1
                  ? "text-chart-3"
                  : rank === 2
                    ? "text-muted-foreground"
                    : "text-chart-3/70"
                }`}
            />
          ) : (
            rank
          )}
        </div>
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-sm font-bold flex-shrink-0 overflow-hidden ml-2">
          {profile?.profile_image ? (
            <img src={profile.profile_image} alt="" className="w-full h-full object-cover" />
          ) : (
            user?.full_name?.[0] || user?.email?.[0] || "?"
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">
            {user?.full_name || user?.email || "Player"}
            {user?.username ? (
              <span className="text-xs text-muted-foreground ml-1">
                @{user.username}
              </span>
            ) : null}
          </p>
          {profile && (
            <p className="text-xs text-muted-foreground">
              {profile.playing_role} • {profile.city}
            </p>
          )}
        </div>
        <div className="text-right flex-shrink-0">
          <p className="font-display font-bold text-lg text-foreground">
            {typeof metric === "number" ? metric.toFixed(1) : metric}
            {suffix}
          </p>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-48" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">
          Leaderboards
        </h1>
        <p className="text-muted-foreground mt-1">
          Top performers across all matches
        </p>
      </div>

      {/* Location Filter */}
      <Card className="glass border-border/30">
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <MapPin className="w-4 h-4 text-muted-foreground" />
            <Select value={cityFilter} onValueChange={setCityFilter}>
              <SelectTrigger className="w-48 rounded-lg">
                <SelectValue placeholder="All cities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Cities</SelectItem>
                {cities.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {cityFilter !== "all" && (
              <Badge
                variant="outline"
                className="cursor-pointer"
                onClick={() => {
                  setCityFilter("all");
                  setAreaFilter("");
                }}
              >
                Clear
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="batsmen">
        <TabsList className="glass border-border/30 rounded-xl p-1">
          <TabsTrigger
            value="batsmen"
            className="rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <TrendingUp className="w-4 h-4 mr-1.5" /> Top Batsmen
          </TabsTrigger>
          <TabsTrigger
            value="bowlers"
            className="rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <Target className="w-4 h-4 mr-1.5" /> Top Bowlers
          </TabsTrigger>
          <TabsTrigger
            value="allrounders"
            className="rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <Crown className="w-4 h-4 mr-1.5" /> All-Rounders
          </TabsTrigger>
        </TabsList>

        <TabsContent value="batsmen" className="mt-4 space-y-6">
          {/* By Runs */}
          <Card className="glass border-border/30">
            <CardHeader>
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <Trophy className="w-5 h-5 text-chart-3" />
                Most Runs
              </CardTitle>
            </CardHeader>
            <CardContent>
              {topBatsmen.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No batting stats yet
                </p>
              ) : (
                <div className="divide-y divide-border/30">
                  {topBatsmen.slice(0, 10).map((stat, i) => (
                    <LeaderRow
                      key={stat.id}
                      rank={i + 1}
                      stat={stat}
                      metric={stat.total_runs}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* By Average */}
          <Card className="glass border-border/30">
            <CardHeader>
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-chart-2" />
                Highest Average (min 3 innings)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {topByAverage.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Not enough data
                </p>
              ) : (
                <div className="divide-y divide-border/30">
                  {topByAverage.map((stat, i) => (
                    <LeaderRow
                      key={stat.id}
                      rank={i + 1}
                      stat={stat}
                      metric={stat.batting_average}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* By Strike Rate */}
          <Card className="glass border-border/30">
            <CardHeader>
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-chart-4" />
                Best Strike Rate (min 30 balls)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {topByStrikeRate.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Not enough data
                </p>
              ) : (
                <div className="divide-y divide-border/30">
                  {topByStrikeRate.map((stat, i) => (
                    <LeaderRow
                      key={stat.id}
                      rank={i + 1}
                      stat={stat}
                      metric={stat.batting_strike_rate}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bowlers" className="mt-4 space-y-6">
          {/* By Wickets */}
          <Card className="glass border-border/30">
            <CardHeader>
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <Trophy className="w-5 h-5 text-chart-3" />
                Most Wickets
              </CardTitle>
            </CardHeader>
            <CardContent>
              {topBowlers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No bowling stats yet
                </p>
              ) : (
                <div className="divide-y divide-border/30">
                  {topBowlers.slice(0, 10).map((stat, i) => (
                    <LeaderRow
                      key={stat.id}
                      rank={i + 1}
                      stat={stat}
                      metric={stat.total_wickets}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* By Economy */}
          <Card className="glass border-border/30">
            <CardHeader>
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <Target className="w-5 h-5 text-chart-2" />
                Best Economy (min 10 overs)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {topByEconomy.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Not enough data
                </p>
              ) : (
                <div className="divide-y divide-border/30">
                  {topByEconomy.map((stat, i) => (
                    <LeaderRow
                      key={stat.id}
                      rank={i + 1}
                      stat={stat}
                      metric={stat.bowling_economy}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="allrounders" className="mt-4">
          <Card className="glass border-border/30">
            <CardHeader>
              <CardTitle className="font-display text-lg flex items-center gap-2">
                <Crown className="w-5 h-5 text-chart-3" />
                Top All-Rounders (min 200 runs + 10 wickets)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {topAllRounders.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Not enough data for all-rounder rankings
                </p>
              ) : (
                <div className="divide-y divide-border/30">
                  {topAllRounders.map((stat, i) => (
                    <LeaderRow
                      key={stat.id}
                      rank={i + 1}
                      stat={stat}
                      metric={`R:${stat.total_runs} W:${stat.total_wickets}`}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}