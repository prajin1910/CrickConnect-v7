import React from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { Lock } from "lucide-react";

// The password reset flow is now fully handled by ForgotPassword.jsx (OTP-based).
// This page redirects users who land here via old links to the forgot-password page.
export default function ResetPassword() {
  return <Navigate to="/forgot-password" replace />;
}
