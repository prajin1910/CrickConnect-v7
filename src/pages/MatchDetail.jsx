import React, { useState, useEffect, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Swords, MapPin, Clock, Calendar, ArrowLeft, Play,
  Users, TrendingUp, Target, Shield, Trophy, Activity,
  CheckCircle2, Share2, ChevronRight,
} from "lucide-react";

function fmtOvers(over, ball) {
  return `${over}.${ball}`;
}

function BallDot({ ball }) {
  const cls = (() => {
    if (ball.event_type === "wicket") return "bg-red-500 text-white";
    if (ball.event_type === "6") return "bg-emerald-500 text-white";
    if (ball.event_type === "4") return "bg-blue-500 text-white";
    if (["wide", "no_ball"].includes(ball.event_type)) return "bg-amber-500/80 text-white";
    if (["bye", "leg_bye"].includes(ball.event_type)) return "bg-slate-500/80 text-white";
    if (ball.runs === 0) return "bg-muted text-muted-foreground";
    return "bg-primary/20 text-primary";
  })();
  const label = (() => {
    if (ball.event_type === "wicket") return "W";
    if (ball.event_type === "wide") return "Wd";
    if (ball.event_type === "no_ball") return "Nb";
    if (ball.event_type === "bye") return `${ball.runs}b`;
    if (ball.event_type === "leg_bye") return `${ball.runs}lb`;
    return String(ball.runs);
  })();
  return (
    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold ${cls}`}>
      {label}
    </div>
  );
}

export default function MatchDetail() {
  const { matchId } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const [match, setMatch] = useState(null);
  const [teamA, setTeamA] = useState(null);
  const [teamB, setTeamB] = useState(null);
  const [innings, setInnings] = useState([]);
  const [ballEvents, setBallEvents] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [userMap, setUserMap] = useState({});
  const [teamAPlayerIds, setTeamAPlayerIds] = useState([]);
  const [teamBPlayerIds, setTeamBPlayerIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [hasConfirmed, setHasConfirmed] = useState(false);

  useEffect(() => {
    if (!matchId) return;
    load();
  }, [matchId]);

  // Live SSE subscriptions
  useEffect(() => {
    if (!match || match.status !== "live") return;
    const unsub = base44.entities.Innings.subscribe((ev) => {
      if (ev.data.match_id === matchId) {
        setInnings(prev => {
          const idx = prev.findIndex(i => i.id === ev.data.id);
          if (idx >= 0) { const n = [...prev]; n[idx] = ev.data; return n; }
          return [...prev, ev.data];
        });
      }
    });
    return unsub;
  }, [match?.status, matchId]);

  useEffect(() => {
    if (!match || match.status !== "live") return;
    const unsub = base44.entities.Match.subscribe((ev) => {
      if (ev.data.id === matchId) setMatch(ev.data);
    });
    return unsub;
  }, [match?.status, matchId]);

  const load = async () => {
    setLoading(true);
    try {
      const matchData = await base44.entities.Match.get(matchId);
      setMatch(matchData);

      const [tA, tB, inns, parts, membersA, membersB] = await Promise.all([
        base44.entities.Team.get(matchData.team_a_id).catch(() => null),
        base44.entities.Team.get(matchData.team_b_id).catch(() => null),
        base44.entities.Innings.filter({ match_id: matchId }, "innings_number", 10).catch(() => []),
        base44.entities.MatchParticipant.filter({ match_id: matchId }).catch(() => []),
        base44.entities.TeamMember.filter({ team_id: matchData.team_a_id }).catch(() => []),
        base44.entities.TeamMember.filter({ team_id: matchData.team_b_id }).catch(() => []),
      ]);

      setTeamA(tA); setTeamB(tB); setInnings(inns); setParticipants(parts);
      const aIds = membersA.map(m => m.user_id);
      const bIds = membersB.map(m => m.user_id);
      setTeamAPlayerIds(aIds);
      setTeamBPlayerIds(bIds);

      // Load all ball events for all innings
      if (inns.length > 0) {
        const allEvents = await Promise.all(
          inns.map(i => base44.entities.BallEvent.filter({ innings_id: i.id }, "over_number", 2000).catch(() => []))
        );
        setBallEvents(allEvents.flat());
      }

      const allUserIds = [...new Set([...aIds, ...bIds, ...parts.map(p => p.user_id)])];
      if (allUserIds.length > 0) {
        const allUsers = await base44.entities.User.list("-created_date", 500).catch(() => []);
        const uMap = {};
        allUsers.forEach(u => (uMap[u.id] = u));
        setUserMap(uMap);
      }

      if (user && parts.some(p => p.user_id === user.id)) setHasConfirmed(true);
    } catch (e) {
      console.error("Failed to load match", e);
    }
    setLoading(false);
  };

  const getPlayerName = (uid) => {
    if (!uid) return "—";
    const u = userMap[uid];
    return u?.full_name || u?.username || u?.email || "Player";
  };

  const computeBattingStats = (events) => {
    const stats = {};
    events.forEach(b => {
      const bid = b.batsman_id;
      if (!bid) return;
      if (!stats[bid]) stats[bid] = { runs: 0, balls: 0, fours: 0, sixes: 0, dismissed: false, wicketData: null };
      const s = stats[bid];
      if (!["wide", "bye", "leg_bye"].includes(b.event_type)) s.runs += b.runs;
      if (!["wide", "no_ball"].includes(b.event_type)) s.balls++;
      if (!["wide", "no_ball", "bye", "leg_bye", "wicket"].includes(b.event_type)) {
        if (b.runs === 4) s.fours++;
        if (b.runs === 6) s.sixes++;
      }
      if (b.event_type === "wicket" && b.dismissed_batsman_id === bid) {
        s.dismissed = true;
        s.wicketData = { type: b.wicket_type, fielderId: b.fielder_id, bowlerId: b.bowler_id };
      }
    });
    return stats;
  };

  const computeBowlingStats = (events) => {
    const stats = {};
    events.forEach(b => {
      const bid = b.bowler_id;
      if (!bid) return;
      if (!stats[bid]) stats[bid] = { balls: 0, runs: 0, wickets: 0, maidens: 0 };
      const s = stats[bid];
      if (!["bye", "leg_bye"].includes(b.event_type)) s.runs += b.runs;
      if (!["wide", "no_ball"].includes(b.event_type)) s.balls++;
      if (b.event_type === "wicket" && !["run_out", "handled_ball"].includes(b.wicket_type)) s.wickets++;
    });
    return stats;
  };

  const fmtDismissal = (uid, events) => {
    const wkt = events.find(b => b.event_type === "wicket" && b.dismissed_batsman_id === uid);
    if (!wkt) return "not out";
    const t = wkt.wicket_type || "out";
    const fielder = wkt.fielder_id ? getPlayerName(wkt.fielder_id) : null;
    const bowler = wkt.bowler_id ? getPlayerName(wkt.bowler_id) : null;
    if (t === "bowled") return `b ${bowler}`;
    if (t === "caught") return fielder ? `c ${fielder} b ${bowler}` : `c&b ${bowler}`;
    if (t === "caught_bowled") return `c&b ${bowler}`;
    if (t === "lbw") return `lbw b ${bowler}`;
    if (t === "run_out") return fielder ? `run out (${fielder})` : "run out";
    if (t === "stumped") return `st ${fielder || "?"} b ${bowler}`;
    if (t === "hit_wicket") return `hit wicket b ${bowler}`;
    return t.replace(/_/g, " ");
  };

  const getScorecardForInnings = (inn) => {
    const events = ballEvents.filter(b => b.innings_id === inn.id);
    const batStats = computeBattingStats(events);
    const bowlStats = computeBowlingStats(events);
    const battingIds = inn.batting_team_id === match?.team_a_id ? teamAPlayerIds : teamBPlayerIds;
    const bowlingIds = inn.bowling_team_id === match?.team_a_id ? teamAPlayerIds : teamBPlayerIds;

    const battingOrder = battingIds.filter(id => batStats[id]);
    const bowlingOrder = bowlingIds.filter(id => bowlStats[id]);

    const extras = events
      .filter(b => ["wide", "no_ball", "bye", "leg_bye"].includes(b.event_type))
      .reduce((sum, b) => sum + (b.runs || 0), 0);

    const fow = events
      .filter(b => b.event_type === "wicket")
      .map(b => ({
        wicket: 0, runs: 0,
        batsman: getPlayerName(b.dismissed_batsman_id),
        over: `${b.over_number}.${b.ball_number}`,
        bowler_id: b.bowler_id,
      }));
    fow.forEach((f, i) => { f.wicket = i + 1; });

    return { events, batStats, bowlStats, battingOrder, bowlingOrder, extras, fow };
  };

  // ── Confirm Participation ─────────────────────────────────────
  const confirmParticipation = async () => {
    setConfirming(true);
    try {
      await base44.entities.MatchParticipant.create({ match_id: matchId, user_id: user.id, team_id: "" });
      setHasConfirmed(true);
      setParticipants(prev => [...prev, { match_id: matchId, user_id: user.id }]);
      toast({ title: "Confirmed! 🏏", description: "You've confirmed your participation." });
    } catch {
      toast({ title: "Error", description: "Failed to confirm.", variant: "destructive" });
    }
    setConfirming(false);
  };

  const statusColor = {
    upcoming: "bg-chart-2/10 text-chart-2 border-chart-2/20",
    live: "bg-red-500/10 text-red-400 border-red-500/20",
    completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    cancelled: "bg-muted text-muted-foreground",
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-52 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!match) {
    return (
      <div className="text-center py-16">
        <Swords className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-muted-foreground">Match not found</p>
        <Link to="/matches"><Button variant="outline" className="mt-4 rounded-xl"><ArrowLeft className="w-4 h-4 mr-2" />Back</Button></Link>
      </div>
    );
  }

  const inn1 = innings.find(i => i.innings_number === 1);
  const inn2 = innings.find(i => i.innings_number === 2);
  const teamAInnings = innings.find(i => i.batting_team_id === match.team_a_id);
  const teamBInnings = innings.find(i => i.batting_team_id === match.team_b_id);
  const liveInnings = innings.find(i => i.status === "in_progress");

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link to="/matches" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back to Matches
      </Link>

      {/* Match Header Card */}
      <Card className="glass border-border/30 overflow-hidden">
        <div className="bg-gradient-to-br from-primary/10 via-transparent to-chart-2/10 p-6">
          <div className="flex items-center justify-between mb-4">
            <Badge className={`${statusColor[match.status] || ""} ${match.status === "live" ? "animate-pulse" : ""}`}>
              {match.status === "live" ? "🔴 LIVE" : match.status.charAt(0).toUpperCase() + match.status.slice(1)}
            </Badge>
            <span className="text-xs text-muted-foreground">{match.custom_overs} overs • {match.ball_type} ball</span>
          </div>

          {/* Teams vs */}
          <div className="flex items-stretch gap-4">
            {/* Team A */}
            <div className="flex-1 text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-chart-2/30 to-primary/30 flex items-center justify-center mx-auto mb-2 border border-border/30">
                {teamA?.team_logo ? (
                  <img src={teamA.team_logo} alt="" className="w-12 h-12 rounded-xl object-cover" />
                ) : (
                  <Shield className="w-8 h-8 text-chart-2" />
                )}
              </div>
              <p className="font-display font-bold text-lg text-foreground leading-tight">{teamA?.team_name || "Team A"}</p>
              {teamAInnings && (
                <p className="text-2xl font-display font-black text-foreground mt-1">
                  {teamAInnings.total_runs}/{teamAInnings.total_wickets}
                </p>
              )}
              {teamAInnings && (
                <p className="text-xs text-muted-foreground">
                  ({fmtOvers(teamAInnings.current_over, teamAInnings.current_ball)} ov)
                </p>
              )}
            </div>

            {/* VS */}
            <div className="flex flex-col items-center justify-center px-2">
              <span className="font-display font-bold text-2xl text-muted-foreground">VS</span>
            </div>

            {/* Team B */}
            <div className="flex-1 text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-chart-3/30 to-chart-4/30 flex items-center justify-center mx-auto mb-2 border border-border/30">
                {teamB?.team_logo ? (
                  <img src={teamB.team_logo} alt="" className="w-12 h-12 rounded-xl object-cover" />
                ) : (
                  <Shield className="w-8 h-8 text-chart-3" />
                )}
              </div>
              <p className="font-display font-bold text-lg text-foreground leading-tight">{teamB?.team_name || "Team B"}</p>
              {teamBInnings && (
                <p className="text-2xl font-display font-black text-foreground mt-1">
                  {teamBInnings.total_runs}/{teamBInnings.total_wickets}
                </p>
              )}
              {teamBInnings && (
                <p className="text-xs text-muted-foreground">
                  ({fmtOvers(teamBInnings.current_over, teamBInnings.current_ball)} ov)
                </p>
              )}
            </div>
          </div>

          {/* Result banner */}
          {match.status === "completed" && match.result_description && (
            <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center">
              <Trophy className="w-5 h-5 text-chart-3 inline mr-2" />
              <span className="font-semibold text-emerald-400">{match.result_description}</span>
            </div>
          )}

          {/* Live: target banner */}
          {match.status === "live" && liveInnings?.innings_number === 2 && inn1 && (
            <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-center">
              <Target className="w-4 h-4 text-amber-400 inline mr-2" />
              <span className="text-amber-400 font-semibold text-sm">
                Target: {inn1.total_runs + 1} •{" "}
                {inn1.total_runs + 1 - (liveInnings.total_runs || 0)} needed from{" "}
                {(match.custom_overs - liveInnings.current_over) * 6 - liveInnings.current_ball} balls
              </span>
            </div>
          )}
        </div>

        <CardContent className="pt-0 pb-4 px-6 border-t border-border/20 space-y-3">
          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground pt-3">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4" />
              {match.ground_name}{match.area ? `, ${match.area}` : ""}, {match.city}
            </span>
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              {match.date}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {match.start_time}
            </span>
          </div>
          {match.description && (
            <p className="text-sm text-muted-foreground">{match.description}</p>
          )}
          <div className="flex gap-2 pt-1 flex-wrap">
            {(match.status === "live" || match.status === "upcoming") && (
              <Link to={`/matches/${matchId}/score`}>
                <Button className="rounded-xl gap-2" size="sm">
                  <Play className="w-4 h-4" />
                  {match.status === "live" ? "Live Scoring" : "Open Scorer"}
                </Button>
              </Link>
            )}
            {match.status === "upcoming" && user && (
              <Button variant="outline" size="sm" className="rounded-xl gap-2"
                disabled={confirming || hasConfirmed}
                onClick={confirmParticipation}>
                <CheckCircle2 className="w-4 h-4" />
                {hasConfirmed ? "Confirmed ✓" : confirming ? "Saving..." : "Confirm Participation"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tabs for scorecard / participants / commentary */}
      {innings.length > 0 ? (
        <Tabs defaultValue={match.status === "live" ? "live" : "scorecard"}>
          <TabsList className="w-full rounded-xl">
            {match.status === "live" && <TabsTrigger value="live" className="flex-1">Live</TabsTrigger>}
            <TabsTrigger value="scorecard" className="flex-1">Scorecard</TabsTrigger>
            <TabsTrigger value="commentary" className="flex-1">Commentary</TabsTrigger>
            <TabsTrigger value="players" className="flex-1">Players</TabsTrigger>
          </TabsList>

          {/* Live Tab */}
          {match.status === "live" && (
            <TabsContent value="live" className="mt-4">
              {liveInnings && (() => {
                const { batStats, bowlStats, battingOrder, bowlingOrder } = getScorecardForInnings(liveInnings);
                const battingT = liveInnings.batting_team_id === match.team_a_id ? teamA : teamB;
                const currentOverBalls = ballEvents.filter(b =>
                  b.innings_id === liveInnings.id && b.over_number === liveInnings.current_over
                );
                return (
                  <div className="space-y-4">
                    {/* Current over */}
                    <Card className="glass border-border/30">
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <Activity className="w-4 h-4 text-red-400" />
                          <span className="text-sm font-semibold text-foreground">
                            Over {liveInnings.current_over + 1} • {battingT?.team_name} batting
                          </span>
                          <Badge className="ml-auto bg-red-500/10 text-red-400 animate-pulse">LIVE</Badge>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          {currentOverBalls.length === 0 ? (
                            <span className="text-xs text-muted-foreground italic">Over starting...</span>
                          ) : currentOverBalls.map((b, i) => <BallDot key={b.id || i} ball={b} />)}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Batsmen */}
                    <Card className="glass border-border/30">
                      <CardContent className="p-4">
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { uid: liveInnings.striker_id, label: "Striker *" },
                            { uid: liveInnings.non_striker_id, label: "Non-Striker" },
                          ].map(({ uid, label }) => {
                            const s = batStats[uid] || { runs: 0, balls: 0, fours: 0, sixes: 0 };
                            return (
                              <div key={uid} className="bg-accent/20 rounded-xl p-3">
                                <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
                                <p className="font-semibold text-foreground text-sm truncate">{getPlayerName(uid)}</p>
                                <p className="text-xl font-display font-black text-foreground">{s.runs}<span className="text-xs text-muted-foreground font-normal ml-1">({s.balls})</span></p>
                                <p className="text-xs text-muted-foreground">{s.fours}×4 · {s.sixes}×6</p>
                              </div>
                            );
                          })}
                        </div>
                        {liveInnings.current_bowler_id && (
                          <div className="mt-3 pt-3 border-t border-border/20 flex items-center gap-3">
                            <Activity className="w-4 h-4 text-chart-3 flex-shrink-0" />
                            <div>
                              <p className="text-xs text-muted-foreground">Bowling</p>
                              <p className="text-sm font-semibold text-foreground">{getPlayerName(liveInnings.current_bowler_id)}</p>
                              {(() => {
                                const s = bowlStats[liveInnings.current_bowler_id] || { balls: 0, runs: 0, wickets: 0 };
                                const ov = `${Math.floor(s.balls / 6)}.${s.balls % 6}`;
                                return <p className="text-xs text-muted-foreground">{ov} ov · {s.runs} runs · {s.wickets}w</p>;
                              })()}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                );
              })()}
            </TabsContent>
          )}

          {/* Scorecard Tab */}
          <TabsContent value="scorecard" className="mt-4 space-y-6">
            {innings.map(inn => {
              const { batStats, bowlStats, battingOrder, bowlingOrder, extras, fow } = getScorecardForInnings(inn);
              const events = ballEvents.filter(b => b.innings_id === inn.id);
              const battingT = inn.batting_team_id === match.team_a_id ? teamA : teamB;
              const bowlingT = inn.bowling_team_id === match.team_a_id ? teamA : teamB;
              return (
                <Card key={inn.id} className="glass border-border/30">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="font-display text-base flex items-center gap-2">
                        <Shield className="w-4 h-4 text-primary" />
                        {battingT?.team_name} — Innings {inn.innings_number}
                      </CardTitle>
                      <Badge variant="outline" className="font-mono">
                        {inn.total_runs}/{inn.total_wickets} ({fmtOvers(inn.current_over, inn.current_ball)} ov)
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5 pt-0">
                    {/* Batting table */}
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5" /> Batting
                      </p>
                      <div className="overflow-x-auto rounded-xl border border-border/20">
                        <table className="w-full text-xs min-w-[500px]">
                          <thead className="bg-accent/30">
                            <tr>
                              <th className="text-left p-2.5 font-semibold text-muted-foreground">Batsman</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground min-w-[60px]">R</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground min-w-[40px]">B</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground min-w-[40px]">4s</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground min-w-[40px]">6s</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground min-w-[60px]">SR</th>
                            </tr>
                          </thead>
                          <tbody>
                            {battingOrder.map(uid => {
                              const s = batStats[uid];
                              const sr = s.balls > 0 ? ((s.runs / s.balls) * 100).toFixed(1) : "—";
                              const notOut = !s.dismissed;
                              return (
                                <tr key={uid} className="border-t border-border/10 hover:bg-accent/10">
                                  <td className="p-2.5">
                                    <Link to={`/players/${uid}`} className="hover:underline">
                                      <p className="font-semibold text-foreground">{getPlayerName(uid)}{notOut && inn.status !== "in_progress" ? "*" : ""}</p>
                                    </Link>
                                    <p className="text-muted-foreground text-[10px] mt-0.5 truncate max-w-[180px]">
                                      {fmtDismissal(uid, events)}
                                    </p>
                                  </td>
                                  <td className={`p-2 text-center font-bold text-sm ${s.runs >= 100 ? "text-amber-400" : s.runs >= 50 ? "text-emerald-400" : "text-foreground"}`}>
                                    {s.runs}
                                  </td>
                                  <td className="p-2 text-center text-muted-foreground">{s.balls}</td>
                                  <td className="p-2 text-center text-muted-foreground">{s.fours}</td>
                                  <td className="p-2 text-center text-muted-foreground">{s.sixes}</td>
                                  <td className="p-2 text-center text-muted-foreground">{sr}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot className="border-t border-border/20">
                            <tr>
                              <td colSpan={6} className="p-2.5 text-xs text-muted-foreground">
                                Extras: {extras} (nb, wd, b, lb)
                                <span className="ml-4 font-semibold text-foreground">
                                  Total: {inn.total_runs}/{inn.total_wickets} ({fmtOvers(inn.current_over, inn.current_ball)} ov)
                                </span>
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    {/* Bowling table */}
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5" /> Bowling — {bowlingT?.team_name}
                      </p>
                      <div className="overflow-x-auto rounded-xl border border-border/20">
                        <table className="w-full text-xs min-w-[400px]">
                          <thead className="bg-accent/30">
                            <tr>
                              <th className="text-left p-2.5 font-semibold text-muted-foreground">Bowler</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground">O</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground">M</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground">R</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground">W</th>
                              <th className="p-2 text-center font-semibold text-muted-foreground">Eco</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bowlingOrder.map(uid => {
                              const s = bowlStats[uid];
                              const overs = Math.floor(s.balls / 6);
                              const rem = s.balls % 6;
                              const eco = s.balls > 0 ? (s.runs / ((overs + rem / 6) || 0.1)).toFixed(1) : "—";
                              return (
                                <tr key={uid} className="border-t border-border/10 hover:bg-accent/10">
                                  <td className="p-2.5">
                                    <Link to={`/players/${uid}`} className="hover:underline">
                                      <p className="font-semibold text-foreground">{getPlayerName(uid)}</p>
                                    </Link>
                                  </td>
                                  <td className="p-2 text-center text-muted-foreground">{overs}.{rem}</td>
                                  <td className="p-2 text-center text-muted-foreground">{s.maidens}</td>
                                  <td className="p-2 text-center text-muted-foreground">{s.runs}</td>
                                  <td className={`p-2 text-center font-bold ${s.wickets >= 5 ? "text-amber-400" : s.wickets >= 3 ? "text-red-400" : "text-foreground"}`}>
                                    {s.wickets}
                                  </td>
                                  <td className="p-2 text-center text-muted-foreground">{eco}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Fall of Wickets */}
                    {fow.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Fall of Wickets</p>
                        <div className="flex flex-wrap gap-2">
                          {fow.map((f, i) => (
                            <Badge key={i} variant="outline" className="text-[10px]">
                              {i + 1}st: {f.batsman} ({f.over})
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>

          {/* Commentary Tab */}
          <TabsContent value="commentary" className="mt-4">
            {innings.map(inn => {
              const events = [...ballEvents.filter(b => b.innings_id === inn.id)].reverse();
              const battingT = inn.batting_team_id === match.team_a_id ? teamA : teamB;
              return (
                <Card key={inn.id} className="glass border-border/30 mb-4">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-display">
                      Innings {inn.innings_number} — {battingT?.team_name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-1.5 max-h-96 overflow-y-auto">
                    {events.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No balls bowled</p>}
                    {events.map((ball, i) => {
                      const isWkt = ball.event_type === "wicket";
                      const isBdy = ball.runs === 4 || ball.runs === 6;
                      return (
                        <div key={ball.id || i} className={`flex gap-3 p-2.5 rounded-xl text-xs ${isWkt ? "bg-red-500/10 border border-red-500/20" : isBdy ? "bg-emerald-500/10" : "hover:bg-accent/20"}`}>
                          <span className="text-muted-foreground font-mono w-8 flex-shrink-0">{ball.over_number}.{ball.ball_number + 1}</span>
                          <BallDot ball={ball} />
                          <span className="text-foreground flex-1">
                            <strong>{getPlayerName(ball.bowler_id)}</strong> to <strong>{getPlayerName(ball.batsman_id)}</strong>
                            {isWkt ? `, OUT! ${(ball.wicket_type || "out").replace(/_/g, " ")}` : `, ${ball.runs} run${ball.runs !== 1 ? "s" : ""}`}
                            {ball.event_type === "wide" ? " (wide)" : ball.event_type === "no_ball" ? " (no ball)" : ""}
                          </span>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>

          {/* Players Tab */}
          <TabsContent value="players" className="mt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[{ team: teamA, ids: teamAPlayerIds }, { team: teamB, ids: teamBPlayerIds }].map(({ team, ids }) => (
                <Card key={team?.id} className="glass border-border/30">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-display flex items-center gap-2">
                      <Shield className="w-4 h-4 text-primary" />
                      {team?.team_name || "Team"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-2">
                    {ids.length === 0 && <p className="text-xs text-muted-foreground">No players added to this team yet</p>}
                    {ids.map(uid => {
                      const u = userMap[uid];
                      return (
                        <Link key={uid} to={`/players/${uid}`}
                          className="flex items-center gap-3 p-2 rounded-xl hover:bg-accent/30 transition-colors">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-xs font-bold flex-shrink-0">
                            {(u?.full_name || u?.email || "?")[0].toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{u?.full_name || u?.username || "Player"}</p>
                            {u?.username && <p className="text-xs text-muted-foreground">@{u.username}</p>}
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        </Link>
                      );
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      ) : (
        /* No innings yet */
        <Card className="glass border-border/30">
          <CardContent className="p-6 text-center text-muted-foreground">
            <Swords className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">
              {match.status === "upcoming"
                ? "Match hasn't started yet. Come back when it goes live!"
                : "No innings data yet."}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
