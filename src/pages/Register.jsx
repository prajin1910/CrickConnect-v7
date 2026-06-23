import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import {
  UserPlus, Mail, Lock, Loader2, Eye, EyeOff, Swords,
  User, CheckCircle2, Circle, PartyPopper
} from "lucide-react";

function PasswordStrength({ password }) {
  const checks = [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "Contains a number", ok: /\d/.test(password) },
    { label: "Contains a letter", ok: /[a-zA-Z]/.test(password) },
  ];
  if (!password) return null;
  const passed = checks.filter(c => c.ok).length;
  const color = passed === 3 ? "bg-emerald-500" : passed === 2 ? "bg-amber-500" : "bg-destructive";
  const label = passed === 3 ? "Strong" : passed === 2 ? "Fair" : "Weak";
  return (
    <div className="mt-2 space-y-2">
      <div className="flex gap-1">
        {[0, 1, 2].map(i => (
          <div key={i} className={`h-1 flex-1 rounded-full transition-all ${i < passed ? color : "bg-border"}`} />
        ))}
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className={passed === 3 ? "text-emerald-500" : passed === 2 ? "text-amber-500" : "text-destructive"}>{label}</span>
        <span className="mx-1">·</span>
        {checks.map(c => (
          <span key={c.label} className={`flex items-center gap-0.5 ${c.ok ? "text-emerald-500" : "text-muted-foreground/50"}`}>
            {c.ok ? <CheckCircle2 className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Register() {
  const { checkUserAuth } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();

  const startCooldown = () => {
    setResendCooldown(60);
    const timer = setInterval(() => {
      setResendCooldown(prev => {
        if (prev <= 1) { clearInterval(timer); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) { setError("Full name is required"); return; }
    if (!email.trim()) { setError("Email is required"); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters"); return; }
    if (password !== confirmPassword) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      await base44.auth.register({ email: email.trim().toLowerCase(), password, fullName: fullName.trim() });
      setShowOtp(true);
      startCooldown();
    } catch (err) {
      setError(err.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (otpCode.length < 6) return;
    setError("");
    setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({ email: email.trim().toLowerCase(), otpCode });
      // Token is set inside verifyOtp — now refresh the auth context state
      await checkUserAuth();
      // Show success screen briefly, then navigate
      setSuccess(true);
      setTimeout(() => {
        navigate("/", { replace: true });
      }, 2000);
    } catch (err) {
      setLoading(false);
      setError(err.message || "Invalid verification code. Please try again.");
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setError("");
    try {
      await base44.auth.resendOtp(email.trim().toLowerCase());
      startCooldown();
    } catch (err) {
      setError(err.message || "Failed to resend code");
    }
  };

  // ── Success Screen ──────────────────────────────────────────
  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-6 animate-in fade-in zoom-in duration-500">
          <div className="w-24 h-24 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto ring-4 ring-emerald-500/20">
            <CheckCircle2 className="w-12 h-12 text-emerald-500" />
          </div>
          <div>
            <h2 className="text-3xl font-display font-bold text-foreground">Registration Successful!</h2>
            <p className="text-muted-foreground mt-2">
              Welcome to CrickConnect, <span className="text-foreground font-semibold">{fullName}</span>! 🏏
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            Taking you to the dashboard...
          </div>
        </div>
      </div>
    );
  }

  // ── OTP Verification Screen ─────────────────────────────────
  if (showOtp) {
    return (
      <div className="min-h-screen flex bg-background overflow-hidden">
        {/* Left Panel */}
        <div className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center p-12 bg-gradient-to-br from-[hsl(217,28%,5%)] to-[hsl(150,40%,8%)] overflow-hidden">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-10 left-10 w-64 h-64 rounded-full bg-primary blur-3xl" />
            <div className="absolute bottom-20 right-10 w-80 h-80 rounded-full bg-chart-2 blur-3xl" />
          </div>
          <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'radial-gradient(circle, hsl(150,100%,42%) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
          <div className="relative z-10 text-center max-w-md">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-primary to-chart-2 mb-6 shadow-2xl shadow-primary/30">
              <Mail className="w-10 h-10 text-primary-foreground" />
            </div>
            <h2 className="text-4xl font-display font-bold text-white mb-4">Check your inbox</h2>
            <p className="text-white/60 leading-relaxed">
              We've sent a 6-digit verification code to your email. Enter it to complete your registration.
            </p>
            <div className="mt-8 p-4 bg-white/5 rounded-2xl border border-white/10 text-left">
              <p className="text-sm text-white/60">Sent to</p>
              <p className="text-white font-semibold mt-1 truncate">{email}</p>
            </div>
          </div>
        </div>

        {/* Right OTP Panel */}
        <div className="w-full lg:w-1/2 flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-md">
            <div className="lg:hidden flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center">
                <Swords className="w-5 h-5 text-primary-foreground" />
              </div>
              <span className="text-2xl font-display font-bold text-foreground">CrickConnect</span>
            </div>

            {/* Step indicator */}
            <div className="flex items-center gap-2 mb-8">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                </div>
                <span className="text-xs text-muted-foreground">Account created</span>
              </div>
              <div className="flex-1 h-px bg-border" />
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                  <span className="text-xs text-primary-foreground font-bold">2</span>
                </div>
                <span className="text-xs text-foreground font-medium">Verify email</span>
              </div>
            </div>

            <div className="mb-8">
              <h2 className="text-3xl font-display font-bold text-foreground">Verify your email</h2>
              <p className="text-muted-foreground mt-2">
                Enter the 6-digit code sent to <span className="text-foreground font-medium">{email}</span>
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                <span className="mt-0.5 shrink-0">⚠</span>
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-6">
              <div>
                <Label className="text-sm font-medium mb-3 block">Verification code</Label>
                <div className="flex justify-start">
                  <InputOTP
                    maxLength={6}
                    value={otpCode}
                    onChange={setOtpCode}
                    autoFocus
                    onComplete={handleVerify}
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} className="h-14 w-12 text-lg" />
                      <InputOTPSlot index={1} className="h-14 w-12 text-lg" />
                      <InputOTPSlot index={2} className="h-14 w-12 text-lg" />
                      <InputOTPSlot index={3} className="h-14 w-12 text-lg" />
                      <InputOTPSlot index={4} className="h-14 w-12 text-lg" />
                      <InputOTPSlot index={5} className="h-14 w-12 text-lg" />
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              </div>

              <Button
                className="w-full h-12 font-semibold text-base bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20"
                onClick={handleVerify}
                disabled={loading || otpCode.length < 6}
              >
                {loading ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Verifying...</>
                ) : (
                  <><CheckCircle2 className="w-4 h-4 mr-2" />Verify & Continue</>
                )}
              </Button>

              <p className="text-sm text-muted-foreground">
                Didn't receive a code?{" "}
                {resendCooldown > 0 ? (
                  <span className="text-muted-foreground/60">Resend in {resendCooldown}s</span>
                ) : (
                  <button onClick={handleResend} className="text-primary font-semibold hover:underline">
                    Resend code
                  </button>
                )}
              </p>
              <button
                onClick={() => { setShowOtp(false); setOtpCode(""); setError(""); }}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                ← Back to registration
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Registration Form ───────────────────────────────────────
  return (
    <div className="min-h-screen flex bg-background overflow-hidden">
      {/* Left Branding Panel */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center p-12 bg-gradient-to-br from-[hsl(217,28%,5%)] to-[hsl(150,40%,8%)] overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-64 h-64 rounded-full bg-primary blur-3xl" />
          <div className="absolute bottom-20 right-10 w-80 h-80 rounded-full bg-chart-2 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-primary/30 blur-[120px]" />
        </div>
        <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'radial-gradient(circle, hsl(150,100%,42%) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
        <div className="relative z-10 text-center max-w-md">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-primary to-chart-2 mb-6 shadow-2xl shadow-primary/30">
            <Swords className="w-10 h-10 text-primary-foreground" />
          </div>
          <h1 className="text-5xl font-display font-bold tracking-tight text-white mb-4">Join CrickConnect</h1>
          <p className="text-lg text-white/60 leading-relaxed mb-10">
            Connect with cricket players, form teams, and compete in matches. Your cricket journey starts here.
          </p>
          <div className="space-y-3 text-left">
            {[
              "🏏 Build your professional cricket profile",
              "🤝 Connect with players in your area",
              "🏆 Track your batting & bowling stats",
              "📅 Schedule & manage matches",
            ].map(item => (
              <div key={item} className="flex items-center gap-3 bg-white/5 rounded-xl px-4 py-3 border border-white/10">
                <span className="text-sm text-white/80">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Register Panel */}
      <div className="w-full lg:w-1/2 flex items-center justify-center px-6 py-12 relative overflow-y-auto">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="w-full max-w-md relative z-10">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-chart-2 flex items-center justify-center">
              <Swords className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-2xl font-display font-bold text-foreground">CrickConnect</span>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-display font-bold text-foreground">Create your account</h2>
            <p className="text-muted-foreground mt-2">Join thousands of cricket players today</p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
              <span className="mt-0.5 shrink-0">⚠</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="fullName" className="text-sm font-medium">Full name</Label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="fullName"
                  type="text"
                  autoComplete="name"
                  autoFocus
                  placeholder="Virat Kohli"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="pl-10 h-12 bg-card/50 border-border/60 focus:border-primary transition-colors"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium">Email address</Label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-12 bg-card/50 border-border/60 focus:border-primary transition-colors"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-11 h-12 bg-card/50 border-border/60 focus:border-primary transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <PasswordStrength password={password} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm" className="text-sm font-medium">Confirm password</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="confirm"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`pl-10 pr-11 h-12 bg-card/50 border-border/60 focus:border-primary transition-colors ${confirmPassword && confirmPassword !== password ? "border-destructive focus:border-destructive" : ""}`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {confirmPassword && confirmPassword !== password && (
                <p className="text-xs text-destructive">Passwords don't match</p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full h-12 font-semibold text-base bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 mt-2"
              disabled={loading}
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating account...</>
              ) : (
                <><UserPlus className="w-4 h-4 mr-2" />Create account</>
              )}
            </Button>

            <p className="text-xs text-muted-foreground text-center pt-1">
              By creating an account, you agree to our Terms of Service and Privacy Policy
            </p>
          </form>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="text-primary font-semibold hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
