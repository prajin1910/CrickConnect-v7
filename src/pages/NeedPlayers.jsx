import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ClipboardList,
  Plus,
  Users,
  MapPin,
  Calendar,
  Clock,
  Check,
} from "lucide-react";

export default function NeedPlayers() {
  const { user } = useAuth();
  const [posts, setPosts] = useState([]);
  const [teams, setTeams] = useState([]);
  const [teamMap, setTeamMap] = useState({});
  const [captainTeams, setCaptainTeams] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    team_id: "",
    title: "",
    players_needed: 1,
    date: "",
    time: "",
    city: "",
    area: "",
    overs: 20,
    description: "",
  });
  const [creating, setCreating] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!user?.id) { setLoading(false); return; }
    async function load() {
      try {

        const [allPosts, allTeams] = await Promise.all([
          base44.entities.NeedPlayerPost
            .filter({ status: "open" }, "-created_date", 50)
            .catch(() => []),
          base44.entities.Team.list().catch(() => []),
        ]);

        setPosts(allPosts);

        const tMap = {};
        allTeams.forEach((t) => (tMap[t.id] = t));
        setTeamMap(tMap);
        setTeams(allTeams);

        const capTeams = allTeams.filter(
          (t) => t.captain_id === user.id
        );
        setCaptainTeams(capTeams);

        const myApps = await base44.entities.NeedPlayerApplication
          .filter({ user_id: user.id })
          .catch(() => []);
        setApplications(myApps);
      } catch {
        // Silently handle errors
      }
      setLoading(false);
    }
    load();
  }, [user]);

  const handleCreate = async () => {
    if (!createForm.team_id || !createForm.title || !createForm.date) return;
    setCreating(true);
    try {
      const post = await base44.entities.NeedPlayerPost.create(createForm);
      setPosts((prev) => [post, ...prev]);
      setShowCreate(false);
      setCreateForm({
        team_id: "",
        title: "",
        players_needed: 1,
        date: "",
        time: "",
        city: "",
        area: "",
        overs: 20,
        description: "",
      });
      toast({ title: "Posted!", description: "Your requirement is now live." });
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to create post.",
        variant: "destructive",
      });
    }
    setCreating(false);
  };

  const handleApply = async (postId) => {
    try {
      const existing = applications.find(
        (a) => a.post_id === postId && a.status === "pending"
      );
      if (existing) {
        toast({ title: "Already applied", description: "You've already applied to this post." });
        return;
      }

      const app = await base44.entities.NeedPlayerApplication.create({
        post_id: postId,
        user_id: user.id,
      });
      setApplications((prev) => [...prev, app]);

      const post = posts.find((p) => p.id === postId);
      await base44.entities.Notification.create({
        user_id: post.created_by_id,
        title: "New Application",
        message: `${user.full_name || user.email} applied to "${post.title}"`,
        type: "need_player_application",
        related_id: app.id,
      });

      toast({ title: "Applied!", description: "The captain will review your application." });
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to apply.",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            Need Players
          </h1>
          <p className="text-muted-foreground mt-1">
            Find players for your upcoming matches
          </p>
        </div>
        {user && captainTeams.length > 0 && (
          <Dialog open={showCreate} onOpenChange={setShowCreate}>
            <DialogTrigger asChild>
              <Button className="rounded-xl gap-2">
                <Plus className="w-4 h-4" /> Post Requirement
              </Button>
            </DialogTrigger>
            <DialogContent className="glass-dark sm:max-w-lg max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">
                  Post Player Requirement
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Team
                  </label>
                  <Select
                    value={createForm.team_id}
                    onValueChange={(v) =>
                      setCreateForm({ ...createForm, team_id: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select your team" />
                    </SelectTrigger>
                    <SelectContent>
                      {captainTeams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.team_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Title
                  </label>
                  <Input
                    value={createForm.title}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, title: e.target.value })
                    }
                    placeholder="e.g. Need 2 batsmen for Sunday match"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Players Needed
                    </label>
                    <Select
                      value={String(createForm.players_needed)}
                      onValueChange={(v) =>
                        setCreateForm({
                          ...createForm,
                          players_needed: parseInt(v),
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Overs
                    </label>
                    <Select
                      value={String(createForm.overs)}
                      onValueChange={(v) =>
                        setCreateForm({
                          ...createForm,
                          overs: parseInt(v),
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[5, 10, 15, 20, 25, 30, 40, 50].map((o) => (
                          <SelectItem key={o} value={String(o)}>
                            {o} overs
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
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
                      Time
                    </label>
                    <Input
                      type="time"
                      value={createForm.time}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, time: e.target.value })
                      }
                    />
                  </div>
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
                    placeholder="Describe what kind of players you need..."
                    rows={3}
                  />
                </div>
                <Button
                  onClick={handleCreate}
                  disabled={
                    creating ||
                    !createForm.team_id ||
                    !createForm.title ||
                    !createForm.date
                  }
                  className="w-full rounded-xl"
                >
                  {creating ? "Posting..." : "Post Requirement"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Posts Grid */}
      {posts.length === 0 ? (
        <div className="text-center py-16">
          <ClipboardList className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-lg">
            No open player requirements
          </p>
          <p className="text-sm text-muted-foreground/60 mt-1">
            Check back later or post one yourself
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {posts.map((post) => {
            const team = teamMap[post.team_id];
            const hasApplied = applications.some(
              (a) => a.post_id === post.id && a.status === "pending"
            );
            return (
              <Card
                key={post.id}
                className="glass border-border/30 hover:border-primary/30 transition-all duration-300"
              >
                <CardContent className="p-5">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-10 h-10 rounded-lg bg-chart-3/10 flex items-center justify-center flex-shrink-0">
                      <Users className="w-5 h-5 text-chart-3" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-display font-semibold text-lg text-foreground truncate">
                        {post.title}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {team?.team_name || "Team"} • Need {post.players_needed}{" "}
                        player{post.players_needed > 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs text-muted-foreground mb-3">
                    <span className="flex items-center gap-1 px-2 py-1 rounded bg-muted/50">
                      <MapPin className="w-3 h-3" />
                      {post.city}
                      {post.area ? `, ${post.area}` : ""}
                    </span>
                    <span className="flex items-center gap-1 px-2 py-1 rounded bg-muted/50">
                      <Calendar className="w-3 h-3" />
                      {post.date}
                    </span>
                    <span className="flex items-center gap-1 px-2 py-1 rounded bg-muted/50">
                      <Clock className="w-3 h-3" />
                      {post.time}
                    </span>
                    <span className="px-2 py-1 rounded bg-muted/50">
                      {post.overs} ov
                    </span>
                  </div>
                  {post.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                      {post.description}
                    </p>
                  )}
                  {user && (
                    <Button
                      variant={hasApplied ? "ghost" : "outline"}
                      onClick={() => !hasApplied && handleApply(post.id)}
                      disabled={hasApplied}
                      className="w-full rounded-xl"
                    >
                      {hasApplied ? (
                        <span className="flex items-center gap-2 text-emerald-400">
                          <Check className="w-4 h-4" /> Applied
                        </span>
                      ) : (
                        "Apply"
                      )}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}