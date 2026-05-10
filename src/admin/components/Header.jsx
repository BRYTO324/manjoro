'use client';

import React, { useState, useEffect } from 'react';
import { Menu, Bell, ChevronRight, ShieldCheck, AlertCircle, Map, Zap, Siren, Shield } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/admin/utils';
import { adminApi } from '@/admin/api';

const ICON_MAP = {
  SOS: Siren, KYC: ShieldCheck, DISPUTE: AlertCircle,
  PAYOUT: Zap, SYSTEM: Shield, DEFAULT: AlertCircle,
};

const COLOR_MAP = {
  critical: 'text-coral bg-coral/5',
  warning: 'text-yellow-500 bg-yellow-500/5',
  success: 'text-success bg-success/5',
  info: 'text-primary bg-primary/5',
  error: 'text-coral bg-coral/5',
};

export default function Header({
  currentView,
  isSidebarOpen,
  setIsSidebarOpen,
  setCurrentView,
}) {
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetchAlerts();
  }, []);

  const fetchAlerts = async () => {
    try {
      const res = await adminApi.getDashboard();
      const raw = res?.data?.recentAlerts ?? res?.data?.alerts ?? [];
      const list = Array.isArray(raw) ? raw.slice(0, 8) : [];
      setAlerts(list);
      setUnreadCount(list.filter(a => !a.read).length || list.length);
    } catch {
      // non-fatal — header still renders without alerts
    }
  };

  const getIcon = (alert) => {
    const type = (alert.type ?? alert.alertType ?? 'DEFAULT').toUpperCase();
    return ICON_MAP[type] ?? ICON_MAP.DEFAULT;
  };

  const getColorClass = (alert) => {
    const severity = (alert.type ?? alert.severity ?? 'info').toLowerCase();
    return COLOR_MAP[severity] ?? COLOR_MAP.info;
  };

  const formatTime = (alert) => {
    if (alert.time) return alert.time;
    if (alert.createdAt) {
      const diff = Date.now() - new Date(alert.createdAt).getTime();
      const mins = Math.floor(diff / 60000);
      if (mins < 60) return `${mins}m ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs}h ago`;
      return `${Math.floor(hrs / 24)}d ago`;
    }
    return '—';
  };

  return (
    <header className="h-14 sm:h-20 flex-none bg-white border-b border-slate-200/60 px-3 sm:px-6 lg:px-8 flex items-center justify-between sticky top-0 z-40">
      <div className="flex items-center gap-4">
        {!isSidebarOpen && (
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 hover:bg-warm rounded-xl transition-colors text-slate-400 hover:text-brand"
          >
            <Menu size={20} />
          </button>
        )}
        <h2 className="text-base sm:text-xl font-bold text-earth capitalize truncate">
          {currentView.replace('_', ' ')}
        </h2>
      </div>

      <div className="flex items-center gap-3 relative">
        <button
          onClick={() => { setIsAlertsOpen(!isAlertsOpen); if (!isAlertsOpen) fetchAlerts(); }}
          className={cn(
            'p-2 rounded-xl relative transition-all group',
            isAlertsOpen ? 'bg-primary text-white' : 'text-slate-400 hover:bg-warm',
          )}
        >
          <Bell size={20} className={isAlertsOpen ? 'text-white' : 'group-hover:text-primary'} />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 bg-coral border-2 border-white rounded-full" />
          )}
        </button>

        <AnimatePresence>
          {isAlertsOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsAlertsOpen(false)} />
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                className="absolute top-12 -right-2 sm:right-0 w-[calc(100vw-2rem)] sm:w-80 bg-white rounded-3xl shadow-2xl border border-slate-100 z-50 overflow-hidden"
              >
                <div className="p-4 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
                  <h3 className="text-xs font-black text-earth uppercase tracking-widest italic">Live Alerts</h3>
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                      {unreadCount} New
                    </span>
                  )}
                </div>

                <div className="max-h-[400px] overflow-y-auto">
                  {alerts.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 text-xs">No recent alerts.</div>
                  ) : (
                    alerts.map((alert, i) => {
                      const AlertIcon = getIcon(alert);
                      const colorClass = getColorClass(alert);
                      return (
                        <div key={alert.id ?? i} className="p-4 border-b border-slate-50 hover:bg-warm/50 transition-colors cursor-pointer group">
                          <div className="flex gap-3">
                            <div className={cn('p-2 rounded-xl h-fit', colorClass)}>
                              <AlertIcon size={16} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-start">
                                <h4 className="text-[11px] font-black text-earth truncate pr-2">{alert.title}</h4>
                                <span className="text-[9px] font-medium text-slate-300 whitespace-nowrap">{formatTime(alert)}</span>
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed line-clamp-2">
                                {alert.desc ?? alert.description ?? alert.message}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <button
                  onClick={() => { setCurrentView('alerts'); setIsAlertsOpen(false); }}
                  className="w-full py-3 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:bg-slate-50 hover:text-primary transition-all border-t border-slate-50"
                >
                  View All Activity Log
                </button>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <div className="h-6 w-px bg-slate-200 mx-1 sm:mx-2 hidden sm:block" />
        <button className="hidden sm:flex items-center gap-3 px-4 py-2 hover:bg-warm rounded-xl transition-colors border border-transparent hover:border-slate-100">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold leading-none text-earth">{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
            <p className="text-[10px] text-slate-400 font-medium mt-1">Current Sync</p>
          </div>
          <ChevronRight size={16} className="text-slate-300" />
        </button>
      </div>
    </header>
  );
}
