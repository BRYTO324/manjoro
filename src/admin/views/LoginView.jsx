"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/admin/utils";
import { Mountain, ChevronRight, Loader2, AlertCircle } from "lucide-react";
import { authApi, setTokens, setStoredUser } from "@/admin/api";

const LoginView = ({ onLogin }) => {
  const [step, setStep] = useState("creds");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [selectedRole, setSelectedRole] = useState("super_admin");
  const [selectedTask, setSelectedTask] = useState("stays");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Stored after first step so we can pass userId to OTP endpoint
  const [pendingUserId, setPendingUserId] = useState(null);

  const handleOtpChange = (val, idx) => {
    const newOtp = [...otp];
    newOtp[idx] = val.replace(/\D/g, "");
    setOtp(newOtp);
    if (val && idx < 5) {
      document.getElementById(`otp-${idx + 1}`)?.focus();
    }
  };

  const handleOtpKeyDown = (e, idx) => {
    if (e.key === "Backspace" && !otp[idx] && idx > 0) {
      document.getElementById(`otp-${idx - 1}`)?.focus();
    }
  };

  const handleCredentials = async () => {
    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await authApi.login(email, password);
      // Backend returns tokens directly or requires OTP
      if (res?.data?.requiresOtp) {
        setPendingUserId(res.data.userId);
        setStep("otp");
      } else if (res?.data?.accessToken) {
        // No OTP required — store tokens and proceed
        setTokens(res.data.accessToken, res.data.refreshToken);
        if (res.data.user) setStoredUser(res.data.user);
        onLogin(selectedRole, selectedTask);
      } else {
        // Fallback: move to OTP step (backend may send OTP via email)
        setPendingUserId(res?.data?.userId || null);
        setStep("otp");
      }
    } catch (err) {
      setError(err.message || "Login failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpVerify = async () => {
    const code = otp.join("");
    if (code.length < 6) {
      setError("Please enter the full 6-digit code.");
      return;
    }
    if (!pendingUserId) {
      setError("Session expired. Please go back and log in again.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await authApi.verifyOtp(pendingUserId, code);
      if (res?.data?.accessToken) {
        setTokens(res.data.accessToken, res.data.refreshToken);
        if (res.data.user) setStoredUser(res.data.user);
      }
      onLogin(selectedRole, selectedTask);
    } catch (err) {
      setError(err.message || "Invalid OTP. Please try again.");
      setOtp(["", "", "", "", "", ""]);
      document.getElementById("otp-0")?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-warm p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-card max-w-md w-full p-6 sm:p-10 rounded-[32px] sm:rounded-[40px] bg-white border-none shadow-2xl shadow-earth/5"
      >
        <div className="flex flex-col items-center text-center mb-10">
          <div className="w-16 h-16 bg-brand rounded-3xl flex items-center justify-center text-white rotate-6 mb-6 shadow-xl shadow-brand/30">
            <Mountain size={32} />
          </div>
          <h1 className="text-3xl font-black text-earth tracking-tight">Manjaro Admin</h1>
          <p className="text-slate-500 font-medium mt-2">Multirole Management System</p>
        </div>

        {/* Role selector */}
        <div className="flex bg-slate-50 p-1 rounded-2xl mb-8">
          <button
            onClick={() => setSelectedRole("super_admin")}
            className={cn(
              "flex-1 py-3 rounded-xl text-xs font-bold transition-all",
              selectedRole === "super_admin"
                ? "bg-white text-earth shadow-sm"
                : "text-slate-400 hover:text-slate-600"
            )}
          >
            Super Admin
          </button>
          <button
            onClick={() => setSelectedRole("customer_support")}
            className={cn(
              "flex-1 py-3 rounded-xl text-xs font-bold transition-all",
              selectedRole === "customer_support"
                ? "bg-white text-earth shadow-sm"
                : "text-slate-400 hover:text-slate-600"
            )}
          >
            Customer Support
          </button>
        </div>

        {/* Error banner */}
        {error && (
          <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-xs font-medium px-4 py-3 rounded-2xl mb-6">
            <AlertCircle size={16} className="shrink-0" />
            {error}
          </div>
        )}

        {step === "creds" ? (
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-widest text-slate-400 ml-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCredentials()}
                placeholder={
                  selectedRole === "super_admin"
                    ? "admin@aturtrip.com"
                    : "support@aturtrip.com"
                }
                className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-primary/20 text-sm font-medium"
              />
            </div>

            {selectedRole === "customer_support" && (
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400 ml-1">
                  Assigned Support Task
                </label>
                <select
                  value={selectedTask}
                  onChange={(e) => setSelectedTask(e.target.value)}
                  className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-primary/20 text-sm font-medium appearance-none"
                >
                  <option value="guides">Guides Verification</option>
                  <option value="stays">Stays (Accommodation) Verification</option>
                  <option value="drivers">Drivers Verification</option>
                </select>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-widest text-slate-400 ml-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCredentials()}
                placeholder="••••••••"
                className="w-full px-5 py-4 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-primary/20 text-sm font-medium"
              />
            </div>

            <button
              onClick={handleCredentials}
              disabled={loading}
              className="w-full bg-primary text-white py-4 rounded-2xl font-bold shadow-xl shadow-primary/20 hover:bg-primary/90 transition-all transform active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <>
                  Continue to OTP <ChevronRight size={18} />
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="text-center space-y-2">
              <h3 className="font-bold text-lg text-earth">Two-Factor Authentication</h3>
              <p className="text-xs text-slate-400 font-medium">
                Enter the 6-digit code sent to your email
              </p>
            </div>

            <div className="flex justify-center gap-2">
              {otp.map((digit, i) => (
                <input
                  key={i}
                  id={`otp-${i}`}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  className="w-11 h-14 text-center text-xl font-black bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-primary/20"
                  onChange={(e) => handleOtpChange(e.target.value, i)}
                  onKeyDown={(e) => handleOtpKeyDown(e, i)}
                />
              ))}
            </div>

            <button
              onClick={handleOtpVerify}
              disabled={loading || otp.join("").length < 6}
              className="w-full bg-primary text-white py-4 rounded-2xl font-bold shadow-xl shadow-primary/20 hover:bg-primary/90 transition-all transform active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                `Verify & Log in as ${selectedRole.replace("_", " ")}`
              )}
            </button>

            <button
              onClick={() => {
                setStep("creds");
                setError("");
                setOtp(["", "", "", "", "", ""]);
              }}
              className="w-full text-slate-400 text-xs font-bold hover:text-slate-600"
            >
              Back to login
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default LoginView;
