import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, ArrowLeft, Loader2, Lock, ShieldCheck, Swords, Eye, EyeOff, CheckCircle2 } from "lucide-react";

export default function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!email.trim()) { setError("Email is required"); return; }
    setError("");
    setLoading(true);
    try {
      await base44.auth.resetPasswordRequest(email.trim().toLowerCase());
    } catch {
      // Always advance
    } finally {
      setLoading(false);
      setStep(2);
    }
  };

  const handleVerifyOtp = (e) => {
    e.preventDefault();
    if (otp.length !== 6) { setError("Please enter the 6-digit code"); return; }
    setError("");
    setStep(3);
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 6) { setError("Password must be at least 6 characters"); return; }
    if (newPassword !== confirmPassword) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      await base44.auth.resetPassword({ email: email.trim().toLowerCase(), otp, newPassword });
      setSuccess(true);
    } catch (err) {
      setError(err.message || "Invalid OTP or request expired. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const stepTitles = ["Reset your password", "Enter verification code", "Set new password"];
  const stepSubtitles = [
    "Enter your email and we'll send you a reset code",
    `We sent a 6-digit code to ${email}`,
    "Choose a strong new password",
  ];
  const StepIcons = [Mail, ShieldCheck, Lock];
  const CurrentIcon = StepIcons[step - 1];

  return (
    <div className="min-h-screen flex bg-background overflow-hidden">
      {/* Left Panel */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center p-12 bg-gradient-to-br from-[hsl(217,28%,5%)] to-[hsl(150,40%,8%)] overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-64 h-64 rounded-full bg-primary blur-3xl" />
          <div className="absolute bottom-20 right-10 w-80 h-80 rounded-full bg-chart-2 blur-3xl" />
        </div>
        <div className="absolute inset-0 opacity-5" style={{backgroundImage: 'radial-gradient(circle, hsl(150,100%,42%) 1px, transparent 1px)', backgroundSize: '40px 40px'}} />
        <div className="relative z-10 text-center max-w-md">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-primary to-chart-2 mb-6 shadow-2xl shadow-primary/30">
            <Swords className="w-10 h-10 text-primary-foreground" />
          </div>
          <h1 className="text-5xl font-display font-bold tracking-tight text-white mb-4">CrickConnect</h1>
          <p className="text-white/60 leading-relaxed">Secure account recovery — we'll get you back on the pitch in no time.</p>

          {/* Step indicator */}
          <div className="mt-10 flex items-center justify-center gap-4">
            {[1, 2, 3].map((s) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                  s < step ? "bg-primary text-primary-foreground" :
                  s === step ? "bg-primary text-primary-foreground ring-4 ring-primary/30" :
                  "bg-white/10 text-white/40"
                }`}>
                  {s < step ? <CheckCircle2 className="w-4 h-4" /> : s}
                </div>
                {s < 3 && <div className={`w-8 h-0.5 ${s < step ? "bg-primary" : "bg-white/10"}`} />}
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-xs text-white/40 px-2">
            <span>Email</span>
            <span>Verify</span>
            <span>Reset</span>
          </div>
        </div>
      </div>

      {/* Right Panel */}
      <div className="w-full lg:w-1/2 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center">
              <Swords className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-2xl font-display font-bold text-foreground">CrickConnect</span>
          </div>

          {success ? (
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-6">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              </div>
              <h2 className="text-3xl font-display font-bold text-foreground mb-3">Password reset!</h2>
              <p className="text-muted-foreground mb-8">Your password has been changed successfully. You can now sign in with your new password.</p>
              <Button onClick={() => navigate("/login")} className="w-full h-12 font-semibold bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20">
                Sign in now
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-8">
                <Link to="/login" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6">
                  <ArrowLeft className="w-4 h-4" /> Back to sign in
                </Link>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                    <CurrentIcon className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-display font-bold text-foreground">{stepTitles[step - 1]}</h2>
                    <p className="text-sm text-muted-foreground">{stepSubtitles[step - 1]}</p>
                  </div>
                </div>
              </div>

              {error && (
                <div className="mb-5 flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                  <span className="mt-0.5 shrink-0">⚠</span>
                  <span>{error}</span>
                </div>
              )}

              {step === 1 && (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email address</Label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      <Input
                        id="email" type="email" autoComplete="email" autoFocus
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-10 h-12 bg-card/50 border-border/60 focus:border-primary"
                        required
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full h-12 font-semibold bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20" disabled={loading}>
                    {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Sending...</> : "Send reset code"}
                  </Button>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="otp">6-digit verification code</Label>
                    <Input
                      id="otp" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus
                      placeholder="000000"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="h-12 text-center text-2xl tracking-[0.5em] font-mono bg-card/50 border-border/60 focus:border-primary"
                      maxLength={6}
                      required
                    />
                    <p className="text-xs text-muted-foreground">
                      Didn't get a code?{" "}
                      <button type="button" onClick={() => { setStep(1); setOtp(""); setError(""); }} className="text-primary hover:underline">
                        Try again
                      </button>
                    </p>
                  </div>
                  <Button type="submit" className="w-full h-12 font-semibold bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20" disabled={otp.length !== 6}>
                    Continue
                  </Button>
                </form>
              )}

              {step === 3 && (
                <form onSubmit={handleReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="newPassword">New password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      <Input
                        id="newPassword" type={showPassword ? "text" : "password"}
                        autoComplete="new-password" autoFocus
                        placeholder="Create a new password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="pl-10 pr-11 h-12 bg-card/50 border-border/60 focus:border-primary"
                        required
                      />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" tabIndex={-1}>
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confirmPassword">Confirm password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      <Input
                        id="confirmPassword" type={showConfirm ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Repeat new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={`pl-10 pr-11 h-12 bg-card/50 border-border/60 focus:border-primary ${confirmPassword && confirmPassword !== newPassword ? "border-destructive" : ""}`}
                        required
                      />
                      <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" tabIndex={-1}>
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {confirmPassword && confirmPassword !== newPassword && (
                      <p className="text-xs text-destructive">Passwords don't match</p>
                    )}
                  </div>
                  <Button type="submit" className="w-full h-12 font-semibold bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20" disabled={loading}>
                    {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Resetting...</> : "Reset password"}
                  </Button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
