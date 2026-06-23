import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  UserCircle,
  MapPin,
  Activity,
  Edit3,
  Save,
  X,
  Trophy,
  TrendingUp,
  Target,
  Camera,
} from "lucide-react";

export default function Profile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [careerStats, setCareerStats] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!user?.id) { setLoading(false); return; }
    async function loadProfile() {
      try {
        const [profileData, statsData] = await Promise.all([
          base44.entities.Profile
            .filter({ created_by_id: user.id })
            .then((r) => r[0] || null)
            .catch(() => null),
          base44.entities.PlayerCareerStats
            .filter({ user_id: user.id })
            .then((r) => r[0] || null)
            .catch(() => null),
        ]);

        setProfile(profileData);
        setCareerStats(statsData);
        if (profileData) {
          setForm({ display_name: user.full_name || "", username: user.username || "", ...profileData });
        } else {
          setForm({
            display_name: user.full_name || "",
            username: user.username || "",
            playing_role: "",
            batting_style: "",
            bowling_style: "",
            skill_level: "",
            availability_status: "available",
            city: "",
            area: "",
            bio: "",
          });
        }
      } catch {
        // Silently handle errors
      }
      setLoading(false);
    }
    loadProfile();
  }, [user]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm({ ...form, profile_image: file_url });
      toast({ title: "Image uploaded" });
    } catch {
      toast({ title: "Error", description: "Failed to upload image.", variant: "destructive" });
    }
    setUploadingImage(false);
  };

  const handleSave = async () => {
    if (!form.playing_role || !form.batting_style || !form.skill_level || !form.city) {
      toast({ title: "Missing fields", description: "Playing role, batting style, skill level, and city are required.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      if (profile) {
        await base44.entities.Profile.update(profile.id, form);
      } else {
        const created = await base44.entities.Profile.create(form);
        setProfile(created);
      }

      if (form.username !== user.username || form.display_name !== user.full_name) {
        const userUpdate = {};
        if (form.username && form.username !== user.username) {
          userUpdate.username = form.username;
        }
        if (form.display_name && form.display_name !== user.full_name) {
          userUpdate.full_name = form.display_name;
        }
        if (Object.keys(userUpdate).length > 0) {
          await base44.entities.User.update(user.id, userUpdate);
        }
      }

      setEditing(false);
      toast({ title: "Profile saved", description: "Your cricket profile has been updated." });
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (e) {
      toast({
        title: "Error",
        description: "Failed to save profile. Please try again.",
        variant: "destructive",
      });
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-16">
        <UserCircle className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
        <h2 className="text-xl font-display font-bold text-foreground mb-2">
          Sign in to view your profile
        </h2>
        <p className="text-muted-foreground mb-4">
          Create your cricket profile to connect with players
        </p>
        <Button
          onClick={() => base44.auth.redirectToLogin()}
          className="rounded-xl"
        >
          Sign In
        </Button>
      </div>
    );
  }

  const StatBlock = ({ icon: Icon, label, value, suffix = "" }) => (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-accent/30">
      <Icon className="w-5 h-5 text-primary flex-shrink-0" />
      <div>
        <p className="text-xl font-display font-bold text-foreground">
          {value !== null && value !== undefined ? value : "—"}
          {suffix}
        </p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Profile Header */}
      <Card className="glass border-border/30 overflow-hidden">
        <div className="gradient-hero p-6 pb-12">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center text-primary-foreground text-2xl font-bold flex-shrink-0 ring-4 ring-background overflow-hidden">
              {profile?.profile_image ? (
                <img src={profile.profile_image} alt="" className="w-full h-full object-cover" />
              ) : (
                (profile?.display_name || user.full_name)?.[0] || "?"
              )}
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-foreground">
                {profile?.display_name || user.full_name || user.email}
              </h1>
              <p className="text-sm text-muted-foreground">
                @{user.username || user.email.split('@')[0]}
              </p>
            </div>
            {!editing && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditing(true)}
                className="ml-auto rounded-xl gap-2"
              >
                <Edit3 className="w-4 h-4" />
                Edit
              </Button>
            )}
          </div>
        </div>
        <CardContent className="-mt-6 relative z-10 space-y-4">
          {editing ? (
            <div className="space-y-4">
              {/* Name & Image */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Full Name</label>
                  <Input
                    value={form.display_name || ""}
                    onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                    placeholder="Your full name"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Username</label>
                  <Input
                    value={form.username || ""}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="Your @username"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Profile Image</label>
                <div className="flex items-center gap-3">
                  <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-input bg-transparent text-sm hover:bg-accent transition-colors">
                    <Camera className="w-4 h-4" />
                    {uploadingImage ? "Uploading..." : profile?.profile_image ? "Change Image" : "Upload Image"}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={uploadingImage} />
                  </label>
                  {form.profile_image && (
                    <img src={form.profile_image} alt="Preview" className="w-10 h-10 rounded-full object-cover border-2 border-primary" />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Playing Role
                  </label>
                  <Select
                    value={form.playing_role}
                    onValueChange={(v) => setForm({ ...form, playing_role: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        { value: "batsman", label: "Batsman" },
                        { value: "bowler", label: "Bowler" },
                        { value: "all-rounder", label: "All-Rounder" },
                        { value: "wicketkeeper", label: "Wicketkeeper" },
                      ].map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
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
                    value={form.skill_level}
                    onValueChange={(v) =>
                      setForm({ ...form, skill_level: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select level" />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        { value: "beginner", label: "Beginner" },
                        { value: "intermediate", label: "Intermediate" },
                        { value: "advanced", label: "Advanced" },
                        { value: "professional", label: "Professional" },
                      ].map((l) => (
                        <SelectItem key={l.value} value={l.value}>
                          {l.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Batting Style
                  </label>
                  <Select
                    value={form.batting_style}
                    onValueChange={(v) =>
                      setForm({ ...form, batting_style: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select style" />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        { value: "right hand", label: "Right Hand" },
                        { value: "left hand", label: "Left Hand" },
                      ].map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Bowling Style
                  </label>
                  <Select
                    value={form.bowling_style}
                    onValueChange={(v) =>
                      setForm({ ...form, bowling_style: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select style" />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        { value: "fast", label: "Fast" },
                        { value: "medium", label: "Medium" },
                        { value: "spin", label: "Spin" },
                        { value: "off spin", label: "Off Spin" },
                        { value: "leg spin", label: "Leg Spin" },
                      ].map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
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
                    value={form.availability_status}
                    onValueChange={(v) =>
                      setForm({ ...form, availability_status: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        { value: "available", label: "Available" },
                        { value: "busy", label: "Busy" },
                        { value: "looking for match", label: "Looking for Match" },
                      ].map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    City
                  </label>
                  <Input
                    value={form.city || ""}
                    onChange={(e) =>
                      setForm({ ...form, city: e.target.value })
                    }
                    placeholder="Your city"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">
                    Area
                  </label>
                  <Input
                    value={form.area || ""}
                    onChange={(e) =>
                      setForm({ ...form, area: e.target.value })
                    }
                    placeholder="Your area"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">
                  Bio
                </label>
                <Textarea
                  value={form.bio || ""}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  placeholder="Tell other players about yourself..."
                  rows={3}
                />
              </div>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditing(false);
                    setForm(profile ? {
                      display_name: user.full_name || "",
                      username: user.username || "",
                      ...profile
                    } : {
                      display_name: user.full_name || "",
                      username: user.username || "",
                      playing_role: "",
                      batting_style: "",
                      bowling_style: "",
                      skill_level: "",
                      availability_status: "available",
                      city: "",
                      area: "",
                      bio: "",
                    });
                  }}
                  className="rounded-xl gap-1"
                >
                  <X className="w-4 h-4" /> Cancel
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-xl gap-2 bg-primary"
                >
                  <Save className="w-4 h-4" />
                  {saving ? "Saving..." : "Save Profile"}
                </Button>
              </div>
            </div>
          ) : profile ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-primary/10 text-primary border-primary/20 capitalize">
                  {profile.playing_role}
                </Badge>
                <Badge className="bg-muted text-muted-foreground capitalize">
                  {profile.skill_level}
                </Badge>
                <Badge className="bg-chart-2/10 text-chart-2 border-chart-2/20 capitalize">
                  {profile.batting_style}
                </Badge>
                {profile.bowling_style && (
                  <Badge className="bg-chart-3/10 text-chart-3 border-chart-3/20 capitalize">
                    {profile.bowling_style}
                  </Badge>
                )}
                <Badge
                  className={`capitalize ${profile.availability_status === "available"
                      ? "bg-emerald-500/10 text-emerald-400"
                      : profile.availability_status === "busy"
                        ? "bg-amber-500/10 text-amber-400"
                        : "bg-primary/10 text-primary"
                    }`}
                >
                  {profile.availability_status}
                </Badge>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MapPin className="w-4 h-4" />
                {profile.city}
                {profile.area ? `, ${profile.area}` : ""}
              </div>
              {profile.bio && (
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {profile.bio}
                </p>
              )}
              {!profile.bio && (
                <p className="text-sm text-muted-foreground/50 italic">
                  No bio yet. Edit your profile to add one.
                </p>
              )}
            </>
          ) : (
            <div className="text-center py-8">
              <UserCircle className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <h3 className="font-display font-semibold text-lg mb-1">
                No profile yet
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                Set up your cricket profile to connect with other players
              </p>
              <Button
                onClick={() => setEditing(true)}
                className="rounded-xl gap-2"
              >
                <Edit3 className="w-4 h-4" /> Create Profile
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Career Stats */}
      {careerStats && (
        <Card className="glass border-border/30">
          <CardHeader>
            <CardTitle className="font-display text-lg flex items-center gap-2">
              <Trophy className="w-5 h-5 text-chart-3" />
              Career Statistics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <StatBlock
                icon={Activity}
                label="Matches"
                value={careerStats.matches_played}
              />
              <StatBlock
                icon={TrendingUp}
                label="Total Runs"
                value={careerStats.total_runs}
              />
              <StatBlock
                icon={Target}
                label="Batting Avg"
                value={
                  careerStats.batting_average
                    ? careerStats.batting_average.toFixed(2)
                    : "—"
                }
              />
              <StatBlock
                icon={TrendingUp}
                label="Strike Rate"
                value={
                  careerStats.batting_strike_rate
                    ? careerStats.batting_strike_rate.toFixed(1)
                    : "—"
                }
              />
              <StatBlock
                icon={Target}
                label="Wickets"
                value={careerStats.total_wickets}
              />
              <StatBlock
                icon={Activity}
                label="Economy"
                value={
                  careerStats.bowling_economy
                    ? careerStats.bowling_economy.toFixed(1)
                    : "—"
                }
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}