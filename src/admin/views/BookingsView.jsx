"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import { X, Eye, Loader2, AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { bookingsApi } from "@/admin/api";

const BookingsView = () => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 20;

  useEffect(() => {
    fetchBookings();
  }, [page]);

  const fetchBookings = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await bookingsApi.list({ page, limit: PAGE_SIZE });
      // response shape: { success, data: { items, total } }
      const list = res?.data?.items ?? res?.data ?? [];
      setBookings(Array.isArray(list) ? list : []);
      setTotal(res?.data?.total ?? 0);
    } catch (err) {
      setError(err.message || "Failed to load bookings.");
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const getStatusColor = (status) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE":
      case "CONFIRMED":
        return "bg-brand/10 text-brand";
      case "COMPLETED":
        return "bg-success/10 text-success";
      case "CANCELLED":
      case "CANCELED":
        return "bg-coral/10 text-coral";
      default:
        return "bg-slate-100 text-slate-500";
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchBookings} className="ml-auto text-xs underline">
            Retry
          </button>
        </div>
      )}

      <div className="glass-card rounded-3xl overflow-hidden border-none shadow-xl shadow-slate-200/40 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Booking ID
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  User
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Type
                </th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Amount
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
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-400 text-sm">
                    No bookings found.
                  </td>
                </tr>
              ) : (
                bookings.map((booking, i) => {
                  const userName = booking.user
                    ? [booking.user.firstName, booking.user.lastName].filter(Boolean).join(" ") ||
                      booking.user.email
                    : "—";
                  const bookingType = booking.type || "BUNDLE";
                  const amount = booking.totalAmount || booking.amount || 0;
                  const status = booking.status || "PENDING";

                  return (
                    <tr key={booking.id || i} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="p-6">
                        <span className="font-mono text-xs font-bold text-slate-400">
                          #{booking.id?.substring(0, 8) || `BK-${i}`}
                        </span>
                      </td>
                      <td className="p-6">
                        <span className="text-sm font-bold text-slate-900">{userName}</span>
                      </td>
                      <td className="p-6">
                        <span className="bg-slate-100 text-slate-600 text-[10px] px-2 py-0.5 rounded-md font-bold uppercase">
                          {bookingType}
                        </span>
                      </td>
                      <td className="p-6">
                        <span className="text-sm font-black text-primary">
                          ${(amount / 100).toFixed(2)}
                        </span>
                      </td>
                      <td className="p-6">
                        <span
                          className={cn(
                            "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                            getStatusColor(status)
                          )}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="p-6">
                        <button
                          onClick={() => setSelectedBooking(booking)}
                          className="p-2 hover:bg-white rounded-lg shadow-sm border border-transparent hover:border-slate-100 transition-all text-slate-400 hover:text-primary"
                        >
                          <Eye size={16} />
                        </button>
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
        {selectedBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:p-12">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedBooking(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative max-w-lg w-full bg-white rounded-[24px] sm:rounded-[32px] overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h3 className="text-lg font-bold">Booking Details</h3>
                  <p className="text-xs text-slate-400 font-mono">
                    #{selectedBooking.id?.substring(0, 8)}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedBooking(null)}
                  className="p-2 hover:bg-slate-200 rounded-full transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div className="grid grid-cols-2 gap-4 gap-y-6">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      Customer
                    </p>
                    <p className="text-sm font-bold">
                      {selectedBooking.user
                        ? [selectedBooking.user.firstName, selectedBooking.user.lastName]
                            .filter(Boolean)
                            .join(" ") || selectedBooking.user.email
                        : "—"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      Type
                    </p>
                    <p className="text-sm font-bold">{selectedBooking.type || "BUNDLE"}</p>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-2xl p-6 space-y-4">
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400 border-b border-slate-200 pb-2">
                    Price Breakdown
                  </p>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500 font-medium">Subtotal</span>
                      <span className="font-bold">
                        ${((selectedBooking.totalAmount || 0) / 100).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm pt-3 border-t border-slate-200 text-primary">
                      <span className="font-bold uppercase tracking-wider text-xs">
                        Total Amount
                      </span>
                      <span className="font-black text-lg">
                        ${((selectedBooking.totalAmount || 0) / 100).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-8 bg-slate-50 border-t border-slate-100 flex gap-3">
                <button
                  onClick={() => setSelectedBooking(null)}
                  className="flex-1 bg-white border border-slate-200 py-3 rounded-xl text-xs font-bold hover:bg-slate-100 transition-all"
                >
                  Close View
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default BookingsView;
