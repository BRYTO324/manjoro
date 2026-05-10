"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import {
  Users, Mail, MapPin, Calendar, Phone, ShieldCheck,
  CreditCard, Star, Activity, User, ExternalLink, X,
  MessageSquare, Loader2, AlertCircle, Search, ChevronLeft, ChevronRight,
} from "lucide-react";
import { adminApi } from "@/admin/api";

const STATUS_COLORS = {
  ACTIVE: "bg-success/10 text-success",
  SUSPENDED: "bg-amber-100 text-amber-600",
  BANNED: "bg-alert/10 text-alert",
  PENDING: "bg-brand/10 text-brand",
};

const UserProfileModal = ({ user, onClose, onAction }) => {
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");

  const handleAction = async (action) => {
    setActionLoading(true);
    setActionError("");
    try {
      await adminApi.actOnUser(user.id, action, `Admin action: ${action}`);
      onAction();
      onClose();
    } catch (err) {
      setActionError(err.message || "Action failed.");
    } finally {
      setActionLoading(false);
    }
  };

  const displayStatus = user.status || "ACTIVE";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:p-12">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-slate-900/40 backdrop-blur-md" />
      <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }} className="relative max-w-4xl w-full bg-white rounded-[24px] sm:rounded-[40px] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-4 sm:p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-primary text-white rounded-2xl flex items-center justify-center shadow-lg shadow-primary/20">
              <User size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">User Profile</h3>
              <p className="text-sm text-slate-400 font-medium">Detailed account overview for {user.firstName} {user.lastName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full transition-colors"><X size={20} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-8">
          {actionError && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-xs font-medium px-4 py-3 rounded-2xl">
              <AlertCircle size={16} className="shrink-0" /> {actionError}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1 space-y-6">
              <div className="bg-slate-50 rounded-3xl p-6 border border-slate-100 text-center">
                <div className="w-20 h-20 rounded-2xl bg-white flex items-center justify-center text-2xl font-bold text-slate-900 mx-auto mb-4 shadow-sm border border-slate-50">
                  {(user.firstName || user.email || "U")[0].toUpperCase()}
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-tight">
                  {user.firstName} {user.lastName}
                </h3>
                <p className="text-xs text-slate-400 font-medium mb-4">{user.email}</p>
                <div className="flex gap-2 justify-center flex-wrap">
                  <span className={cn("px-2 py-0.5 text-[10px] font-bold rounded uppercase", STATUS_COLORS[displayStatus] || "bg-slate-100 text-slate-500")}>
                    {displayStatus}
                  </span>
                  <span className="px-2 py-0.5 bg-brand/10 text-brand text-[10px] font-bold rounded uppercase">
                    {user.role || "USER"}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-100">
                  <Phone size={16} className="text-slate-400" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Phone</p>
                    <p className="text-xs font-bold text-slate-900">{user.phone || "Not provided"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-100">
                  <MapPin size={16} className="text-slate-400" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Location</p>
                    <p className="text-xs font-bold text-slate-900">{user.country || "N/A"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-100">
                  <Calendar size={16} className="text-slate-400" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Member Since</p>
                    <p className="text-xs font-bold text-slate-900">
                      {user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "N/A"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { label: "Bookings", value: user._count?.bookings ?? 0, icon: <CreditCard size={18} />, color: "text-brand" },
                  { label: "Reviews", value: user._count?.reviews ?? 0, icon: <Star size={18} />, color: "text-amber-500" },
                  { label: "KYC Status", value: user.kycStatus || "N/A", icon: <ShieldCheck size={18} />, color: "text-success" },
                ].map((stat, i) => (
                  <div key={i} className="bg-white p-5 rounded-3xl border border-slate-100 flex flex-col justify-between h-28 shadow-sm">
                    <div className={cn("w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center", stat.color)}>{stat.icon}</div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">{stat.label}</p>
                      <p className="text-lg font-bold text-slate-900">{stat.value}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Action buttons */}
              <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-widest text-slate-400 border-b border-slate-100 pb-3">Admin Actions</h4>
                <div className="flex flex-wrap gap-3">
                  {displayStatus !== "ACTIVE" && (
                    <button
                      onClick={() => handleAction("activate")}
                      disabled={actionLoading}
                      className="px-4 py-2 bg-success/10 text-success text-xs font-bold rounded-xl hover:bg-success hover:text-white transition-all disabled:opacity-50"
                    >
                      Activate
                    </button>
                  )}
                  {displayStatus === "ACTIVE" && (
                    <button
                      onClick={() => handleAction("suspend")}
                      disabled={actionLoading}
                      className="px-4 py-2 bg-amber-50 text-amber-600 text-xs font-bold rounded-xl hover:bg-amber-500 hover:text-white transition-all disabled:opacity-50"
                    >
                      Suspend
                    </button>
                  )}
                  {displayStatus !== "BANNED" && (
                    <button
                      onClick={() => handleAction("ban")}
                      disabled={actionLoading}
                      className="px-4 py-2 bg-alert/10 text-alert text-xs font-bold rounded-xl hover:bg-alert hover:text-white transition-all disabled:opacity-50"
                    >
                      Ban User
                    </button>
                  )}
                  {actionLoading && <Loader2 size={18} className="animate-spin text-slate-400 self-center" />}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-8 bg-slate-50 border-t border-slate-100 flex gap-3">
          <button onClick={onClose} className="px-8 py-3 sm:py-4 rounded-2xl font-bold bg-white border border-slate-200 text-slate-500 hover:text-slate-900 transition-all">
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const UserManagementView = ({ onOpenChat }) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 20;

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.listUsers({ page, limit: PAGE_SIZE, search: search || undefined });
      // response shape: { success, data: { items, total, page, limit } }
      const list = res?.data?.items ?? res?.data ?? [];
      setUsers(Array.isArray(list) ? list : []);
      setTotal(res?.data?.total ?? 0);
    } catch (err) {
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleExport = async () => {
    try {
      await adminApi.exportUsers();
      alert("Export initiated — check your email.");
    } catch (err) {
      alert(err.message || "Export failed.");
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <h3 className="font-bold text-lg">User Management</h3>
          <p className="text-xs text-slate-400 mt-1">
            {loading ? "Loading..." : `${total.toLocaleString()} registered users`}
          </p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-none">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search users..."
              className="w-full sm:w-56 pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs"
            />
          </div>
          <button
            onClick={handleExport}
            className="bg-primary text-white px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-primary/90 shadow-lg shadow-primary/20 transition-all shrink-0"
          >
            <Users size={16} /> Export
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchUsers} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      {/* Table */}
      <div className="glass-card rounded-3xl overflow-hidden border-none shadow-xl shadow-slate-200/40 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">User Details</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Role</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Status</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Joined</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="p-6">
                      <div className="h-8 bg-slate-100 rounded-lg animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-slate-400 text-sm">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((user, i) => {
                  const displayStatus = user.status || "ACTIVE";
                  const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;
                  return (
                    <tr key={user.id || i} className="hover:bg-slate-50/50 transition-colors">
                      <td className="p-6">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-900">
                            {name[0]?.toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">{name}</p>
                            <p className="text-[10px] text-slate-400">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-6 text-xs font-medium text-slate-600">{user.role || "USER"}</td>
                      <td className="p-6">
                        <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold uppercase", STATUS_COLORS[displayStatus] || "bg-slate-100 text-slate-500")}>
                          {displayStatus}
                        </span>
                      </td>
                      <td className="p-6 text-xs text-slate-400">
                        {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="p-6">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => setSelectedUser(user)}
                            className="text-primary font-bold text-xs hover:underline flex items-center gap-1"
                          >
                            View <ExternalLink className="hidden md:block" size={12} />
                          </button>
                          <button
                            onClick={() => onOpenChat?.(name)}
                            className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-primary transition-colors"
                            title="View Chat History"
                          >
                            <MessageSquare size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between">
            <p className="text-xs text-slate-400">
              Page {page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 rounded-xl border border-slate-100 hover:bg-slate-50 disabled:opacity-40 transition-all"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-2 rounded-xl border border-slate-100 hover:bg-slate-50 disabled:opacity-40 transition-all"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedUser && (
          <UserProfileModal
            user={selectedUser}
            onClose={() => setSelectedUser(null)}
            onAction={fetchUsers}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default UserManagementView;
