import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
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
  Plus,
  Users,
  MapPin,
  Crown,
  ArrowRight,
  MessageSquare,
} from "lucide-react";

export default function Teams() {
  const { user } = useAuth();
  const [teams, setTeams] = useState([]);
  const [memberTeams, setMemberTeams] = useState([]);
  const [teamInvites, setTeamInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    team_name: "",
    description: "",
    city: "",
    area: "",
  });
  const [creating, setCreating] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!user?.id) { setLoading(false); return; }
    async function load() {
      try {
        const [allTeams, memberships, invites] = await Promise.all([
          base44.entities.Team.list("-created_date", 50).catch(() => []),
          base44.entities.TeamMember
            .filter({ user_id: user.id })
            .catch(() => []),
          base44.entities.TeamJoinRequest
            .filter({ user_id: user.id, type: "invite", status: "pending" })
            .catch(() => []),
        ]);

        setTeams(allTeams);
        setTeamInvites(invites);

        const memberTeamIds = memberships.map((m) => m.team_id);
        const myTeams = allTeams.filter((t) => memberTeamIds.includes(t.id));
        setMemberTeams(myTeams);
      } catch (e) {
        // Silently handle errors
      }
      setLoading(false);
    }
    load();
  }, [user]);

  const handleCreate = async () => {
    if (!createForm.team_name.trim()) return;
    setCreating(true);
    try {
      const team = await base44.entities.Team.create({
        ...createForm,
        captain_id: user.id,
      });
      await base44.entities.TeamMember.create({
        team_id: team.id,
        user_id: user.id,
        joined_date: new Date().toISOString(),
      });
      setTeams((prev) => [team, ...prev]);
      setMemberTeams((prev) => [team, ...prev]);
      setShowCreate(false);
      setCreateForm({ team_name: "", description: "", city: "", area: "" });
      toast({ title: "Team created!", description: `${team.team_name} is ready.` });
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to create team.",
        variant: "destructive",
      });
    }
    setCreating(false);
  };

  const handleInviteAction = async (inviteId, teamId, action) => {
    try {
      await base44.entities.TeamJoinRequest.update(inviteId, { status: action });
      if (action === "accepted") {
        const existingMembers = await base44.entities.TeamMember.filter({ team_id: teamId, user_id: user.id }).catch(() => []);
        if (existingMembers.length === 0) {
          await base44.entities.TeamMember.create({
            team_id: teamId,
            user_id: user.id,
            joined_date: new Date().toISOString(),
          });
        }
        toast({ title: "Joined team successfully!" });
        window.location.reload();
      } else {
        setTeamInvites(prev => prev.filter(i => i.id !== inviteId));
        toast({ title: "Invite declined" });
      }
    } catch (e) {
      toast({ title: "Error processing invite", variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const TeamCard = ({ team, isMember }) => (
    <Link
      to={`/teams/${team.id}`}
      className="block group"
    >
      <Card className="glass border-border/30 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 h-full">
        <CardContent className="p-5">
          <div className="flex items-start gap-3 mb-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-chart-2 to-primary flex items-center justify-center flex-shrink-0 overflow-hidden">
              {team.team_image ? (
                <img src={team.team_image} alt="" className="w-full h-full object-cover" />
              ) : (
                <Shield className="w-6 h-6 text-white" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display font-semibold text-lg text-foreground truncate group-hover:text-primary transition-colors">
                {team.team_name}
              </h3>
              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                <MapPin className="w-3 h-3" />
                {team.city || "No city"}
                {team.area ? `, ${team.area}` : ""}
              </div>
            </div>
            {isMember && (
              <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px]">
                Member
              </Badge>
            )}
          </div>
          {team.description && (
            <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
              {team.description}
            </p>
          )}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Crown className="w-3 h-3 text-chart-3" />
              <span>Captain</span>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            Teams
          </h1>
          <p className="text-muted-foreground mt-1">
            Create or join cricket teams
          </p>
        </div>
        {user && (
          <Dialog open={showCreate} onOpenChange={setShowCreate}>
            <DialogTrigger asChild>
              <Button className="rounded-xl gap-2">
                <Plus className="w-4 h-4" /> Create Team
              </Button>
            </DialogTrigger>
            <DialogContent className="glass-dark sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">
                  Create a New Team
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Team Name
                  </label>
                  <Input
                    value={createForm.team_name}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, team_name: e.target.value })
                    }
                    placeholder="Enter team name"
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
                    placeholder="Describe your team..."
                    rows={3}
                  />
                </div>
                <Button
                  onClick={handleCreate}
                  disabled={creating || !createForm.team_name.trim()}
                  className="w-full rounded-xl"
                >
                  {creating ? "Creating..." : "Create Team"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Team Invites */}
      {user && teamInvites.length > 0 && (
        <div>
          <h2 className="font-display text-xl font-semibold text-foreground mb-3 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-chart-3" />
            Team Invitations
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teamInvites.map((invite) => {
              const team = teams.find(t => t.id === invite.team_id);
              return (
                <Card key={invite.id} className="glass border-border/30 border-l-4 border-l-chart-3">
                  <CardContent className="p-4">
                    <p className="text-sm font-semibold">{team?.team_name || "A team"}</p>
                    <p className="text-xs text-muted-foreground mb-3">Invited you to join</p>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => handleInviteAction(invite.id, invite.team_id, "accepted")} className="bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30">Accept</Button>
                      <Button size="sm" variant="ghost" onClick={() => handleInviteAction(invite.id, invite.team_id, "rejected")} className="text-red-400">Decline</Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* My Teams */}
      {user && memberTeams.length > 0 && (
        <div>
          <h2 className="font-display text-xl font-semibold text-foreground mb-3 flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            My Teams
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {memberTeams.map((team) => (
              <TeamCard key={team.id} team={team} isMember />
            ))}
          </div>
        </div>
      )}

      {/* All Teams */}
      <div>
        <h2 className="font-display text-xl font-semibold text-foreground mb-3 flex items-center gap-2">
          <Users className="w-5 h-5 text-muted-foreground" />
          All Teams
        </h2>
        {teams.length === 0 ? (
          <div className="text-center py-12">
            <Shield className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground">No teams yet</p>
            <p className="text-sm text-muted-foreground/60">
              Create the first team!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams
              .filter((t) => !memberTeams.find((mt) => mt.id === t.id))
              .map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
          </div>
        )}
      </div>
    </div>
  );
}