import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Swords,
  Plus,
  MapPin,
  Clock,
  Calendar,
  Play,
  Check,
  X,
} from "lucide-react";

const BALL_TYPES = ["leather", "tennis", "tape"];
const STATUSES = ["upcoming", "live", "completed", "cancelled"];

export default function Matches() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [teamMap, setTeamMap] = useState({});
  const [challenges, setChallenges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("upcoming");
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    team_a_id: "",
    team_b_id: "",
    ground_name: "",
    city: "",
    area: "",
    date: "",
    start_time: "",
    estimated_end_time: "",
    custom_overs: 20,
    ball_type: "leather",
    description: "",
  });
  const [creating, setCreating] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!user?.id) { setLoading(false); return; }
    async function load() {
      try {
        const [allMatches, allTeams, memberships] = await Promise.all([
          base44.entities.Match.list("-date", 50).catch(() => []),
          base44.entities.Team.list().catch(() => []),
          base44.entities.TeamMember
            .filter({ user_id: user.id })
            .catch(() => []),
        ]);

        setMatches(allMatches);
        setTeams(allTeams);

        const tMap = {};
        allTeams.forEach((t) => (tMap[t.id] = t));
        setTeamMap(tMap);

        const captainTeamIds = allTeams
          .filter((t) => t.captain_id === user.id)
          .map((t) => t.id);

        if (captainTeamIds.length > 0) {
          const challs = await base44.entities.MatchChallenge
            .filter({
              challenged_team_id: { $in: captainTeamIds },
              status: "pending",
            })
            .catch(() => []);
          setChallenges(challs);
        }
      } catch {
        // Silently handle errors
      }
      setLoading(false);
    }
    load();
  }, [user]);

  const handleCreateMatch = async () => {
    if (!createForm.team_a_id || !createForm.team_b_id || !createForm.date)
      return;
    setCreating(true);
    try {
      const match = await base44.entities.Match.create({
        ...createForm,
        status: "upcoming",
        scorer_ids: [user.id],
      });
      setMatches((prev) => [match, ...prev]);
      setShowCreate(false);
      setCreateForm({
        team_a_id: "",
        team_b_id: "",
        ground_name: "",
        city: "",
        area: "",
        date: "",
        start_time: "",
        estimated_end_time: "",
        custom_overs: 20,
        ball_type: "leather",
        description: "",
      });
      toast({ title: "Match scheduled! 🏏", description: "You are the scorer for this match." });
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to create match.",
        variant: "destructive",
      });
    }
    setCreating(false);
  };

  const handleChallengeResponse = async (challengeId, action) => {
    try {
      const challenge = challenges.find((c) => c.id === challengeId);
      await base44.entities.MatchChallenge.update(challengeId, {
        status: action,
      });

      if (action === "accepted") {
        await base44.entities.Match.create({
          team_a_id: challenge.challenger_team_id,
          team_b_id: challenge.challenged_team_id,
          ground_name: challenge.ground_name,
          city: challenge.city,
          area: challenge.area,
          date: challenge.date,
          start_time: challenge.start_time,
          estimated_end_time: challenge.estimated_end_time,
          custom_overs: challenge.custom_overs,
          ball_type: challenge.ball_type,
          description: challenge.description,
          status: "upcoming",
          scorer_ids: [user.id],
        });
        toast({ title: "Challenge accepted!", description: "Match has been created." });
      } else {
        toast({ title: "Challenge rejected" });
      }

      setChallenges((prev) => prev.filter((c) => c.id !== challengeId));
    } catch (e) {
      toast({
        title: "Error",
        description: "Action failed.",
        variant: "destructive",
      });
    }
  };

  const getStatusColor = (status) => {
    const map = {
      upcoming: "bg-chart-2/10 text-chart-2 border-chart-2/20",
      live: "bg-red-500/10 text-red-400 border-red-500/20 animate-pulse",
      completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      cancelled: "bg-muted text-muted-foreground",
    };
    return map[status] || "";
  };

  const isScorer = (match) => {
    if (!user) return false;
    return match.created_by_id === user.id || (match.scorer_ids || []).includes(user.id);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-48" />
        <Skeleton className="h-10 w-64" />
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const filteredMatches = matches.filter((m) => m.status === activeTab);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            Matches
          </h1>
          <p className="text-muted-foreground mt-1">
            Schedule and manage cricket matches
          </p>
        </div>
        {user && (
          <Dialog open={showCreate} onOpenChange={setShowCreate}>
            <DialogTrigger asChild>
              <Button className="rounded-xl gap-2">
                <Plus className="w-4 h-4" /> Create Match
              </Button>
            </DialogTrigger>
            <DialogContent className="glass-dark sm:max-w-lg max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">
                  Schedule a New Match
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Team A
                    </label>
                    <Select
                      value={createForm.team_a_id}
                      onValueChange={(v) =>
                        setCreateForm({ ...createForm, team_a_id: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select team" />
                      </SelectTrigger>
                      <SelectContent>
                        {teams.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.team_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Team B
                    </label>
                    <Select
                      value={createForm.team_b_id}
                      onValueChange={(v) =>
                        setCreateForm({ ...createForm, team_b_id: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select team" />
                      </SelectTrigger>
                      <SelectContent>
                        {teams
                          .filter((t) => t.id !== createForm.team_a_id)
                          .map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.team_name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Ground Name
                  </label>
                  <Input
                    value={createForm.ground_name}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, ground_name: e.target.value })
                    }
                    placeholder="e.g. Central Park Ground"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      City
                    </label>
                    <Input
                      value={createForm.city}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, city: e.target.value })
                      }
                      placeholder="City"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Area
                    </label>
                    <Input
                      value={createForm.area}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, area: e.target.value })
                      }
                      placeholder="Area"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Date
                    </label>
                    <Input
                      type="date"
                      value={createForm.date}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, date: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Start Time
                    </label>
                    <Input
                      type="time"
                      value={createForm.start_time}
                      onChange={(e) =>
                        setCreateForm({
                          ...createForm,
                          start_time: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      End Time
                    </label>
                    <Input
                      type="time"
                      value={createForm.estimated_end_time}
                      onChange={(e) =>
                        setCreateForm({
                          ...createForm,
                          estimated_end_time: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Overs
                    </label>
                    <Select
                      value={String(createForm.custom_overs)}
                      onValueChange={(v) =>
                        setCreateForm({
                          ...createForm,
                          custom_overs: parseInt(v),
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50].map((o) => (
                          <SelectItem key={o} value={String(o)}>
                            {o} overs
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Ball Type
                    </label>
                    <Select
                      value={createForm.ball_type}
                      onValueChange={(v) =>
                        setCreateForm({ ...createForm, ball_type: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BALL_TYPES.map((b) => (
                          <SelectItem key={b} value={b}>
                            {b}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Description
                  </label>
                  <Textarea
                    value={createForm.description}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        description: e.target.value,
                      })
                    }
                    placeholder="Match details..."
                    rows={2}
                  />
                </div>
                <p className="text-xs text-muted-foreground bg-primary/5 border border-primary/20 rounded-lg p-2">
                  🏏 You will be automatically set as the scorer for this match.
                </p>
                <Button
                  onClick={handleCreateMatch}
                  disabled={
                    creating ||
                    !createForm.team_a_id ||
                    !createForm.team_b_id ||
                    !createForm.date
                  }
                  className="w-full rounded-xl"
                >
                  {creating ? "Creating..." : "Schedule Match"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Challenges */}
      {challenges.length > 0 && (
        <Card className="glass border-border/30 border-l-4 border-l-chart-3">
          <CardHeader>
            <CardTitle className="font-display text-lg flex items-center gap-2">
              <Swords className="w-5 h-5 text-chart-3" />
              Incoming Challenges ({challenges.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {challenges.map((ch) => (
                <div
                  key={ch.id}
                  className="p-4 rounded-xl bg-chart-3/5 border border-chart-3/10"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {teamMap[ch.challenger_team_id]?.team_name || "Team"}{" "}
                        challenges you
                      </p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {ch.city}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {ch.date}
                        </span>
                        <span>{ch.custom_overs} ov</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          handleChallengeResponse(ch.id, "accepted")
                        }
                        className="rounded-lg text-xs bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"
                      >
                        <Check className="w-3 h-3 mr-1" /> Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          handleChallengeResponse(ch.id, "rejected")
                        }
                        className="rounded-lg text-xs text-red-400"
                      >
                        <X className="w-3 h-3 mr-1" /> Reject
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Matches List */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="glass border-border/30 rounded-xl p-1">
          {STATUSES.map((status) => {
            const count = matches.filter((m) => m.status === status).length;
            return (
              <TabsTrigger
                key={status}
                value={status}
                className="rounded-lg capitalize data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                {status}
                {count > 0 && (
                  <Badge className="ml-1.5 text-[10px] bg-black/20 text-inherit">
                    {count}
                  </Badge>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          {filteredMatches.length === 0 ? (
            <div className="text-center py-12">
              <Swords className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">
                No {activeTab} matches
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMatches.map((match) => (
                <Card
                  key={match.id}
                  className="glass border-border/30 hover:border-primary/30 transition-all duration-300 group cursor-pointer"
                  onClick={() => navigate(`/matches/${match.id}`)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <Swords className="w-5 h-5 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-display font-semibold text-foreground">
                              {teamMap[match.team_a_id]?.team_name || "Team A"}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              vs
                            </span>
                            <span className="font-display font-semibold text-foreground">
                              {teamMap[match.team_b_id]?.team_name || "Team B"}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {match.ground_name}, {match.city}
                            </span>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {match.date}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {match.start_time}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <Badge className={getStatusColor(match.status)}>
                          {match.status}
                        </Badge>
                        <Badge className="bg-muted text-muted-foreground text-xs">
                          {match.custom_overs} ov
                        </Badge>
                        {(match.status === "live" || match.status === "upcoming") && isScorer(match) && (
                          <Button
                            size="sm"
                            className="rounded-lg gap-1 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/matches/${match.id}/score`);
                            }}
                          >
                            <Play className="w-3 h-3" /> Score
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
