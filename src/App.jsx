import { Toaster } from "@/components/ui/toaster";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClientInstance } from "@/lib/query-client";
import { BrowserRouter as Router, Route, Routes, Navigate } from "react-router-dom";
import PageNotFound from "./lib/PageNotFound";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import ScrollToTop from "./components/ScrollToTop";
import { useEffect } from "react";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import Layout from "@/components/Layout";
import Home from "@/pages/Home";
import Discover from "@/pages/Discover";
import Profile from "@/pages/Profile";
import Teams from "@/pages/Teams";
import TeamDetail from "@/pages/TeamDetail";
import Matches from "@/pages/Matches";
import MatchDetail from "@/pages/MatchDetail";
import NeedPlayers from "@/pages/NeedPlayers";
import Leaderboards from "@/pages/Leaderboards";
import LiveScoring from "@/pages/LiveScoring";
import AdminPortal from "@/pages/AdminPortal";
import PlayerProfile from "@/pages/PlayerProfile";

const LoadingScreen = () => (
  <div className="fixed inset-0 flex items-center justify-center bg-background">
    <div className="flex flex-col items-center gap-4">
      <div className="relative">
        <div className="w-14 h-14 border-[3px] border-primary/20 rounded-full" />
        <div className="w-14 h-14 border-[3px] border-primary border-t-transparent rounded-full animate-spin absolute inset-0" />
      </div>
      <p className="text-sm text-muted-foreground font-medium tracking-wide">Loading CrickConnect...</p>
    </div>
  </div>
);

const RequireAuth = ({ children }) => {
  const { isAuthenticated, isLoadingAuth, authChecked } = useAuth();

  if (isLoadingAuth || !authChecked) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    // Redirect to login but save the intended location
    return <Navigate to="/login" replace />;
  }

  return children;
};

const RequireAdmin = ({ children }) => {
  const { isAuthenticated, isLoadingAuth, authChecked, user } = useAuth();

  if (isLoadingAuth || !authChecked) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (user?.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  return children;
};

const PublicOnlyRoute = ({ children }) => {
  const { isAuthenticated, isLoadingAuth, authChecked } = useAuth();

  if (isLoadingAuth || !authChecked) {
    return <LoadingScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
};

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings } = useAuth();

  useEffect(() => {
    const theme = localStorage.getItem("crickconnect-theme") || "dark";
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, []);

  if (isLoadingPublicSettings || isLoadingAuth) {
    return <LoadingScreen />;
  }

  return (
    <Routes>
      {/* Public-only auth routes (redirect to / if already logged in) */}
      <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
      <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />
      <Route path="/forgot-password" element={<PublicOnlyRoute><ForgotPassword /></PublicOnlyRoute>} />
      <Route path="/reset-password" element={<PublicOnlyRoute><ResetPassword /></PublicOnlyRoute>} />

      {/* Protected app routes */}
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route path="/" element={<Home />} />
        <Route path="/discover" element={<Discover />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/teams/:teamId" element={<TeamDetail />} />
        <Route path="/matches" element={<Matches />} />
        <Route path="/matches/:matchId" element={<MatchDetail />} />
        <Route path="/matches/:matchId/score" element={<LiveScoring />} />
        <Route path="/need-players" element={<NeedPlayers />} />
        <Route path="/leaderboards" element={<Leaderboards />} />
        <Route path="/players/:userId" element={<PlayerProfile />} />
        <Route path="/admin" element={<RequireAdmin><AdminPortal /></RequireAdmin>} />
      </Route>

      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  );
}

export default App;
