import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, Play, Trophy, RotateCcw, Target, Zap,
  ChevronRight, Users, Shield, Activity, Hash,
} from "lucide-react";

const WICKET_TYPES = [
  { value: "bowled", label: "Bowled" },
  { value: "caught", label: "Caught" },
  { value: "lbw", label: "LBW" },
  { value: "run_out", label: "Run Out" },
  { value: "stumped", label: "Stumped" },
  { value: "hit_wicket", label: "Hit Wicket" },
  { value: "caught_bowled", label: "Caught & Bowled" },
  { value: "handled_ball", label: "Handled Ball" },
];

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
    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold border border-border/30 ${cls}`}>
      {label}
    </div>
  );
}

function PlayerSelectDialog({ open, title, players, userMap, exclude = [], onSelect, onClose }) {
  const available = players.filter(id => !exclude.includes(id));
  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display">{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {available.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">No players available</p>
          )}
          {available.map(uid => {
            const u = userMap[uid];
            if (!u) return null;
            return (
              <button
                key={uid}
                onClick={() => onSelect(uid)}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-accent transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-sm font-bold flex-shrink-0">
                  {(u.full_name || u.email || "?")[0].toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">{u.full_name || u.username || u.email}</p>
                  {u.username && <p className="text-xs text-muted-foreground">@{u.username}</p>}
                </div>
              </button>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function LiveScoring() {
  const { matchId } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const [match, setMatch] = useState(null);
  const [teamA, setTeamA] = useState(null);
  const [teamB, setTeamB] = useState(null);
  const [allInnings, setAllInnings] = useState([]);
  const [currentInnings, setCurrentInnings] = useState(null);
  const [ballEvents, setBallEvents] = useState([]);
  const [userMap, setUserMap] = useState({});
  const [teamAPlayerIds, setTeamAPlayerIds] = useState([]);
  const [teamBPlayerIds, setTeamBPlayerIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [tab, setTab] = useState("score");

  // Player selection dialog
  const [playerSelectConfig, setPlayerSelectConfig] = useState(null);

  // Wicket dialog
  const [showWicketDialog, setShowWicketDialog] = useState(false);
  const [wicketForm, setWicketForm] = useState({
    wicketType: "bowled", fielderId: "", outBatsmanId: "",
  });

  // Extra runs dialog (for WD+runs, NB+runs, BYE+runs, LB+runs)
  const [extraPending, setExtraPending] = useState(null);
  const [extraRuns, setExtraRuns] = useState(0);

  // ── Load data ───────────────────────────────────────────────
  useEffect(() => {
    if (!matchId) return;
    loadAll();
  }, [matchId]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const matchData = await base44.entities.Match.get(matchId);
      setMatch(matchData);

      const [tA, tB] = await Promise.all([
        base44.entities.Team.get(matchData.team_a_id).catch(() => null),
        base44.entities.Team.get(matchData.team_b_id).catch(() => null),
      ]);
      setTeamA(tA);
      setTeamB(tB);

      const [innings, membersA, membersB] = await Promise.all([
        base44.entities.Innings.filter({ match_id: matchId }, "innings_number", 10).catch(() => []),
        base44.entities.TeamMember.filter({ team_id: matchData.team_a_id }).catch(() => []),
        base44.entities.TeamMember.filter({ team_id: matchData.team_b_id }).catch(() => []),
      ]);

      setAllInnings(innings);
      const inProgress = innings.find(i => i.status === "in_progress") || null;
      setCurrentInnings(inProgress);

      const aIds = membersA.map(m => m.user_id);
      const bIds = membersB.map(m => m.user_id);
      setTeamAPlayerIds(aIds);
      setTeamBPlayerIds(bIds);

      const allUserIds = [...new Set([...aIds, ...bIds])];
      if (allUserIds.length > 0) {
        const allUsers = await base44.entities.User.list("-created_date", 500).catch(() => []);
        const uMap = {};
        allUsers.forEach(u => (uMap[u.id] = u));
        setUserMap(uMap);
      }

      if (inProgress) {
        const events = await base44.entities.BallEvent.filter(
          { innings_id: inProgress.id }, "over_number", 2000
        ).catch(() => []);
        setBallEvents(events);
      } else if (innings.length > 0) {
        const completedIds = innings.map(i => i.id);
        const allEvents = await Promise.all(
          completedIds.map(id =>
            base44.entities.BallEvent.filter({ innings_id: id }, "over_number", 2000).catch(() => [])
          )
        );
        setBallEvents(allEvents.flat());
      }
    } catch (e) {
      console.error("Load error", e);
    }
    setLoading(false);
  };

  // SSE subscriptions
  useEffect(() => {
    if (!matchId) return;
    const unsub = base44.entities.Innings.subscribe((ev) => {
      if (ev.data.match_id === matchId) {
        setAllInnings(prev => {
          const idx = prev.findIndex(i => i.id === ev.data.id);
          if (idx >= 0) { const n = [...prev]; n[idx] = ev.data; return n; }
          return [...prev, ev.data];
        });
        if (ev.data.status === "in_progress") setCurrentInnings(ev.data);
      }
    });
    return unsub;
  }, [matchId]);

  useEffect(() => {
    if (!currentInnings?.id) return;
    const unsub = base44.entities.BallEvent.subscribe((ev) => {
      if (ev.data.innings_id === currentInnings.id) {
        setBallEvents(prev => {
          if (prev.find(b => b.id === ev.data.id)) return prev;
          return [...prev, ev.data];
        });
      }
    });
    return unsub;
  }, [currentInnings?.id]);

  // ── Computed data ────────────────────────────────────────────
  const inningsEvents = useCallback((inningsId) =>
    ballEvents.filter(b => b.innings_id === inningsId), [ballEvents]);

  const currentEvents = useMemo(() =>
    currentInnings ? inningsEvents(currentInnings.id) : [], [inningsEvents, currentInnings?.id]);

  const currentOverBalls = useMemo(() => {
    if (!currentInnings) return [];
    return currentEvents.filter(b => b.over_number === (currentInnings.current_over || 0));
  }, [currentEvents, currentInnings?.current_over]);

  const computeBattingStats = useCallback((events) => {
    const stats = {};
    events.forEach(b => {
      const bid = b.batsman_id;
      if (!bid) return;
      if (!stats[bid]) stats[bid] = { runs: 0, balls: 0, fours: 0, sixes: 0, dismissed: false, howOut: null };
      const s = stats[bid];
      if (!["wide", "bye", "leg_bye"].includes(b.event_type)) s.runs += b.runs;
      if (!["wide", "no_ball"].includes(b.event_type)) s.balls++;
      if (!["wide", "no_ball", "bye", "leg_bye", "wicket"].includes(b.event_type)) {
        if (b.runs === 4) s.fours++;
        if (b.runs === 6) s.sixes++;
      }
      if (b.event_type === "wicket" && b.dismissed_batsman_id === bid) {
        s.dismissed = true;
        s.howOut = b.wicket_type || "out";
      }
    });
    return stats;
  }, []);

  const computeBowlingStats = useCallback((events) => {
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
  }, []);

  const currentBatStats = useMemo(() => computeBattingStats(currentEvents), [computeBattingStats, currentEvents]);
  const currentBowlStats = useMemo(() => computeBowlingStats(currentEvents), [computeBowlingStats, currentEvents]);

  const getPlayerName = (uid) => {
    if (!uid) return "—";
    const u = userMap[uid];
    return u?.full_name || u?.username || u?.email || uid.slice(0, 8);
  };

  const fmtOvers = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

  const battingTeamIds = currentInnings
    ? (currentInnings.batting_team_id === match?.team_a_id ? teamAPlayerIds : teamBPlayerIds)
    : [];
  const bowlingTeamIds = currentInnings
    ? (currentInnings.bowling_team_id === match?.team_a_id ? teamAPlayerIds : teamBPlayerIds)
    : [];
  const battingTeam = currentInnings
    ? (currentInnings.batting_team_id === match?.team_a_id ? teamA : teamB)
    : null;
  const bowlingTeam = currentInnings
    ? (currentInnings.bowling_team_id === match?.team_a_id ? teamA : teamB)
    : null;

  const dismissedIds = currentInnings?.dismissed_ids || [];
  const availableBatsmen = battingTeamIds.filter(id =>
    id !== currentInnings?.striker_id &&
    id !== currentInnings?.non_striker_id &&
    !dismissedIds.includes(id)
  );

  // Target for 2nd innings
  const firstInnings = allInnings.find(i => i.innings_number === 1 && i.status === "completed");
  const target = firstInnings && currentInnings?.innings_number === 2
    ? (firstInnings.total_runs + 1) : null;
  const runsNeeded = target ? target - (currentInnings?.total_runs || 0) : null;
  const ballsLeft = target && currentInnings
    ? (match?.custom_overs || 20) * 6 - ((currentInnings.current_over || 0) * 6 + (currentInnings.current_ball || 0))
    : null;
  const rrr = runsNeeded && ballsLeft > 0 ? ((runsNeeded / ballsLeft) * 6).toFixed(2) : null;
  const crr = currentInnings?.total_runs > 0 && (currentInnings?.current_over * 6 + currentInnings?.current_ball) > 0
    ? ((currentInnings.total_runs / ((currentInnings.current_over * 6 + currentInnings.current_ball) / 6)).toFixed(2))
    : "0.00";

  // ── Actions ──────────────────────────────────────────────────
  const startMatch = async () => {
    try {
      await base44.entities.Match.update(matchId, { status: "live" });
      setMatch(prev => ({ ...prev, status: "live" }));
      toast({ title: "Match started! 🏏" });
    } catch {
      toast({ title: "Error", description: "Failed to start match.", variant: "destructive" });
    }
  };

  const setupToss = async (tossWinnerId, battingFirstId) => {
    try {
      await base44.entities.Match.update(matchId, { toss_winner_id: tossWinnerId, batting_first_id: battingFirstId });
      setMatch(prev => ({ ...prev, toss_winner_id: tossWinnerId, batting_first_id: battingFirstId }));
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const startInnings = async (battingTeamId, bowlingTeamId, number) => {
    const battingIds = battingTeamId === match.team_a_id ? teamAPlayerIds : teamBPlayerIds;
    const bowlingIds = bowlingTeamId === match.team_a_id ? teamAPlayerIds : teamBPlayerIds;

    let striker = null, nonStriker = null, bowler = null;
    await new Promise(resolve => {
      setPlayerSelectConfig({
        title: "Select Opening Batsman (Striker)",
        players: battingIds,
        exclude: [],
        callback: (p) => { striker = p; resolve(); },
        step: 1, total: 3,
      });
    });
    setPlayerSelectConfig(null);

    await new Promise(resolve => {
      setPlayerSelectConfig({
        title: "Select Opening Batsman (Non-Striker)",
        players: battingIds,
        exclude: [striker],
        callback: (p) => { nonStriker = p; resolve(); },
        step: 2, total: 3,
      });
    });
    setPlayerSelectConfig(null);

    await new Promise(resolve => {
      setPlayerSelectConfig({
        title: "Select Opening Bowler",
        players: bowlingIds,
        exclude: [],
        callback: (p) => { bowler = p; resolve(); },
        step: 3, total: 3,
      });
    });
    setPlayerSelectConfig(null);

    try {
      const inn = await base44.entities.Innings.create({
        match_id: matchId,
        batting_team_id: battingTeamId,
        bowling_team_id: bowlingTeamId,
        innings_number: number,
        status: "in_progress",
        total_runs: 0,
        total_wickets: 0,
        current_over: 0,
        current_ball: 0,
        striker_id: striker,
        non_striker_id: nonStriker,
        current_bowler_id: bowler,
        dismissed_ids: [],
        over_bowlers: [bowler],
      });
      setCurrentInnings(inn);
      setAllInnings(prev => [...prev, inn]);
      setBallEvents([]);
      toast({ title: `Innings ${number} started! 🏏` });
    } catch {
      toast({ title: "Error starting innings", variant: "destructive" });
    }
  };

  const doRecordBall = async (eventType, wicketData = null, extras = 0) => {
    if (!currentInnings || scoring) return;
    setScoring(true);
    try {
      const isWide = eventType === "wide";
      const isNoBall = eventType === "no_ball";
      const isWicket = eventType === "wicket";
      const isBye = eventType === "bye";
      const isLegBye = eventType === "leg_bye";
      const isLegalDelivery = !isWide && !isNoBall;

      let runs = 0;
      if (isWide) runs = 1 + extras;
      else if (isNoBall) runs = 1 + extras;
      else if (isBye || isLegBye) runs = extras;
      else if (!isWicket) runs = parseInt(eventType, 10) || 0;

      const strId = currentInnings.striker_id;
      const nonStrId = currentInnings.non_striker_id;
      const bowlId = currentInnings.current_bowler_id;
      const curOver = currentInnings.current_over || 0;
      const curBall = currentInnings.current_ball || 0;

      let newBall = curBall;
      let newOver = curOver;
      let overCompleted = false;

      if (isLegalDelivery) {
        newBall = curBall + 1;
        if (newBall >= 6) { newBall = 0; newOver = curOver + 1; overCompleted = true; }
      }

      const newRuns = (currentInnings.total_runs || 0) + runs;
      const outBatsmanId = (wicketData?.outBatsmanId) || strId;
      const newWickets = (currentInnings.total_wickets || 0) + (isWicket ? 1 : 0);

      const ballEvent = await base44.entities.BallEvent.create({
        innings_id: currentInnings.id,
        match_id: matchId,
        over_number: curOver,
        ball_number: curBall,
        runs,
        event_type: eventType,
        batsman_id: strId,
        bowler_id: bowlId,
        non_striker_id: nonStrId,
        is_extra: !isLegalDelivery || isBye || isLegBye,
        is_legal_delivery: isLegalDelivery,
        ...(isWicket ? {
          wicket_type: wicketData?.wicketType || "bowled",
          dismissed_batsman_id: outBatsmanId,
          fielder_id: wicketData?.fielderId || null,
        } : {}),
      });

      setBallEvents(prev => [...prev, ballEvent]);

      const inningsUpdate = {
        total_runs: newRuns,
        total_wickets: newWickets,
        current_over: newOver,
        current_ball: newBall,
      };

      // Strike rotation
      const batRuns = (!isBye && !isLegBye && !isWicket) ? runs : 0;
      const shouldRotateStrike = isLegalDelivery && (batRuns % 2 === 1);
      const rotateAtOverEnd = overCompleted;

      if (!isWicket) {
        if (shouldRotateStrike && !rotateAtOverEnd) {
          inningsUpdate.striker_id = nonStrId;
          inningsUpdate.non_striker_id = strId;
        } else if (!shouldRotateStrike && rotateAtOverEnd) {
          inningsUpdate.striker_id = nonStrId;
          inningsUpdate.non_striker_id = strId;
        } else if (shouldRotateStrike && rotateAtOverEnd) {
          // both: net effect = no rotate
        }
      }

      // Track dismissed
      if (isWicket) {
        const prev = currentInnings.dismissed_ids || [];
        inningsUpdate.dismissed_ids = [...prev, outBatsmanId];
      }

      await base44.entities.Innings.update(currentInnings.id, inningsUpdate);
      setCurrentInnings(prev => ({ ...prev, ...inningsUpdate }));

      const allOut = newWickets >= 10;
      if (allOut) {
        await finishInnings({ ...currentInnings, ...inningsUpdate });
      } else if (isWicket && !allOut) {
        // Prompt new batsman
        await new Promise(resolve => {
          const dismissed = [...(currentInnings.dismissed_ids || []), outBatsmanId];
          const stillIn = [inningsUpdate.striker_id || strId, inningsUpdate.non_striker_id || nonStrId]
            .filter(Boolean);
          const exclude = [...new Set([...dismissed, ...stillIn])];
          setPlayerSelectConfig({
            title: "Select New Batsman",
            players: battingTeamIds,
            exclude,
            callback: async (newBatId) => {
              // New batsman comes in at the vacant end
              // If outBatsman was striker: new batsman is striker
              const update = outBatsmanId === strId
                ? { striker_id: newBatId, non_striker_id: inningsUpdate.non_striker_id || nonStrId }
                : { non_striker_id: newBatId, striker_id: inningsUpdate.striker_id || strId };
              await base44.entities.Innings.update(currentInnings.id, update);
              setCurrentInnings(prev => ({ ...prev, ...update }));
              resolve();
            },
          });
        });
        setPlayerSelectConfig(null);
        if (overCompleted) await promptBowlerChange(inningsUpdate);
      } else if (overCompleted) {
        await promptBowlerChange(inningsUpdate);
      }
    } catch (e) {
      console.error(e);
      toast({ title: "Error", description: "Failed to record ball.", variant: "destructive" });
    }
    setScoring(false);
  };

  const promptBowlerChange = async (inningsState) => {
    const lastBowler = inningsState?.current_bowler_id || currentInnings?.current_bowler_id;
    await new Promise(resolve => {
      setPlayerSelectConfig({
        title: "Select Next Bowler",
        players: bowlingTeamIds,
        exclude: [lastBowler],
        callback: async (newBowlerId) => {
          const update = { current_bowler_id: newBowlerId };
          await base44.entities.Innings.update(currentInnings.id, update);
          setCurrentInnings(prev => ({ ...prev, ...update }));
          resolve();
        },
        note: "Same bowler cannot bowl consecutive overs",
      });
    });
    setPlayerSelectConfig(null);
  };

  const handleBallButton = (eventType) => {
    if (eventType === "wicket") {
      setWicketForm({
        wicketType: "bowled",
        fielderId: "",
        outBatsmanId: currentInnings?.striker_id || "",
      });
      setShowWicketDialog(true);
    } else if (["wide", "no_ball", "bye", "leg_bye"].includes(eventType)) {
      setExtraPending(eventType);
      setExtraRuns(0);
    } else {
      doRecordBall(eventType);
    }
  };

  const confirmWicket = () => {
    setShowWicketDialog(false);
    doRecordBall("wicket", {
      wicketType: wicketForm.wicketType,
      fielderId: wicketForm.fielderId || null,
      outBatsmanId: wicketForm.outBatsmanId || currentInnings?.striker_id,
    });
  };

  const confirmExtra = () => {
    doRecordBall(extraPending, null, extraRuns);
    setExtraPending(null);
    setExtraRuns(0);
  };

  const undoLastBall = async () => {
    if (!currentInnings || currentEvents.length === 0) return;
    const last = [...currentEvents].sort((a, b) =>
      (a.over_number * 6 + a.ball_number) - (b.over_number * 6 + b.ball_number)
    ).at(-1);
    if (!last) return;
    try {
      await base44.entities.BallEvent.delete(last.id);
      setBallEvents(prev => prev.filter(b => b.id !== last.id));

      const runsToRemove = last.runs || 0;
      const wasWicket = last.event_type === "wicket";
      const wasLegal = last.is_legal_delivery !== false;
      let newOver = currentInnings.current_over || 0;
      let newBall = currentInnings.current_ball || 0;

      if (wasLegal) {
        if (newBall === 0 && newOver > 0) { newOver--; newBall = 5; }
        else if (newBall > 0) newBall--;
      }

      const inningsUpdate = {
        total_runs: Math.max(0, (currentInnings.total_runs || 0) - runsToRemove),
        total_wickets: Math.max(0, (currentInnings.total_wickets || 0) - (wasWicket ? 1 : 0)),
        current_over: newOver,
        current_ball: newBall,
      };

      if (wasWicket && last.dismissed_batsman_id) {
        const dismissed = (currentInnings.dismissed_ids || []).filter(id => id !== last.dismissed_batsman_id);
        inningsUpdate.dismissed_ids = dismissed;
        inningsUpdate.striker_id = last.dismissed_batsman_id;
      }

      await base44.entities.Innings.update(currentInnings.id, inningsUpdate);
      setCurrentInnings(prev => ({ ...prev, ...inningsUpdate }));
      toast({ title: "Last ball undone" });
    } catch {
      toast({ title: "Error", description: "Failed to undo.", variant: "destructive" });
    }
  };

  const finishInnings = async (inningsData = currentInnings) => {
    try {
      await base44.entities.Innings.update(inningsData.id, { status: "completed" });
      setCurrentInnings(prev => prev ? { ...prev, status: "completed" } : null);
      setAllInnings(prev => prev.map(i => i.id === inningsData.id ? { ...i, status: "completed" } : i));
      toast({ title: `Innings ${inningsData.innings_number} completed!` });
    } catch {
      toast({ title: "Error ending innings", variant: "destructive" });
    }
  };

  const finishMatch = async (winnerTeamId = null, resultDesc = "") => {
    try {
      await base44.entities.Match.update(matchId, {
        status: "completed",
        winner_team_id: winnerTeamId,
        result_description: resultDesc,
      });
      setMatch(prev => ({ ...prev, status: "completed", winner_team_id: winnerTeamId, result_description: resultDesc }));
      // Trigger stats calculation
      await fetch(`/api/matches/${matchId}/calculate-stats`, { method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("base44_token")}` }
      }).catch(() => {});
      toast({ title: "Match completed! Stats saved. 🏆" });
    } catch {
      toast({ title: "Error ending match", variant: "destructive" });
    }
  };

  const computeMatchResult = () => {
    const inn1 = allInnings.find(i => i.innings_number === 1);
    const inn2 = allInnings.find(i => i.innings_number === 2);
    if (!inn1 || !inn2) return { winnerTeamId: null, desc: "Match completed" };
    if (inn2.total_runs > inn1.total_runs) {
      const wicketsLeft = 10 - inn2.total_wickets;
      const winnerTeam = inn2.batting_team_id === match.team_a_id ? teamA : teamB;
      return {
        winnerTeamId: inn2.batting_team_id,
        desc: `${winnerTeam?.team_name} won by ${wicketsLeft} wicket${wicketsLeft !== 1 ? "s" : ""}`
      };
    } else if (inn1.total_runs > inn2.total_runs) {
      const runsDiff = inn1.total_runs - inn2.total_runs;
      const winnerTeam = inn1.batting_team_id === match.team_a_id ? teamA : teamB;
      return {
        winnerTeamId: inn1.batting_team_id,
        desc: `${winnerTeam?.team_name} won by ${runsDiff} run${runsDiff !== 1 ? "s" : ""}`
      };
    } else {
      return { winnerTeamId: null, desc: "Match tied" };
    }
  };

  // ── Scorecard component ───────────────────────────────────────
  const ScorecardView = ({ inningsData }) => {
    const events = inningsEvents(inningsData.id);
    const batStats = computeBattingStats(events);
    const bowlStats = computeBowlingStats(events);
    const battingIds = inningsData.batting_team_id === match?.team_a_id ? teamAPlayerIds : teamBPlayerIds;
    const bowlingIds = inningsData.bowling_team_id === match?.team_a_id ? teamAPlayerIds : teamBPlayerIds;
    const battingT = inningsData.batting_team_id === match?.team_a_id ? teamA : teamB;

    const activeBatsmen = battingIds.filter(id => batStats[id]);
    const activeBowlers = bowlingIds.filter(id => bowlStats[id]);

    const dismissedMap = {};
    events.filter(b => b.event_type === "wicket").forEach(b => {
      if (b.dismissed_batsman_id) {
        dismissedMap[b.dismissed_batsman_id] = {
          type: b.wicket_type,
          fielder: b.fielder_id ? getPlayerName(b.fielder_id) : null,
          bowler: b.bowler_id ? getPlayerName(b.bowler_id) : null,
        };
      }
    });

    const fmtDismissal = (uid) => {
      const d = dismissedMap[uid];
      if (!d) return "not out";
      const t = d.type || "out";
      if (t === "bowled") return `b ${d.bowler}`;
      if (t === "caught") return d.fielder ? `c ${d.fielder} b ${d.bowler}` : `c&b ${d.bowler}`;
      if (t === "caught_bowled") return `c&b ${d.bowler}`;
      if (t === "lbw") return `lbw b ${d.bowler}`;
      if (t === "run_out") return d.fielder ? `run out (${d.fielder})` : "run out";
      if (t === "stumped") return d.fielder ? `st ${d.fielder} b ${d.bowler}` : `st b ${d.bowler}`;
      if (t === "hit_wicket") return `hit wicket b ${d.bowler}`;
      return t;
    };

    const extrasTotal = events
      .filter(b => ["wide", "no_ball", "bye", "leg_bye"].includes(b.event_type))
      .reduce((sum, b) => sum + (b.runs || 0), 0);

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-primary" />
          <span className="font-semibold text-foreground">{battingT?.team_name} — Innings {inningsData.innings_number}</span>
          <Badge variant="outline" className="ml-auto">{inningsData.total_runs}/{inningsData.total_wickets} ({fmtOvers(inningsData.current_over * 6 + inningsData.current_ball)} ov)</Badge>
        </div>

        {/* Batting Table */}
        <div className="overflow-x-auto rounded-xl border border-border/30">
          <table className="w-full text-xs">
            <thead className="bg-accent/30">
              <tr>
                <th className="text-left p-2.5 font-semibold text-muted-foreground">Batsman</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">R</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">B</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">4s</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">6s</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">SR</th>
              </tr>
            </thead>
            <tbody>
              {activeBatsmen.map(uid => {
                const s = batStats[uid] || {};
                const sr = s.balls > 0 ? ((s.runs / s.balls) * 100).toFixed(1) : "0.0";
                const isDismissed = (inningsData.dismissed_ids || []).includes(uid);
                const isStriker = uid === inningsData.striker_id;
                const isNonStriker = uid === inningsData.non_striker_id;
                return (
                  <tr key={uid} className="border-t border-border/20 hover:bg-accent/10">
                    <td className="p-2.5">
                      <div className="font-medium text-foreground">
                        {getPlayerName(uid)}{isStriker ? " *" : isNonStriker ? " †" : ""}
                      </div>
                      <div className="text-muted-foreground text-[10px] truncate max-w-[140px]">
                        {fmtDismissal(uid)}
                      </div>
                    </td>
                    <td className={`p-2 text-center font-bold ${s.runs >= 50 ? "text-emerald-400" : "text-foreground"}`}>{s.runs}</td>
                    <td className="p-2 text-center text-muted-foreground">{s.balls}</td>
                    <td className="p-2 text-center text-muted-foreground">{s.fours}</td>
                    <td className="p-2 text-center text-muted-foreground">{s.sixes}</td>
                    <td className="p-2 text-center text-muted-foreground">{sr}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-border/30 bg-accent/10">
              <tr>
                <td colSpan={6} className="p-2 text-xs text-muted-foreground">
                  Extras: {extrasTotal} (nb, wd, b, lb)
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Bowling Table */}
        <div className="overflow-x-auto rounded-xl border border-border/30 mt-3">
          <table className="w-full text-xs">
            <thead className="bg-accent/30">
              <tr>
                <th className="text-left p-2.5 font-semibold text-muted-foreground">Bowler</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">O</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">M</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">R</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">W</th>
                <th className="p-2 font-semibold text-muted-foreground text-center">Eco</th>
              </tr>
            </thead>
            <tbody>
              {activeBowlers.map(uid => {
                const s = bowlStats[uid] || {};
                const overs = Math.floor(s.balls / 6);
                const rem = s.balls % 6;
                const eco = overs > 0 || rem > 0
                  ? (s.runs / (overs + rem / 6 || 0.1)).toFixed(1) : "0.0";
                const isCurrent = uid === inningsData.current_bowler_id;
                return (
                  <tr key={uid} className="border-t border-border/20 hover:bg-accent/10">
                    <td className="p-2.5">
                      <div className="font-medium text-foreground">
                        {getPlayerName(uid)}{isCurrent ? " *" : ""}
                      </div>
                    </td>
                    <td className="p-2 text-center text-muted-foreground">{overs}.{rem}</td>
                    <td className="p-2 text-center text-muted-foreground">{s.maidens}</td>
                    <td className="p-2 text-center text-muted-foreground">{s.runs}</td>
                    <td className={`p-2 text-center font-bold ${s.wickets >= 3 ? "text-red-400" : "text-foreground"}`}>{s.wickets}</td>
                    <td className="p-2 text-center text-muted-foreground">{eco}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // ── Commentary component ──────────────────────────────────────
  const CommentaryView = ({ inningsData }) => {
    const events = [...inningsEvents(inningsData.id)].reverse();
    return (
      <div className="space-y-2 max-h-[500px] overflow-y-auto">
        {events.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No balls bowled yet</p>}
        {events.map((ball, i) => {
          const isWkt = ball.event_type === "wicket";
          const isBoundary = ball.runs === 4 || ball.runs === 6;
          return (
            <div key={ball.id || i} className={`flex gap-3 p-2.5 rounded-xl text-xs ${isWkt ? "bg-red-500/10 border border-red-500/20" : isBoundary ? "bg-emerald-500/10" : "hover:bg-accent/20"}`}>
              <div className="flex-shrink-0 w-10 text-center">
                <span className="text-muted-foreground font-mono">{ball.over_number}.{ball.ball_number + 1}</span>
              </div>
              <BallDot ball={ball} />
              <div className="flex-1">
                <span className="text-foreground">
                  {getPlayerName(ball.bowler_id)} to {getPlayerName(ball.batsman_id)}
                  {isWkt ? `, OUT! ${ball.wicket_type?.replace("_", " ")}` : `, ${ball.runs} run${ball.runs !== 1 ? "s" : ""}`}
                  {ball.event_type === "wide" ? " (wide)" : ""}
                  {ball.event_type === "no_ball" ? " (no ball)" : ""}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ── Render ────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
      </div>
    );
  }

  if (!match) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground">Match not found</p>
        <Link to="/matches"><Button variant="outline" className="mt-4 rounded-xl"><ArrowLeft className="w-4 h-4 mr-2" />Back</Button></Link>
      </div>
    );
  }

  const completedInnings = allInnings.filter(i => i.status === "completed");
  const isMatchCompleted = match.status === "completed";
  const isAuthorizedScorer = match.created_by_id === user?.id || (match.scorer_ids || []).includes(user?.id);
  const canScore = !isMatchCompleted && isAuthorizedScorer;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Back */}
      <Link to={`/matches/${matchId}`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back to Match
      </Link>

      {/* Header */}
      <Card className="glass border-border/30">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-3">
            <Badge className={match.status === "live" ? "bg-red-500/10 text-red-400 border-red-500/20 animate-pulse" : match.status === "completed" ? "bg-emerald-500/10 text-emerald-400" : "bg-muted text-muted-foreground"}>
              {match.status === "live" ? "🔴 LIVE" : match.status.toUpperCase()}
            </Badge>
            <span className="text-xs text-muted-foreground">{match.custom_overs} overs • {match.ball_type}</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="text-center flex-1">
              <p className="font-display font-bold text-foreground text-lg">{teamA?.team_name || "Team A"}</p>
              {allInnings.find(i => i.batting_team_id === match.team_a_id) && (
                <p className="text-sm text-muted-foreground">
                  {allInnings.find(i => i.batting_team_id === match.team_a_id)?.total_runs}/
                  {allInnings.find(i => i.batting_team_id === match.team_a_id)?.total_wickets}
                </p>
              )}
            </div>
            <div className="text-muted-foreground font-display font-bold px-4">VS</div>
            <div className="text-center flex-1">
              <p className="font-display font-bold text-foreground text-lg">{teamB?.team_name || "Team B"}</p>
              {allInnings.find(i => i.batting_team_id === match.team_b_id) && (
                <p className="text-sm text-muted-foreground">
                  {allInnings.find(i => i.batting_team_id === match.team_b_id)?.total_runs}/
                  {allInnings.find(i => i.batting_team_id === match.team_b_id)?.total_wickets}
                </p>
              )}
            </div>
          </div>
          {match.result_description && (
            <div className="mt-3 text-center p-2 bg-emerald-500/10 rounded-xl">
              <p className="text-sm font-semibold text-emerald-400">🏆 {match.result_description}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Non-scorer view-only banner */}
      {!isAuthorizedScorer && !isMatchCompleted && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
          <Shield className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">View Only</p>
            <p className="text-xs opacity-80 mt-0.5">Only the match creator or assigned scorers can record balls. You can follow the live scorecard below.</p>
          </div>
        </div>
      )}

      {/* Start Match */}
      {match.status === "upcoming" && canScore && (
        <Card className="glass border-border/30">
          <CardContent className="p-4 text-center space-y-3">
            <p className="text-sm text-muted-foreground">Ready to start this match?</p>
            <Button onClick={startMatch} className="gap-2 rounded-xl">
              <Play className="w-4 h-4" /> Start Match
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Toss & Innings setup */}
      {match.status === "live" && !currentInnings && allInnings.length === 0 && (
        <TossSetup
          match={match} teamA={teamA} teamB={teamB}
          onStartInnings={(battingId) => {
            const bowlingId = battingId === match.team_a_id ? match.team_b_id : match.team_a_id;
            startInnings(battingId, bowlingId, 1);
          }}
          onTossUpdate={setupToss}
        />
      )}

      {/* 2nd Innings setup */}
      {match.status === "live" && completedInnings.length === 1 && !currentInnings && (
        <Card className="glass border-border/30">
          <CardContent className="p-4 text-center space-y-3">
            <Trophy className="w-8 h-8 text-chart-3 mx-auto" />
            <p className="font-semibold text-foreground">1st Innings Complete</p>
            <p className="text-sm text-muted-foreground">
              {battingTeam?.team_name || "Team"}: {completedInnings[0]?.total_runs}/{completedInnings[0]?.total_wickets}
            </p>
            <Button onClick={() => {
              const bat2 = completedInnings[0].batting_team_id === match.team_a_id ? match.team_b_id : match.team_a_id;
              const bowl2 = bat2 === match.team_a_id ? match.team_b_id : match.team_a_id;
              startInnings(bat2, bowl2, 2);
            }} className="gap-2 rounded-xl">
              <Play className="w-4 h-4" /> Start 2nd Innings
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Live scoring area */}
      {currentInnings && currentInnings.status === "in_progress" && (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full rounded-xl">
            <TabsTrigger value="score" className="flex-1">Score</TabsTrigger>
            <TabsTrigger value="scorecard" className="flex-1">Scorecard</TabsTrigger>
            <TabsTrigger value="commentary" className="flex-1">Commentary</TabsTrigger>
          </TabsList>

          <TabsContent value="score" className="space-y-3 mt-3">
            {/* Scoreboard */}
            <Card className="glass border-border/30 overflow-hidden">
              <CardContent className="p-0">
                <div className="bg-gradient-to-br from-primary/10 to-chart-2/10 p-4 text-center">
                  <Badge className="mb-2 bg-primary/10 text-primary border-primary/20">
                    Innings {currentInnings.innings_number} • {battingTeam?.team_name}
                  </Badge>
                  <div className="flex items-end justify-center gap-2">
                    <span className="text-5xl font-display font-black text-foreground leading-none">
                      {currentInnings.total_runs}
                    </span>
                    <span className="text-2xl font-display font-bold text-muted-foreground leading-none mb-1">
                      /{currentInnings.total_wickets}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-sm mt-1">
                    ({currentInnings.current_over}.{currentInnings.current_ball} ov)
                  </p>
                  <div className="flex justify-center gap-6 text-xs text-muted-foreground mt-2">
                    <span>CRR: {crr}</span>
                    {target && <span className="text-amber-400">Need {runsNeeded} off {ballsLeft} balls</span>}
                    {rrr && <span className="text-red-400">RRR: {rrr}</span>}
                  </div>
                  {target && (
                    <div className="mt-1">
                      <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20">
                        Target: {target}
                      </Badge>
                    </div>
                  )}
                </div>

                {/* This Over */}
                <div className="px-4 py-3 border-t border-border/20">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-muted-foreground font-medium">This over:</span>
                    {currentOverBalls.length === 0 && (
                      <span className="text-xs text-muted-foreground italic">No balls yet</span>
                    )}
                    {currentOverBalls.map((b, i) => <BallDot key={b.id || i} ball={b} />)}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Batsmen */}
            <Card className="glass border-border/30">
              <CardContent className="p-3">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { uid: currentInnings.striker_id, label: "Striker", star: true },
                    { uid: currentInnings.non_striker_id, label: "Non-Striker", star: false },
                  ].map(({ uid, label, star }) => {
                    const s = currentBatStats[uid] || { runs: 0, balls: 0, fours: 0, sixes: 0 };
                    const sr = s.balls > 0 ? ((s.runs / s.balls) * 100).toFixed(1) : "0.0";
                    return (
                      <div key={uid} className={`rounded-xl p-3 ${star ? "bg-primary/10 border border-primary/30" : "bg-accent/20"}`}>
                        <div className="flex items-center gap-1.5 mb-1">
                          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-[9px] font-bold flex-shrink-0">
                            {(getPlayerName(uid)[0] || "?").toUpperCase()}
                          </div>
                          <span className="text-xs font-semibold text-foreground truncate">
                            {getPlayerName(uid)}{star ? " *" : ""}
                          </span>
                        </div>
                        <div className="text-2xl font-display font-black text-foreground leading-none">{s.runs}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {s.balls}b • {s.fours}×4 • {s.sixes}×6 • SR {sr}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Current Bowler */}
            {currentInnings.current_bowler_id && (
              <Card className="glass border-border/30">
                <CardContent className="p-3">
                  <div className="flex items-center gap-3">
                    <Activity className="w-4 h-4 text-chart-3 flex-shrink-0" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {getPlayerName(currentInnings.current_bowler_id)}
                        </span>
                        <Badge variant="outline" className="text-[10px]">Bowling</Badge>
                      </div>
                      {(() => {
                        const s = currentBowlStats[currentInnings.current_bowler_id] || { balls: 0, runs: 0, wickets: 0 };
                        const ov = Math.floor(s.balls / 6);
                        const rem = s.balls % 6;
                        const eco = s.balls > 0 ? (s.runs / ((ov + rem / 6) || 0.1)).toFixed(1) : "0.0";
                        return (
                          <p className="text-xs text-muted-foreground">
                            {ov}.{rem} ov • {s.runs} runs • {s.wickets}w • Eco {eco}
                          </p>
                        );
                      })()}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Scoring Buttons */}
            <Card className="glass border-border/30">
              <CardContent className="p-4 space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Runs</p>
                <div className="grid grid-cols-7 gap-2">
                  {["0","1","2","3","4","5","6"].map(r => (
                    <Button key={r} onClick={() => handleBallButton(r)} disabled={scoring}
                      className={`h-14 rounded-xl font-display font-black text-xl transition-all active:scale-90 ${
                        r === "6" ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30" :
                        r === "4" ? "bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 border border-blue-500/30" :
                        r === "5" ? "bg-orange-500/20 text-orange-400 hover:bg-orange-500/30 border border-orange-500/30" :
                        "bg-accent/50 hover:bg-accent text-foreground"
                      }`}>
                      {r}
                    </Button>
                  ))}
                </div>

                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Wicket & Extras</p>
                <div className="grid grid-cols-5 gap-2">
                  <Button onClick={() => handleBallButton("wicket")} disabled={scoring}
                    className="h-12 rounded-xl font-display font-bold text-base bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30 active:scale-90 transition-all">
                    W
                  </Button>
                  <Button onClick={() => handleBallButton("wide")} disabled={scoring}
                    className="h-12 rounded-xl font-bold text-sm bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/30 active:scale-90 transition-all">
                    WD
                  </Button>
                  <Button onClick={() => handleBallButton("no_ball")} disabled={scoring}
                    className="h-12 rounded-xl font-bold text-sm bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/30 active:scale-90 transition-all">
                    NB
                  </Button>
                  <Button onClick={() => handleBallButton("bye")} disabled={scoring}
                    className="h-12 rounded-xl font-bold text-sm bg-slate-500/20 text-slate-300 hover:bg-slate-500/30 active:scale-90 transition-all">
                    B
                  </Button>
                  <Button onClick={() => handleBallButton("leg_bye")} disabled={scoring}
                    className="h-12 rounded-xl font-bold text-sm bg-slate-500/20 text-slate-300 hover:bg-slate-500/30 active:scale-90 transition-all">
                    LB
                  </Button>
                </div>

                {/* Undo */}
                <div className="flex gap-2 pt-1">
                  <Button variant="outline" onClick={undoLastBall} disabled={scoring || currentEvents.length === 0}
                    className="flex-1 rounded-xl gap-2 text-sm">
                    <RotateCcw className="w-3.5 h-3.5" /> Undo Last Ball
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Innings Controls */}
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => finishInnings()} disabled={scoring}
                className="flex-1 rounded-xl text-sm gap-2">
                End Innings
              </Button>
              {currentInnings.innings_number >= 2 && (
                <Button onClick={() => {
                  const res = computeMatchResult();
                  finishMatch(res.winnerTeamId, res.desc);
                }} disabled={scoring}
                  className="flex-1 rounded-xl text-sm gap-2 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30">
                  <Trophy className="w-4 h-4" /> End Match
                </Button>
              )}
            </div>
          </TabsContent>

          <TabsContent value="scorecard" className="mt-3 space-y-4">
            {allInnings.map(inn => (
              <Card key={inn.id} className="glass border-border/30">
                <CardContent className="p-4">
                  <ScorecardView inningsData={inn} />
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="commentary" className="mt-3">
            {allInnings.map(inn => (
              <Card key={inn.id} className="glass border-border/30 mb-4">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Innings {inn.innings_number}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <CommentaryView inningsData={inn} />
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      )}

      {/* Between innings / completed scorecard */}
      {(isMatchCompleted || (allInnings.length > 0 && !currentInnings)) && (
        <div className="space-y-4">
          {allInnings.map(inn => (
            <Card key={inn.id} className="glass border-border/30">
              <CardContent className="p-4">
                <ScorecardView inningsData={inn} />
              </CardContent>
            </Card>
          ))}
          {isMatchCompleted && (
            <Link to={`/matches/${matchId}`}>
              <Button variant="outline" className="w-full rounded-xl gap-2">
                <Trophy className="w-4 h-4" /> View Match Summary
              </Button>
            </Link>
          )}
        </div>
      )}

      {/* Player select dialog */}
      <PlayerSelectDialog
        open={!!playerSelectConfig}
        title={playerSelectConfig?.title || "Select Player"}
        players={playerSelectConfig?.players || []}
        userMap={userMap}
        exclude={playerSelectConfig?.exclude || []}
        onSelect={(uid) => { playerSelectConfig?.callback(uid); }}
        onClose={() => setPlayerSelectConfig(null)}
      />

      {/* Wicket dialog */}
      <Dialog open={showWicketDialog} onOpenChange={setShowWicketDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display">🏏 Wicket Details</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Out Batsman</label>
              <Select value={wicketForm.outBatsmanId} onValueChange={v => setWicketForm(f => ({ ...f, outBatsmanId: v }))}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select batsman" /></SelectTrigger>
                <SelectContent>
                  {[currentInnings?.striker_id, currentInnings?.non_striker_id].filter(Boolean).map(uid => (
                    <SelectItem key={uid} value={uid}>{getPlayerName(uid)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Dismissal Type</label>
              <Select value={wicketForm.wicketType} onValueChange={v => setWicketForm(f => ({ ...f, wicketType: v }))}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {WICKET_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {["caught", "run_out", "stumped", "caught_bowled"].includes(wicketForm.wicketType) && (
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">
                  {wicketForm.wicketType === "run_out" ? "Run Out By" : wicketForm.wicketType === "stumped" ? "Wicketkeeper" : "Fielder"}
                </label>
                <Select value={wicketForm.fielderId} onValueChange={v => setWicketForm(f => ({ ...f, fielderId: v }))}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select fielder" /></SelectTrigger>
                  <SelectContent>
                    {bowlingTeamIds.map(uid => (
                      <SelectItem key={uid} value={uid}>{getPlayerName(uid)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setShowWicketDialog(false)}>Cancel</Button>
            <Button onClick={confirmWicket} className="bg-red-500/20 text-red-400 hover:bg-red-500/30">
              Confirm Wicket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Extras runs dialog */}
      <Dialog open={!!extraPending} onOpenChange={v => !v && setExtraPending(null)}>
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle className="font-display">
              {extraPending === "wide" ? "Wide" : extraPending === "no_ball" ? "No Ball" : extraPending === "bye" ? "Bye" : "Leg Bye"} — Extra Runs?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">How many additional runs were scored off this delivery?</p>
            <div className="grid grid-cols-5 gap-2">
              {[0, 1, 2, 3, 4].map(r => (
                <Button key={r} variant={extraRuns === r ? "default" : "outline"}
                  onClick={() => setExtraRuns(r)}
                  className="h-10 rounded-xl font-bold">
                  {r}
                </Button>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setExtraPending(null)}>Cancel</Button>
            <Button onClick={confirmExtra}>Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Toss Setup Component
function TossSetup({ match, teamA, teamB, onStartInnings, onTossUpdate }) {
  const [tossWinner, setTossWinner] = useState(match.toss_winner_id || "");
  const [battingFirst, setBattingFirst] = useState(match.batting_first_id || "");
  const [saving, setSaving] = useState(false);

  const handleStart = async () => {
    if (!tossWinner || !battingFirst) return;
    setSaving(true);
    await onTossUpdate(tossWinner, battingFirst);
    await onStartInnings(battingFirst);
    setSaving(false);
  };

  return (
    <Card className="glass border-border/30">
      <CardHeader>
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Hash className="w-5 h-5 text-primary" /> Toss & Innings Setup
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label className="text-xs text-muted-foreground block mb-1.5">Toss Won By</label>
          <Select value={tossWinner} onValueChange={setTossWinner}>
            <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select team" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={match.team_a_id}>{teamA?.team_name || "Team A"}</SelectItem>
              <SelectItem value={match.team_b_id}>{teamB?.team_name || "Team B"}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs text-muted-foreground block mb-1.5">Elected to Bat</label>
          <Select value={battingFirst} onValueChange={setBattingFirst}>
            <SelectTrigger className="rounded-xl"><SelectValue placeholder="Select team" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={match.team_a_id}>{teamA?.team_name || "Team A"}</SelectItem>
              <SelectItem value={match.team_b_id}>{teamB?.team_name || "Team B"}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={handleStart} disabled={!tossWinner || !battingFirst || saving} className="w-full rounded-xl gap-2">
          <Play className="w-4 h-4" /> {saving ? "Setting up..." : "Set Playing XI & Start"}
        </Button>
      </CardContent>
    </Card>
  );
}
