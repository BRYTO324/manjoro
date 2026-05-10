"use client";
import { useState, useEffect } from "react";
import { cn } from "@/admin/utils";
import { Loader2, AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { adminApi } from "@/admin/api";

const PaymentsView = () => {
  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 20;

  useEffect(() => {
    fetchPayouts();
  }, [page]);

  const fetchPayouts = async () => {
    setLoading(true);
    setError("");
    try {
      // Reuse listUsers with a filter — backend returns payout data via admin dashboard
      const res = await adminApi.getDashboard();
      const data = res?.data;
      setPayouts(data?.recentPayouts || data?.payouts || []);
      setTotal(data?.totalPayouts || 0);
    } catch (err) {
      setError(err.message || "Failed to load payment data.");
    } finally {
      setLoading(false);
    }
  };

  const handleRelease = async (id) => {
    setActionLoading(id);
    try {
      await adminApi.updatePayoutStatus(id, "COMPLETED");
      fetchPayouts();
    } catch (err) {
      alert(err.message || "Failed to release funds.");
    } finally {
      setActionLoading(null);
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const getStatusColor = (status) => {
    switch (status?.toUpperCase()) {
      case "COMPLETED":
      case "PAID":
        return "text-success";
      case "PENDING":
        return "text-amber-500";
      case "FAILED":
        return "text-alert";
      default:
        return "text-slate-500";
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-card p-6 rounded-3xl border-none shadow-xl shadow-slate-200/40 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Pending Releases
            </p>
            {loading ? (
              <div className="h-8 w-32 bg-slate-100 rounded-lg animate-pulse mb-2" />
            ) : (
              <h2 className="text-2xl font-black text-primary mb-2">
                {payouts.filter((p) => p.status === "PENDING").length} Transactions
              </h2>
            )}
          </div>
          <button
            onClick={fetchPayouts}
            className="w-full bg-primary text-white py-3 rounded-2xl text-xs font-bold hover:bg-primary/90 transition-all"
          >
            Refresh Queue
          </button>
        </div>
        <div className="glass-card p-6 rounded-3xl border-none shadow-xl shadow-slate-200/40 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Total Payouts
            </p>
            {loading ? (
              <div className="h-8 w-32 bg-slate-100 rounded-lg animate-pulse mb-2" />
            ) : (
              <h2 className="text-2xl font-black text-earth mb-2">
                {total.toLocaleString()} Records
              </h2>
            )}
          </div>
          <button className="w-full bg-earth/10 text-earth border border-earth/20 py-3 rounded-2xl text-xs font-bold hover:bg-earth/20 transition-all">
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchPayouts} className="ml-auto text-xs underline">
            Retry
          </button>
        </div>
      )}

      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white">
          <h3 className="font-bold text-lg">Payout History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[700px]">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Date
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Recipient
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Amount
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Channel
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Status
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="p-6">
                      <div className="h-8 bg-slate-100 rounded-lg animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : payouts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-400 text-sm">
                    No payout records found.
                  </td>
                </tr>
              ) : (
                payouts.map((payout, i) => {
                  const recipientName = payout.user
                    ? [payout.user.firstName, payout.user.lastName].filter(Boolean).join(" ") ||
                      payout.user.email
                    : "—";
                  return (
                    <tr key={payout.id || i} className="hover:bg-slate-50/50 transition-colors">
                      <td className="p-6 text-xs text-slate-500 font-medium">
                        {payout.createdAt
                          ? new Date(payout.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "—"}
                      </td>
                      <td className="p-6 text-sm font-bold text-slate-900">{recipientName}</td>
                      <td className="p-6 text-sm font-medium text-slate-600">
                        ${((payout.amount || 0) / 100).toFixed(2)}
                      </td>
                      <td className="p-6 text-sm font-medium text-slate-500">
                        {payout.channel || "—"}
                      </td>
                      <td className="p-6">
                        <span className={cn("text-sm font-black", getStatusColor(payout.status))}>
                          {payout.status || "PENDING"}
                        </span>
                      </td>
                      <td className="p-6">
                        {payout.status === "PENDING" && (
                          <button
                            onClick={() => handleRelease(payout.id)}
                            disabled={actionLoading === payout.id}
                            className="text-primary font-bold text-xs hover:underline flex items-center gap-1 disabled:opacity-50"
                          >
                            {actionLoading === payout.id ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              "Release Funds"
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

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
    </div>
  );
};

export default PaymentsView;
