"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import {
  Users, X, TrendingUp, Clock, Globe, User, Headset,
  Timer, FileText, UserPlus, Siren, Send, Zap, Loader2, CheckCircle2
} from "lucide-react";
import { adminApi } from "@/admin/api";

const TEMPLATES = [
  { title: "System Maintenance", subject: "Upcoming System Maintenance 🏗️", message: "Hello! Please be advised that the platform will undergo routine maintenance on Sunday at 02:00 AM UTC. Expect minor service interruptions for approx 30 minutes." },
  { title: "New Safety Protocol", subject: "Updated Safety Guidelines for Partners", message: "We have updated our safety protocols for all on-trip experiences. Please review the new guidelines in your partner dashboard to ensure compliance by next week." },
  { title: "Fraud Alert", subject: "URGENT: Identifying Fraudulent Inquiries", message: "Travelers and Partners: Be wary of off-platform payment requests. Always use our secure escrow system to protect your transactions and data." },
  { title: "Staff Update", subject: "New Support SOP Deployment", message: "Attention Support Officers: Case escalation SOP v4.2 is now live. Please apply the new triage rules to all open disputes immediately." },
];

// Map frontend target types to backend API values
const TARGET_MAP = {
  all_users: "all",
  guides: "guides",
  drivers: "drivers",
  travelers: "travelers",
};

const NotificationListView = () => {
  const [targetType, setTargetType] = useState("all_users");
  const [channel, setChannel] = useState("email");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentHistory, setSentHistory] = useState([]);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const applyTemplate = (tpl) => {
    setSubject(tpl.subject);
    setMessage(tpl.message);
    setShowTemplates(false);
  };

  const handleSend = async () => {
    if (!subject.trim() || !message.trim()) return;
    setSending(true);
    setSuccessMsg("");
    setErrorMsg("");
    try {
      const backendTarget = TARGET_MAP[targetType] || "all";
      await adminApi.broadcast(channel, backendTarget, message, subject);

      // Add to local history
      setSentHistory((prev) => [
        {
          tag: targetType.toUpperCase().replace("_", " "),
          title: subject,
          time: "Just now",
          reach: `${backendTarget} users`,
          status: "Delivered",
        },
        ...prev,
      ]);

      setSuccessMsg(`Broadcast "${subject}" sent successfully to ${backendTarget}!`);
      setSubject("");
      setMessage("");
      setScheduledDate("");
      setScheduledTime("");
    } catch (err) {
      setErrorMsg(err.message || "Failed to send broadcast.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8 pb-20">
      {/* Broadcast Composer */}
      <div className="lg:col-span-2 space-y-8">
        <div className="glass-card p-5 sm:p-10 rounded-[32px] sm:rounded-[40px] bg-white border-none shadow-2xl shadow-slate-200/40 space-y-6 sm:space-y-8 relative overflow-hidden">
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
            <div>
              <h2 className="text-2xl font-black text-earth tracking-tight">Advanced Notification Suite</h2>
              <p className="text-sm text-slate-400 font-medium mt-1">Multi-channel broadcast and direct targeting system.</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowTemplates(true)}
                className="bg-primary/5 text-primary px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all flex items-center gap-2"
              >
                <FileText size={14} /> Use Template
              </button>
              <Send className="text-primary/20" size={40} />
            </div>
          </div>

          {/* Success / Error banners */}
          {successMsg && (
            <div className="flex items-center gap-3 bg-success/10 border border-success/20 text-success text-sm font-medium px-4 py-3 rounded-2xl">
              <CheckCircle2 size={16} className="shrink-0" /> {successMsg}
            </div>
          )}
          {errorMsg && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-4 py-3 rounded-2xl">
              <Zap size={16} className="shrink-0" /> {errorMsg}
            </div>
          )}

          <div className="space-y-6">
            {/* Audience Target */}
            <div className="space-y-4">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Audience Target</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-1.5 bg-warm/50 rounded-3xl border border-earth/5">
                {[
                  { id: "all_users", label: "All Users", icon: Globe },
                  { id: "guides", label: "Guides", icon: User },
                  { id: "drivers", label: "Drivers", icon: Headset },
                  { id: "travelers", label: "Travelers", icon: UserPlus },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTargetType(t.id)}
                    className={cn(
                      "flex items-center gap-2 py-3 px-4 rounded-2xl text-[10px] font-black uppercase tracking-tight transition-all",
                      targetType === t.id
                        ? "bg-earth text-white shadow-xl shadow-earth/20"
                        : "text-slate-400 hover:bg-white hover:text-earth"
                    )}
                  >
                    <t.icon size={14} /> {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Channel */}
            <div className="space-y-4">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Channel</label>
              <div className="flex gap-2">
                {[
                  { id: "email", label: "Email" },
                  { id: "sms", label: "SMS" },
                  { id: "both", label: "Email + SMS" },
                ].map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setChannel(c.id)}
                    className={cn(
                      "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all",
                      channel === c.id
                        ? "bg-primary text-white border-primary shadow-lg"
                        : "bg-white text-slate-400 border-slate-100 hover:border-primary/30"
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scheduling */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1 flex items-center gap-2">
                <Clock size={14} /> Scheduling (Optional)
              </label>
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="px-6 py-4 bg-warm/30 border-none rounded-2xl text-xs font-bold text-earth"
                />
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="px-6 py-4 bg-warm/30 border-none rounded-2xl text-xs font-bold text-earth"
                />
              </div>
            </div>

            {/* Subject + Body */}
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Message Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Enter broadcast subject..."
                  className="w-full px-6 py-4 bg-warm/30 border-none rounded-2xl text-sm font-bold text-earth"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Content Body</label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Enter the primary message content here..."
                  className="w-full h-40 px-6 py-6 bg-warm/30 border-none rounded-[32px] text-sm font-medium leading-relaxed text-earth"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-4">
              <button
                onClick={handleSend}
                disabled={sending || !subject.trim() || !message.trim()}
                className="flex-[2] bg-brand text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-2xl shadow-brand/30 hover:bg-brand/90 transition-all disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2"
              >
                {sending ? (
                  <><Loader2 size={18} className="animate-spin" /> Sending...</>
                ) : scheduledDate ? (
                  "Schedule Notification"
                ) : (
                  "Broadcast Now"
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* History Feed */}
      <div className="space-y-6">
        <h3 className="text-sm font-black text-earth uppercase tracking-widest ml-2 flex items-center gap-2">
          <Timer size={16} className="text-slate-300" /> Dispatch Trends
        </h3>
        <div className="space-y-4">
          {[
            ...sentHistory,
            { tag: "GLOBAL", title: "System Maintenance", time: "12h ago", reach: "4,201 users", status: "Delivered" },
            { tag: "SUPPORT", title: "New ISO Update", time: "1d ago", reach: "45 officers", status: "Delivered" },
            { tag: "BROADCAST", title: "Kenya Emergency Alert", time: "2d ago", reach: "2,100 users", status: "Failed: 2" },
          ].slice(0, 5).map((item, i) => (
            <div key={i} className="bg-white p-5 rounded-3xl border border-earth/5 shadow-xl shadow-slate-200/40 relative overflow-hidden group hover:border-primary/20 transition-all">
              <div className="flex justify-between items-start mb-3">
                <span className="text-[8px] font-black text-primary bg-primary/5 px-2 py-1 rounded tracking-tighter">{item.tag}</span>
                <span className="text-[9px] font-bold text-slate-300">{item.time}</span>
              </div>
              <h4 className="text-xs font-black text-earth truncate">{item.title}</h4>
              <div className="mt-4 flex items-center justify-between">
                <div className="flex items-center gap-1.5 opacity-40">
                  <Users size={12} />
                  <span className="text-[10px] font-bold tracking-tight">{item.reach}</span>
                </div>
                <span className={cn(
                  "text-[9px] font-black italic",
                  item.status === "Delivered" ? "text-success" : "text-alert"
                )}>
                  {item.status}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 bg-earth rounded-[32px] text-white space-y-4 shadow-2xl shadow-earth/20 relative overflow-hidden">
          <div className="relative z-10">
            <h4 className="text-xs font-black uppercase tracking-widest opacity-60">Success Rate</h4>
            <div className="flex items-end gap-2 mt-2">
              <span className="text-3xl font-black">99.8%</span>
              <TrendingUp size={16} className="text-success mb-2" />
            </div>
            <p className="text-[9px] font-medium opacity-40 mt-1">Average delivery across SMS & PUSH</p>
          </div>
          <Zap className="absolute -right-4 -bottom-4 w-24 h-24 text-white/5" />
        </div>
      </div>

      {/* Template Modal */}
      <AnimatePresence>
        {showTemplates && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowTemplates(false)} className="absolute inset-0 bg-earth/40 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative max-w-2xl w-full bg-white rounded-[40px] overflow-hidden shadow-2xl p-8 space-y-8">
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black text-earth">Select Notification Template</h3>
                <button onClick={() => setShowTemplates(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors"><X size={20} /></button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {TEMPLATES.map((tpl, i) => (
                  <button
                    key={i}
                    onClick={() => applyTemplate(tpl)}
                    className="p-6 text-left rounded-3xl border border-earth/5 bg-warm/30 hover:bg-primary/5 hover:border-primary/20 transition-all group"
                  >
                    <FileText className="text-slate-300 group-hover:text-primary mb-3" size={24} />
                    <h4 className="text-sm font-black text-earth">{tpl.title}</h4>
                    <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">{tpl.subject}</p>
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NotificationListView;
