import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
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


import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Shield,
  MapPin,
  Crown,
  Users,
  UserPlus,
  UserMinus,
  MessageSquare,
  Check,
  X,
  ArrowLeft,
  Edit3,
  Trash2,
} from "lucide-react";

export default function TeamDetail() {
  const { teamId } = useParams();
  const { user } = useAuth();
  const [team, setTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [teamStats, setTeamStats] = useState({
    totalMatches: 0,
    highestScore: 0,
    topScorer: null,
    topWicketTaker: null,
  });
  const [memberUsers, setMemberUsers] = useState({});
  const [memberProfiles, setMemberProfiles] = useState({});
  const [joinRequests, setJoinRequests] = useState([]);
  const [requestUsers, setRequestUsers] = useState({});
  const [myRequest, setMyRequest] = useState(null);
  const [isMember, setIsMember] = useState(false);
  const [isCaptain, setIsCaptain] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editForm, setEditForm] = useState({ team_name: "", description: "", city: "", area: "", team_image: "" });
  const [saving, setSaving] = useState(false);
  const [joinMessage, setJoinMessage] = useState("");
  const [joining, setJoining] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!teamId || !user?.id) return;
    async function load() {
      try {
        const teamData = await base44.entities.Team.get(teamId);
        setTeam(teamData);

        const isCap = teamData.captain_id === user.id;
        setIsCaptain(isCap);

        const [teamMembers, requests] = await Promise.all([
          base44.entities.TeamMember
            .filter({ team_id: teamId })
            .catch(() => []),
          isCap
            ? base44.entities.TeamJoinRequest
              .filter({ team_id: teamId, status: "pending" })
              .then(reqs => reqs.filter(r => r.type !== 'invite'))
              .catch(() => [])
            : Promise.resolve([]),
        ]);

        setMembers(teamMembers);
        const amMember = teamMembers.some((m) => m.user_id === user.id);
        setIsMember(amMember);

        if (!amMember) {
          const existingReq = await base44.entities.TeamJoinRequest
            .filter({ team_id: teamId, user_id: user.id })
            .then((r) => r[0] || null)
            .catch(() => null);
          setMyRequest(existingReq);
        }

        setJoinRequests(requests);

        const userIds = [
          ...new Set([
            ...teamMembers.map((m) => m.user_id),
            ...requests.map((r) => r.user_id),
            teamData.captain_id,
          ]),
        ];

        if (userIds.length > 0) {
          const [userRecords, profileRecords] = await Promise.all([
            base44.entities.User.list(),
            base44.entities.Profile.list().catch(() => [])
          ]);
          const userMap = {};
          userRecords.forEach((u) => {
            if (userIds.includes(u.id)) userMap[u.id] = u;
          });
          const profileMap = {};
          profileRecords.forEach((p) => {
            if (userIds.includes(p.created_by_id)) profileMap[p.created_by_id] = p;
          });
          setMemberUsers(userMap);
          setRequestUsers(userMap);
          setMemberProfiles(profileMap);

          // Fetch stats
          try {
            const [allMatches, allInnings, allCareerStats] = await Promise.all([
              base44.entities.Match.list().catch(() => []),
              base44.entities.Innings.list().catch(() => []),
              base44.entities.PlayerCareerStats.list().catch(() => [])
            ]);

            const teamMatches = allMatches.filter(m => m.team_a_id === teamId || m.team_b_id === teamId);
            const teamInnings = allInnings.filter(i => i.batting_team_id === teamId);

            const highestScore = teamInnings.reduce((max, i) => i.total_runs > max ? i.total_runs : max, 0);

            const memberStats = allCareerStats.filter(s => teamMembers.some(m => m.user_id === s.user_id) || teamData.captain_id === s.user_id);

            let topScorer = null;
            let topWicketTaker = null;

            if (memberStats.length > 0) {
              const byRuns = [...memberStats].sort((a, b) => b.total_runs - a.total_runs);
              if (byRuns[0] && byRuns[0].total_runs > 0) {
                topScorer = { user: userMap[byRuns[0].user_id], stats: byRuns[0] };
              }

              const byWickets = [...memberStats].sort((a, b) => b.total_wickets - a.total_wickets);
              if (byWickets[0] && byWickets[0].total_wickets > 0) {
                topWicketTaker = { user: userMap[byWickets[0].user_id], stats: byWickets[0] };
              }
            }

            setTeamStats({
              totalMatches: teamMatches.length,
              highestScore,
              topScorer,
              topWicketTaker
            });
          } catch (statsErr) {
            console.error("Failed to load team stats", statsErr);
          }
        }
      } catch (e) {
        console.error("Failed to load team", e);
      }
      setLoading(false);
    }
    load();
  }, [teamId]);

  const handleJoinRequest = async () => {
    setJoining(true);
    try {
      const req = await base44.entities.TeamJoinRequest.create({
        team_id: teamId,
        user_id: user.id,
        message: joinMessage,
      });
      setMyRequest(req);

      await base44.entities.Notification.create({
        user_id: team.captain_id,
        title: "New Join Request",
        message: `${user.full_name || user.email} wants to join ${team.team_name}`,
        type: "team_request",
        related_id: req.id,
      });

      setShowJoinDialog(false);
      toast({ title: "Request sent!", description: "The captain will review your request." });
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to send request.",
        variant: "destructive",
      });
    }
    setJoining(false);
  };

  const handleRequestAction = async (requestId, action) => {
    try {
      const req = joinRequests.find((r) => r.id === requestId);
      await base44.entities.TeamJoinRequest.update(requestId, {
        status: action,
      });

      if (action === "accepted") {
        const existingMembers = await base44.entities.TeamMember.filter({ team_id: teamId, user_id: req.user_id }).catch(() => []);
        if (existingMembers.length === 0) {
          await base44.entities.TeamMember.create({
            team_id: teamId,
            user_id: req.user_id,
            joined_date: new Date().toISOString(),
          });
          setMembers((prev) => [
            ...prev,
            { id: Date.now().toString(), team_id: teamId, user_id: req.user_id },
          ]);
        } else {
          toast({ title: "Player is already in the team" });
        }
      }

      await base44.entities.Notification.create({
        user_id: req.user_id,
        title: action === "accepted" ? "Request Accepted" : "Request Rejected",
        message: `Your request to join ${team.team_name} was ${action}`,
        type: action === "accepted" ? "request_accepted" : "request_rejected",
        related_id: requestId,
      });

      setJoinRequests((prev) => prev.filter((r) => r.id !== requestId));
      toast({
        title: action === "accepted" ? "Player added!" : "Request rejected",
      });
    } catch (e) {
      toast({
        title: "Error",
        description: "Action failed.",
        variant: "destructive",
      });
    }
  };

  const handleRemoveMember = async (memberId, userId) => {
    try {
      await base44.entities.TeamMember.delete(memberId);
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      toast({ title: "Member removed" });
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to remove member.",
        variant: "destructive",
      });
    }
  };

  const handleTransferCaptaincy = async (newCaptainId) => {
    try {
      await base44.entities.Team.update(teamId, { captain_id: newCaptainId });
      setTeam((prev) => ({ ...prev, captain_id: newCaptainId }));
      setIsCaptain(false);
      toast({ title: "Captaincy transferred!" });
    } catch (e) {
      toast({
        title: "Error",
        description: "Transfer failed.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteTeam = async () => {
    if (!confirm("Are you sure you want to delete this team?")) return;
    try {
      await base44.entities.Team.delete(teamId);
      toast({ title: "Team deleted" });
      window.location.href = "/teams";
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to delete team.",
        variant: "destructive",
      });
    }
  };

  const handleOpenEdit = () => {
    setEditForm({
      team_name: team.team_name || "",
      description: team.description || "",
      city: team.city || "",
      area: team.area || "",
      team_image: team.team_image || "",
    });
    setShowEditDialog(true);
  };

  const handleSaveTeam = async () => {
    if (!editForm.team_name.trim()) return;
    setSaving(true);
    try {
      await base44.entities.Team.update(teamId, editForm);
      setTeam({ ...team, ...editForm });
      setShowEditDialog(false);
      toast({ title: "Team updated!" });
    } catch (e) {
      toast({ title: "Error updating team", variant: "destructive" });
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Skeleton className="h-12 w-32" />
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!team) {
    return (
      <div className="text-center py-16">
        <Shield className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-muted-foreground">Team not found</p>
        <Link to="/teams">
          <Button variant="outline" className="mt-4 rounded-xl">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Teams
          </Button>
        </Link>
      </div>
    );
  }

  const captainUser = memberUsers[team.captain_id];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link
        to="/teams"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Teams
      </Link>

      {/* Team Header */}
      <Card className="glass border-border/30 overflow-hidden">
        <div className="gradient-hero p-6 pb-12">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-chart-2 to-primary flex items-center justify-center flex-shrink-0 overflow-hidden">
                {team.team_image ? (
                  <img src={team.team_image} alt="" className="w-full h-full object-cover" />
                ) : (
                  <Shield className="w-8 h-8 text-white" />
                )}
              </div>
              <div>
                <h1 className="text-2xl font-display font-bold text-foreground">
                  {team.team_name}
                </h1>
                <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
                  <MapPin className="w-4 h-4" />
                  {team.city}
                  {team.area ? `, ${team.area}` : ""}
                </div>
              </div>
            </div>
            <div className="flex gap-2 flex-wrap justify-end">
              {isCaptain && (
                <Link to="/discover">
                  <Button variant="secondary" size="sm" className="rounded-xl gap-2 h-9">
                    <UserPlus className="w-4 h-4" /> Find Players
                  </Button>
                </Link>
              )}
              {user && !isMember && !myRequest && (
                <Dialog open={showJoinDialog} onOpenChange={setShowJoinDialog}>
                  <DialogTrigger asChild>
                    <Button className="rounded-xl gap-2">
                      <UserPlus className="w-4 h-4" /> Join Team
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="glass-dark sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle className="font-display text-xl">
                        Join {team.team_name}
                      </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">
                          Message to Captain (optional)
                        </label>
                        <Textarea
                          value={joinMessage}
                          onChange={(e) => setJoinMessage(e.target.value)}
                          placeholder="Tell the captain why you want to join..."
                          rows={3}
                        />
                      </div>
                      <Button
                        onClick={handleJoinRequest}
                        disabled={joining}
                        className="w-full rounded-xl"
                      >
                        {joining ? "Sending..." : "Send Join Request"}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
              {myRequest && myRequest.status === "pending" && (
                <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20">
                  Request Pending
                </Badge>
              )}
              {isCaptain && (
                <>
                  <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
                    <DialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleOpenEdit}
                        className="rounded-xl gap-1 h-9"
                      >
                        <Edit3 className="w-4 h-4" /> Edit Team
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="glass-dark sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle className="font-display text-xl">
                          Edit Team
                        </DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 pt-4">
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">
                            Team Name
                          </label>
                          <Input
                            value={editForm.team_name}
                            onChange={(e) =>
                              setEditForm({ ...editForm, team_name: e.target.value })
                            }
                            placeholder="Enter team name"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">
                            Team Image URL
                          </label>
                          <Input
                            value={editForm.team_image}
                            onChange={(e) =>
                              setEditForm({ ...editForm, team_image: e.target.value })
                            }
                            placeholder="https://example.com/image.jpg"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-muted-foreground mb-1 block">
                              City
                            </label>
                            <Input
                              value={editForm.city}
                              onChange={(e) =>
                                setEditForm({ ...editForm, city: e.target.value })
                              }
                              placeholder="City"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground mb-1 block">
                              Area
                            </label>
                            <Input
                              value={editForm.area}
                              onChange={(e) =>
                                setEditForm({ ...editForm, area: e.target.value })
                              }
                              placeholder="Area"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">
                            Description
                          </label>
                          <Textarea
                            value={editForm.description}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                description: e.target.value,
                              })
                            }
                            placeholder="Describe your team..."
                            rows={3}
                          />
                        </div>
                        <Button
                          onClick={handleSaveTeam}
                          disabled={saving || !editForm.team_name.trim()}
                          className="w-full rounded-xl"
                        >
                          {saving ? "Saving..." : "Save Changes"}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleDeleteTeam}
                    className="rounded-xl gap-1 h-9"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
        <CardContent className="-mt-6 relative z-10">
          {team.description ? (
            <p className="text-sm text-muted-foreground leading-relaxed">
              {team.description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground/50 italic">
              No description
            </p>
          )}

          {/* Captain */}
          <div className="mt-4 p-3 rounded-xl bg-accent/30 flex items-center gap-3">
            <Crown className="w-5 h-5 text-chart-3 flex-shrink-0" />
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-chart-3 to-primary flex items-center justify-center text-white text-xs font-bold flex-shrink-0 overflow-hidden">
              {memberProfiles[captainUser?.id]?.profile_image ? (
                <img src={memberProfiles[captainUser.id].profile_image} alt="" className="w-full h-full object-cover" />
              ) : (
                captainUser?.full_name?.[0] || "?"
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                {captainUser?.full_name || captainUser?.email || "Captain"}
              </p>
              <p className="text-xs text-muted-foreground">Team Captain</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Team Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="glass border-border/30">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <p className="text-sm text-muted-foreground mb-1">Matches</p>
            <p className="text-3xl font-display font-bold text-foreground">{teamStats.totalMatches}</p>
          </CardContent>
        </Card>
        <Card className="glass border-border/30">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <p className="text-sm text-muted-foreground mb-1">Highest Score</p>
            <p className="text-3xl font-display font-bold text-chart-2">{teamStats.highestScore}</p>
          </CardContent>
        </Card>
        <Card className="glass border-border/30">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <p className="text-sm text-muted-foreground mb-1">Top Scorer</p>
            {teamStats.topScorer ? (
              <>
                <p className="text-lg font-display font-bold text-primary truncate w-full">{teamStats.topScorer.user?.full_name?.split(' ')[0]}</p>
                <p className="text-xs text-muted-foreground">{teamStats.topScorer.stats.total_runs} runs</p>
              </>
            ) : (
              <p className="text-lg font-display font-bold text-muted-foreground">—</p>
            )}
          </CardContent>
        </Card>
        <Card className="glass border-border/30">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <p className="text-sm text-muted-foreground mb-1">Top Bowler</p>
            {teamStats.topWicketTaker ? (
              <>
                <p className="text-lg font-display font-bold text-chart-3 truncate w-full">{teamStats.topWicketTaker.user?.full_name?.split(' ')[0]}</p>
                <p className="text-xs text-muted-foreground">{teamStats.topWicketTaker.stats.total_wickets} wkts</p>
              </>
            ) : (
              <p className="text-lg font-display font-bold text-muted-foreground">—</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Members */}
      <Card className="glass border-border/30">
        <CardHeader>
          <CardTitle className="font-display text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Members ({members.filter(m => m.user_id !== team.captain_id).length + 1})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {members.filter(m => m.user_id !== team.captain_id).length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No members yet. Be the first to join!
            </p>
          ) : (
            <div className="space-y-2">
              {members.filter(m => m.user_id !== team.captain_id).map((member) => {
                const memberUser = memberUsers[member.user_id];
                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between p-3 rounded-xl hover:bg-accent/30 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-muted to-border flex items-center justify-center text-foreground text-xs font-bold overflow-hidden">
                        {memberProfiles[member.user_id]?.profile_image ? (
                          <img src={memberProfiles[member.user_id].profile_image} alt="" className="w-full h-full object-cover" />
                        ) : (
                          memberUser?.full_name?.[0] || "?"
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {memberUser?.full_name ||
                            memberUser?.email ||
                            "Player"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {memberUser?.username
                            ? `@${memberUser.username}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    {isCaptain && member.user_id !== user.id && (
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            handleTransferCaptaincy(member.user_id)
                          }
                          className="text-xs rounded-lg"
                        >
                          <Crown className="w-3 h-3 mr-1" /> Make Captain
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            handleRemoveMember(member.id, member.user_id)
                          }
                          className="text-xs rounded-lg text-red-400 hover:text-red-300"
                        >
                          <UserMinus className="w-3 h-3 mr-1" /> Remove
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Join Requests (Captain Only) */}
      {isCaptain && joinRequests.length > 0 && (
        <Card className="glass border-border/30 border-l-4 border-l-primary">
          <CardHeader>
            <CardTitle className="font-display text-lg flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              Join Requests ({joinRequests.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {joinRequests.map((req) => {
                const reqUser = requestUsers[req.user_id];
                return (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl bg-accent/20"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-muted to-border flex items-center justify-center text-foreground text-xs font-bold overflow-hidden">
                          {memberProfiles[req.user_id]?.profile_image ? (
                            <img src={memberProfiles[req.user_id].profile_image} alt="" className="w-full h-full object-cover" />
                          ) : (
                            reqUser?.full_name?.[0] || "?"
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            {reqUser?.full_name || reqUser?.email || "Player"}
                          </p>
                          {req.message && (
                            <p className="text-xs text-muted-foreground mt-0.5">
                              "{req.message}"
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleRequestAction(req.id, "accepted")}
                          className="rounded-lg text-xs bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"
                        >
                          <Check className="w-3 h-3 mr-1" /> Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleRequestAction(req.id, "rejected")}
                          className="rounded-lg text-xs text-red-400"
                        >
                          <X className="w-3 h-3 mr-1" /> Reject
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}