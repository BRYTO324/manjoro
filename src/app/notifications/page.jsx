'use client';
import React from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  CheckCircle2,
  AlertCircle,
  Info,
  CreditCard,
  RefreshCcw,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { usersApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
const Notifications = () => {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = React.useState([]);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    if (!isAuthenticated) { setIsLoading(false); return; }
    usersApi.getNotifications({ limit: '50' })
      .then((res) => {
        const items = res?.data?.notifications ?? res?.data ?? [];
        setNotifications(Array.isArray(items) ? items : []);
      })
      .catch(() => setNotifications([]))
      .finally(() => setIsLoading(false));
  }, [isAuthenticated]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllAsRead = async () => {
    try {
      await usersApi.markNotificationsRead();
      setNotifications(notifications.map((n) => ({ ...n, isRead: true })));
    } catch {
      setNotifications(notifications.map((n) => ({ ...n, isRead: true })));
    }
  };

  const markAsRead = (id) => {
    setNotifications(notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const deleteNotification = (id) => {
    setNotifications(notifications.filter((n) => n.id !== id));
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-5 h-5 text-brand-teal" />;
      case 'failed':
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      case 'warning':
        return <AlertCircle className="w-5 h-5 text-brand-saffron" />;
      case 'payment':
        return <CreditCard className="w-5 h-5 text-brand-teal" />;
      case 'update':
        return <RefreshCcw className="w-5 h-5 text-brand-teal" />;
      default:
        return <Info className="w-5 h-5 text-brand-earth/40" />;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen bg-brand-warm/30 pt-5 md:pt-18 pb-12 md:pb-20 px-4 md:px-6"
    >
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
          <div>
            <div className="flex items-center gap-3 mb-3 md:mb-2">
              <div className="w-10 h-10 md:w-12 md:h-12 rounded-2xl bg-brand-teal flex items-center justify-center text-white shadow-lg shadow-brand-teal/20">
                <Bell className="w-5 h-5 md:w-6 md:h-6" />
              </div>
              <h1 className="font-serif text-3xl md:text-4xl text-brand-earth">Notifications</h1>
            </div>
            <p className="text-brand-earth/60">
              Stay updated with your bookings, messages, and account status.
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="px-6 py-3 bg-white border border-brand-earth/10 rounded-full text-xs font-bold text-brand-teal uppercase tracking-widest hover:shadow-md transition-all"
            >
              Mark all as read ({unreadCount})
            </button>
          )}
        </div>

        <div className="space-y-4">
          {isLoading ? (
            <div className="py-20 text-center text-brand-earth/40 font-bold">Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="bg-white rounded-[40px] p-20 text-center border border-brand-earth/5">
              <div className="w-20 h-20 bg-brand-warm/50 rounded-full flex items-center justify-center mx-auto mb-6">
                <Bell className="w-10 h-10 text-brand-earth/20" />
              </div>
              <h3 className="font-serif text-2xl text-brand-earth mb-2">All Quiet Here</h3>
              <p className="text-brand-earth/60">You don't have any notifications at the moment.</p>
            </div>
          ) : (
            notifications.map((notification) => (
              <motion.div
                key={notification.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`relative p-5 md:p-6 rounded-3xl md:rounded-[32px] border transition-all cursor-pointer group ${notification.isRead ? 'border-brand-earth/5 bg-white' : 'border-brand-teal/20 bg-brand-teal/[0.02] shadow-sm ring-1 ring-brand-teal/5'}`}
                onClick={() => markAsRead(notification.id)}
              >
                {!notification.isRead && (
                  <div className="absolute top-6 right-6 md:top-8 md:right-8 w-2 md:w-2.5 h-2 md:h-2.5 rounded-full bg-brand-teal ring-4 ring-brand-teal/10" />
                )}

                <div className="flex flex-col sm:flex-row gap-4 md:gap-6">
                  <div
                    className={`shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center ${notification.isRead ? 'bg-brand-warm/50 text-brand-earth/40' : 'bg-brand-teal/10 text-brand-teal'}`}
                  >
                    {getTypeIcon(notification.type)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between mb-2 md:mb-1 gap-1">
                      <h4 className="font-bold text-base md:text-lg text-brand-earth pr-6 sm:pr-8">
                        {notification.title}
                      </h4>
                      <span className="text-[9px] md:text-[10px] font-bold text-brand-earth/30 uppercase tracking-widest sm:pt-1">
                        {notification.timestamp}
                      </span>
                    </div>
                    <p className="text-sm text-brand-earth/60 mb-4 leading-relaxed max-w-2xl">
                      {notification.description || notification.message || notification.body}
                    </p>

                    <div className="flex items-center gap-4">
                      {notification.actionLabel && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (notification.actionUrl) router.push(notification.actionUrl);
                          }}
                          className="flex items-center text-xs font-bold text-brand-teal uppercase tracking-widest hover:underline"
                        >
                          {notification.actionLabel} <ArrowRight className="ml-1.5 w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNotification(notification.id);
                        }}
                        className="sm:opacity-0 sm:group-hover:opacity-100 ml-auto p-2 text-red-500/60 hover:text-red-500 transition-all"
                      >
                        <Trash2 className="w-4 h-4 md:w-4 md:h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default Notifications;
