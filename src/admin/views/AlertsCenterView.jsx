"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import {
  Clock, CheckCircle2, XCircle, Shield, AlertTriangle, Siren, Zap,
  ShieldCheck, Loader2, AlertCircle, RefreshCw
} from "lucide-react";
import { adminApi } from "@/admin/api";

// Map alert types to icons
const ICON_MAP = {
  SOS: Siren, KYC: ShieldCheck, DISPUTE: AlertTriangle,
  PAYOUT: Zap, SYSTEM: Shield, BAN: XCircle, DEFAULT: AlertCircle,
};

const COLOR_MAP = {
  critical: "text-coral", warning: "text-yellow-500",
  success: "text-success", info: "text-primary", system: "text-slate-400",
};

const AlertsCenterView = () => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [resolving, setResolving] = useState(null);

  useEffect(() => { fetchAlerts(); }, []);

  const fetchAlerts = async () => {
    setLoading(true); setError("");
    try {
      // Alerts come from the dashboard stats — recentAlerts field
      const res = await adminApi.getDashboard();
      const raw = res?.data?.recentAlerts ?? res?.data?.alerts ?? [];
      setAlerts(Array.isArray(raw) ? raw : []);
    } catch (err) {
      setError(err.message || "Failed to load alerts.");
    } finally { setLoading(false); }
  };

  const filteredAlerts = alerts.filter(a => {
    if (filter === "all") return true;
    if (filter === "critical") return a.type === "critical" || a.severity === "HIGH" || a.severity === "CRITICAL";
    if (filter === "system") return a.cat === "system" || a.category === "SYSTEM";
    if (filter === "user") return a.cat === "user" || a.category === "USER";
    return true;
  });

  const getIcon = (alert) => {
    const type = (alert.type ?? alert.alertType ?? "").toUpperCase();
    return ICON_MAP[type] ?? ICON_MAP.DEFAULT;
  };

  const getColor = (alert) => {
    const severity = (alert.type ?? alert.severity ?? "info").toLowerCase();
    return COLOR_MAP[severity] ?? COLOR_MAP.info;
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="bg-white p-6 sm:p-10 rounded-[32px] sm:rounded-[40px] shadow-xl shadow-slate-200/40 border-none flex flex-col md:flex-row justify-between items-start md:items-center gap-4 sm:gap-6">
        <div>
          <h2 className="text-3xl font-black text-earth tracking-tight">Alerts Center</h2>
          <p className="text-sm font-medium text-slate-400 mt-2 italic">
            {loading ? "Loading..." : `${alerts.length} alert${alerts.length !== 1 ? "s" : ""} — real-time system health and user integrity monitoring.`}
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="flex bg-warm p-1.5 rounded-2xl border border-earth/5 overflow-x-auto flex-1 md:flex-none">
            {[
              { id: "all", label: "All Activity" },
              { id: "critical", label: "Critical Only" },
              { id: "system", label: "System" },
              { id: "user", label: "User Actions" },
            ].map((t) => (
              <button key={t.id} onClick={() => setFilter(t.id)}
                className={cn("px-4 sm:px-6 py-2 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap",
                  filter === t.id ? "bg-earth text-white shadow-lg" : "text-slate-400 hover:text-earth"
                )}>
                {t.label}
              </button>
            ))}
          </div>
          <button onClick={fetchAlerts} className="p-2.5 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors shrink-0">
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchAlerts} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white rounded-[32px] animate-pulse shadow-sm" />
          ))
        ) : filteredAlerts.length === 0 ? (
          <div className="text-center text-slate-400 text-sm py-16 bg-white rounded-[32px] shadow-sm">
            {alerts.length === 0 ? "No alerts yet. The system is healthy." : "No alerts match this filter."}
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {filteredAlerts.map((alert, i) => {
              const Icon = getIcon(alert);
              const color = getColor(alert);
              const alertId = alert.id ?? `AL-${i}`;
              const time = alert.time ?? alert.createdAt
                ? new Date(alert.createdAt ?? alert.time).toLocaleString()
                : "—";
              return (
                <motion.div layout key={alertId}
                  initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: i * 0.04 }}
                  className="glass-card p-4 sm:p-6 rounded-[24px] sm:rounded-[32px] bg-white border-none shadow-xl shadow-slate-200/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 hover:shadow-2xl hover:-translate-y-1 transition-all group cursor-pointer">
                  <div className="flex items-center gap-6 flex-1">
                    <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center shadow-inner",
                      color.replace("text-", "bg-").replace("coral", "coral/10").replace("primary", "primary/10").replace("success", "success/10").replace("yellow-500", "yellow-100").replace("slate-400", "slate-100")
                    )}>
                      <Icon className={color} size={28} />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-black text-slate-300 tracking-widest bg-slate-50 px-2 py-0.5 rounded uppercase">{alertId}</span>
                        <h4 className="text-lg font-black text-earth tracking-tight">{alert.title}</h4>
                      </div>
                      <p className="text-sm font-medium text-slate-500 leading-relaxed">{alert.desc ?? alert.description ?? alert.message}</p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right flex flex-row sm:flex-col items-center sm:items-end gap-3 w-full sm:w-auto sm:min-w-[200px]">
                    <div className="flex items-center justify-end gap-2 text-slate-400">
                      <Clock size={16} />
                      <span className="text-xs font-black italic">{time}</span>
                    </div>
                    <div className="flex gap-2">
                      <button className="bg-warm/50 hover:bg-earth hover:text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all">Audit</button>
                      <button className="bg-warm/50 hover:bg-primary hover:text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all">Resolve</button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};

export default AlertsCenterView;
