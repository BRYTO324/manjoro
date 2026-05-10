"use client";
import { motion } from "motion/react";
import React, { useState, useEffect } from "react";
import { cn } from "@/admin/utils";
import {
  Users, BookOpen, ShieldCheck, ChevronRight, CheckCircle2,
  Globe, Car, Hotel, Activity, Timer, Map, Loader2, AlertCircle, Bell,
} from "lucide-react";
import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area,
} from "recharts";
import { adminApi } from "@/admin/api";

// Fallback chart data shown while loading or if backend doesn't return chart data
const FALLBACK_REVENUE = [
  { name: "Mon", revenue: 0 }, { name: "Tue", revenue: 0 },
  { name: "Wed", revenue: 0 }, { name: "Thu", revenue: 0 },
  { name: "Fri", revenue: 0 }, { name: "Sat", revenue: 0 },
  { name: "Sun", revenue: 0 },
];

const ACTIVENESS_DATA = [
  { name: "00:00", value: 20 }, { name: "04:00", value: 15 },
  { name: "08:00", value: 45 }, { name: "12:00", value: 90 },
  { name: "16:00", value: 75 }, { name: "20:00", value: 60 },
  { name: "23:59", value: 35 },
];

const DashboardView = ({ context, onNavigate }) => {
  const [isMounted, setIsMounted] = useState(false);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setIsMounted(true);
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getDashboard();
      setStats(res?.data || null);
    } catch (err) {
      setError(err.message || "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  // Map backend stats to display cards
  const superAdminStats = stats
    ? [
        { label: "Total Users", value: stats.totalUsers?.toLocaleString() ?? "—", change: stats.userGrowth ?? "", icon: Users, color: "text-brand" },
        { label: "Total Guides", value: stats.totalGuides?.toLocaleString() ?? "—", change: stats.guideGrowth ?? "", icon: ShieldCheck, color: "text-primary" },
        { label: "Total Drivers", value: stats.totalDrivers?.toLocaleString() ?? "—", change: stats.driverGrowth ?? "", icon: Car, color: "text-brand" },
        { label: "Total Stays", value: stats.totalStays?.toLocaleString() ?? "—", change: stats.stayGrowth ?? "", icon: Hotel, color: "text-primary" },
        { label: "Total Bookings", value: stats.totalBookings?.toLocaleString() ?? "—", change: stats.bookingGrowth ?? "", icon: BookOpen, color: "text-success" },
        { label: "Active Trips", value: stats.activeTrips?.toLocaleString() ?? "—", change: stats.tripGrowth ?? "", icon: Map, color: "text-brand" },
      ]
    : [
        { label: "Total Users", value: "—", change: "", icon: Users, color: "text-brand" },
        { label: "Total Guides", value: "—", change: "", icon: ShieldCheck, color: "text-primary" },
        { label: "Total Drivers", value: "—", change: "", icon: Car, color: "text-brand" },
        { label: "Total Stays", value: "—", change: "", icon: Hotel, color: "text-primary" },
        { label: "Total Bookings", value: "—", change: "", icon: BookOpen, color: "text-success" },
        { label: "Active Trips", value: "—", change: "", icon: Map, color: "text-brand" },
      ];

  const supportStats = [
    { label: "Total Bookings", value: stats?.totalBookings?.toLocaleString() ?? "—", change: "", icon: BookOpen, color: "text-primary" },
    { label: "Active Trips", value: stats?.activeTrips?.toLocaleString() ?? "—", change: "", icon: Map, color: "text-brand" },
    { label: "Support Completed", value: stats?.resolvedTickets?.toLocaleString() ?? "—", change: "", icon: CheckCircle2, color: "text-success" },
    { label: "Support Pending", value: stats?.openTickets?.toLocaleString() ?? "—", change: "", icon: Timer, color: "text-alert" },
  ];

  const revenueData = stats?.revenueChart ?? FALLBACK_REVENUE;
  const recentAlerts = stats?.recentAlerts ?? [];
  const regionalData = stats?.regionalDistribution ?? [];

  return (
    <div className="space-y-8">
      {/* Contextual Header */}
      {context && (
        <div className="bg-earth p-4 sm:p-8 rounded-[24px] sm:rounded-[32px] text-white flex flex-col md:flex-row justify-between items-center gap-4 sm:gap-6 shadow-2xl shadow-earth/20 relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 bg-brand rounded-full text-[10px] font-black uppercase tracking-widest text-white shadow-xl shadow-brand/20">
                {context.country}
              </span>
              <span className="px-3 py-1 bg-white/20 rounded-full text-[10px] font-black uppercase tracking-widest text-white">
                {context.supportTask.toUpperCase()} PROVIDER SUPPORT
              </span>
            </div>
            <h1 className="text-xl sm:text-3xl font-black tracking-tight leading-none">
              {context.country} — {context.supportTask.charAt(0).toUpperCase() + context.supportTask.slice(1)} Dashboard
            </h1>
            <p className="text-white/60 font-medium mt-2">
              Personalized marketplace metrics for your assigned jurisdiction.
            </p>
          </div>
          <Activity className="absolute -right-10 -bottom-10 w-48 h-48 text-white/5 rotate-12" />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" />
          {error}
          <button onClick={fetchDashboard} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {(context ? supportStats : superAdminStats).map((stat, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="glass-card p-4 sm:p-6 rounded-[24px] sm:rounded-[32px] bg-white border-none shadow-xl shadow-slate-200/40 group hover:-translate-y-1 transition-all"
          >
            <div className="flex justify-between items-start mb-4">
              <div className={cn("p-4 rounded-2xl", stat.color.replace("text", "bg") + "/10")}>
                <stat.icon className={stat.color} size={24} />
              </div>
              {stat.change && (
                <span className={cn("text-xs font-black", stat.change.toString().startsWith("+") ? "text-success" : "text-alert")}>
                  {stat.change}
                </span>
              )}
            </div>
            {loading ? (
              <div className="h-8 w-24 bg-slate-100 rounded-lg animate-pulse mb-2" />
            ) : (
              <h3 className="text-3xl font-black text-earth tracking-tighter">{stat.value}</h3>
            )}
            <p className="text-xs font-bold text-slate-400 mt-1 uppercase tracking-widest">{stat.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Chart */}
        <div className="lg:col-span-2 space-y-8">
          <div className="glass-card p-4 sm:p-8 rounded-[32px] sm:rounded-[40px] bg-white border-none shadow-xl shadow-slate-200/40">
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-xl font-black text-earth tracking-tight">
                {context ? "System Activeness" : "Marketplace Activity"}
              </h3>
              <select className="bg-warm border-none rounded-xl text-[10px] font-black uppercase tracking-widest px-4 py-2">
                <option>Real-time</option>
                <option>Last 24 Hours</option>
                {!context && <option>Last 30 Days</option>}
              </select>
            </div>
            <div className="h-60 sm:h-80 w-full">
              {isMounted && (
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                  <AreaChart data={context ? ACTIVENESS_DATA : revenueData}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={context ? "#FB8500" : "#1C1C1E"} stopOpacity={0.1} />
                        <stop offset="95%" stopColor={context ? "#FB8500" : "#1C1C1E"} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#94A3B8", fontWeight: 600 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#94A3B8", fontWeight: 600 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey={context ? "value" : "revenue"}
                      stroke={context ? "#FB8500" : "#1C1C1E"}
                      strokeWidth={4}
                      fillOpacity={1}
                      fill="url(#colorValue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Regional Distribution */}
          {!context && (
            <div className="glass-card p-8 rounded-[40px] bg-white border-none shadow-xl shadow-slate-200/40">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-black text-earth tracking-tight">Regional Support Distribution</h3>
                <Globe className="text-slate-200" size={24} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {regionalData.length === 0 ? (
                  <div className="col-span-2 flex flex-col items-center justify-center py-8 text-center opacity-40">
                    <Globe size={32} className="text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-400">No regional data yet</p>
                    <p className="text-[10px] text-slate-300 mt-1">Assign staff to regions to see distribution</p>
                  </div>
                ) : (
                  regionalData.map((item, i) => (
                    <div key={i} className="flex items-center justify-between p-4 bg-warm/30 rounded-2xl border border-earth/5 hover:bg-white hover:shadow-lg transition-all">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-earth/5 flex items-center justify-center font-black text-xs text-earth italic">
                          {item.country.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-black text-earth leading-none">{item.country}</p>
                          <p className="text-[10px] text-slate-400 font-bold mt-1 uppercase tracking-widest">{item.status}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-black text-primary leading-none">{item.officers}</p>
                        <p className="text-[9px] text-slate-300 font-bold uppercase">Officers</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Recent Alerts Feed */}
        <div className="flex flex-col gap-6">
          <div className="glass-card p-6 rounded-[32px] bg-white border-none shadow-xl shadow-slate-200/40 flex-1">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-black text-earth uppercase tracking-widest text-xs">Recent Alerts</h3>
              <button
                onClick={() => onNavigate?.("alerts")}
                className="text-[10px] font-black text-primary uppercase hover:underline"
              >
                View All
              </button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 bg-slate-100 rounded-2xl animate-pulse" />
                ))}
              </div>
            ) : recentAlerts.length > 0 ? (
              <div className="space-y-4">
                {recentAlerts.slice(0, 4).map((item, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-warm/30 rounded-2xl border border-earth/5 group hover:bg-white hover:shadow-lg transition-all">
                    <div className="flex items-center gap-3">
                      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-[10px]",
                        item.type === "SOS" ? "bg-coral" :
                        item.type === "KYC" ? "bg-brand" :
                        item.type === "DISPUTE" ? "bg-earth" : "bg-success"
                      )}>
                        {(item.type || "A").substring(0, 1)}
                      </div>
                      <div>
                        <p className="text-[11px] font-black text-earth leading-none">{item.title}</p>
                        <p className="text-[9px] text-slate-400 font-bold mt-1">{item.desc || item.description}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => onNavigate?.("alerts")}
                      className="p-2 opacity-0 group-hover:opacity-100 transition-opacity bg-earth text-white rounded-lg shadow-sm"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center opacity-40">
                <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mb-3">
                  <Bell size={24} className="text-slate-300" />
                </div>
                <p className="text-sm font-bold text-slate-400">No recent alerts</p>
                <p className="text-[10px] text-slate-300 mt-1">System is healthy</p>
              </div>
            )}

            <button
              onClick={() => onNavigate?.("alerts")}
              className="w-full mt-6 bg-earth/5 text-earth py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-earth hover:text-white transition-all"
            >
              Go to inbox
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardView;
