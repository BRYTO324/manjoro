"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import { X, ChevronRight, Clock, Map, Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { adminApi, api } from "@/admin/api";

const TripManagementView = () => {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [activeTab, setActiveTab] = useState("All");
  const [actionLoading, setActionLoading] = useState(null);

  useEffect(() => { fetchTrips(); }, []);

  const fetchTrips = async () => {
    setLoading(true); setError("");
    try {
      // Experiences are the "trips" in the backend
      const res = await api.get("/experiences/experiences", { limit: 50 });
      const list = res?.data?.items ?? res?.data ?? [];
      setTrips(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || "Failed to load trips.");
    } finally { setLoading(false); }
  };

  const handleToggleVisibility = async (trip, visibility) => {
    setActionLoading(trip.id);
    try {
      await adminApi.toggleListing(trip.id, visibility);
      fetchTrips();
      setSelectedTrip(null);
    } catch (err) {
      alert(err.message || "Action failed.");
    } finally { setActionLoading(null); }
  };

  const filteredTrips = trips.filter(t => {
    if (activeTab === "Flagged") return t.status === "SUSPENDED" || t.status === "FLAGGED";
    if (activeTab === "Awaiting") return t.status === "PENDING";
    return true;
  });

  const getStatusColor = (status) => {
    if (status === "LIVE" || status === "ACTIVE") return "bg-success text-white";
    if (status === "SUSPENDED" || status === "FLAGGED") return "bg-alert text-white";
    if (status === "PENDING") return "bg-brand text-white";
    return "bg-slate-200 text-slate-600";
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex bg-warm p-1 rounded-xl">
          {["All", "Flagged", "Awaiting"].map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={cn("px-6 py-2 text-xs font-bold rounded-lg transition-all",
                activeTab === tab ? "bg-white shadow-sm text-primary" : "text-slate-500 hover:text-slate-900"
              )}>
              {tab === "All" ? "All Listings" : tab === "Awaiting" ? "Awaiting Review" : tab}
            </button>
          ))}
        </div>
        <button onClick={fetchTrips} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"><RefreshCw size={16} /></button>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchTrips} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-64 bg-white rounded-3xl animate-pulse shadow-sm" />
          ))}
        </div>
      ) : filteredTrips.length === 0 ? (
        <div className="text-center text-slate-400 text-sm py-16 bg-white rounded-3xl">No trips found.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredTrips.map((trip, i) => (
            <motion.div key={trip.id || i} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl overflow-hidden flex flex-col bg-white border-none shadow-xl shadow-slate-200/40">
              <div className="relative h-48 bg-slate-100">
                {trip.coverImage || trip.images?.[0] ? (
                  <img src={trip.coverImage ?? trip.images[0]} className="w-full h-full object-cover" alt={trip.title} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300"><Map size={48} /></div>
                )}
                <div className="absolute top-4 right-4">
                  <span className={cn("px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider", getStatusColor(trip.status))}>
                    {trip.status}
                  </span>
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h4 className="font-bold text-lg mb-1 text-earth truncate">{trip.title}</h4>
                <div className="flex items-center gap-2 text-slate-500 text-xs mb-4">
                  <span>By {trip.guide?.user ? `${trip.guide.user.firstName} ${trip.guide.user.lastName}` : "—"}</span>
                  <span>•</span>
                  <span className="font-bold text-brand">${((trip.basePrice ?? 0) / 100).toFixed(0)}</span>
                </div>
                <div className="flex gap-2 mt-auto">
                  <button onClick={() => setSelectedTrip(trip)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 text-slate-700 py-3 rounded-2xl text-xs font-bold transition-all border border-slate-100">
                    Review Details
                  </button>
                  {(trip.status === "SUSPENDED" || trip.status === "FLAGGED") && (
                    <button onClick={() => handleToggleVisibility(trip, "live")} disabled={actionLoading === trip.id}
                      className="flex-1 bg-success/10 text-success hover:bg-success/20 py-3 rounded-2xl text-xs font-bold transition-all disabled:opacity-50">
                      {actionLoading === trip.id ? <Loader2 size={14} className="animate-spin mx-auto" /> : "Restore"}
                    </button>
                  )}
                  {trip.status === "LIVE" && (
                    <button onClick={() => handleToggleVisibility(trip, "removed")} disabled={actionLoading === trip.id}
                      className="flex-1 bg-alert/10 text-alert hover:bg-alert/20 py-3 rounded-2xl text-xs font-bold transition-all disabled:opacity-50">
                      {actionLoading === trip.id ? <Loader2 size={14} className="animate-spin mx-auto" /> : "Remove"}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {selectedTrip && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:p-12">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedTrip(null)} className="absolute inset-0 bg-earth/40 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }} className="relative max-w-4xl w-full bg-white rounded-[24px] sm:rounded-[40px] overflow-hidden shadow-2xl flex flex-col lg:flex-row max-h-[90vh]">
              <div className="lg:w-1/2 relative bg-slate-100 min-h-[300px] lg:min-h-full">
                {selectedTrip.coverImage || selectedTrip.images?.[0] ? (
                  <img src={selectedTrip.coverImage ?? selectedTrip.images[0]} className="w-full h-full object-cover" alt={selectedTrip.title} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300"><Map size={64} /></div>
                )}
                <div className="absolute top-6 left-6">
                  <span className="px-4 py-2 bg-white/90 backdrop-blur-md text-earth font-black rounded-2xl shadow-xl text-sm italic">#{selectedTrip.id?.substring(0, 8)}</span>
                </div>
              </div>

              <div className="lg:w-1/2 flex flex-col h-full bg-white max-h-[60vh] lg:max-h-full overflow-hidden">
                <div className="p-8 border-b border-slate-50 flex justify-between items-start sticky top-0 bg-white z-10">
                  <div>
                    <h3 className="text-2xl font-black text-earth tracking-tight">{selectedTrip.title}</h3>
                    <p className="text-sm text-slate-400 font-medium mt-1">
                      By <span className="text-primary font-bold">
                        {selectedTrip.guide?.user ? `${selectedTrip.guide.user.firstName} ${selectedTrip.guide.user.lastName}` : "—"}
                      </span>
                    </p>
                  </div>
                  <button onClick={() => setSelectedTrip(null)} className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-400"><X size={20} /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-8 space-y-8">
                  <div className="flex flex-wrap gap-2">
                    {(selectedTrip.categories ?? selectedTrip.tags ?? []).map((tag) => (
                      <span key={tag} className="px-3 py-1 bg-slate-100 text-slate-500 rounded-lg text-[10px] font-bold uppercase tracking-widest">{tag}</span>
                    ))}
                  </div>
                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-earth flex items-center gap-2"><Map size={16} /> Overview</h4>
                    <p className="text-sm text-slate-600 leading-relaxed bg-warm/20 p-5 rounded-3xl border border-earth/5">{selectedTrip.description ?? "No description."}</p>
                  </div>
                  {selectedTrip.itinerary?.length > 0 && (
                    <div className="space-y-4">
                      <h4 className="text-sm font-bold text-earth flex items-center gap-2"><Clock size={16} /> Itinerary</h4>
                      <div className="space-y-3 pl-4 border-l-2 border-primary/20">
                        {selectedTrip.itinerary.map((item, i) => (
                          <div key={i} className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                            <p className="text-sm text-slate-600 font-medium">{typeof item === "string" ? item : item.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-4 sm:p-8 bg-warm/50 border-t border-slate-100 flex flex-col sm:flex-row gap-3 sm:gap-4 sticky bottom-0 bg-white">
                  <button onClick={() => handleToggleVisibility(selectedTrip, "removed")} disabled={actionLoading === selectedTrip.id}
                    className="flex-1 bg-white border border-alert/20 text-alert py-4 rounded-2xl font-bold hover:bg-alert/5 transition-all shadow-sm disabled:opacity-50">
                    {actionLoading === selectedTrip.id ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Remove Listing"}
                  </button>
                  <button onClick={() => handleToggleVisibility(selectedTrip, "live")} disabled={actionLoading === selectedTrip.id}
                    className="flex-1 bg-primary text-white py-4 rounded-2xl font-bold shadow-xl shadow-primary/20 hover:bg-primary/90 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                    {actionLoading === selectedTrip.id ? <Loader2 size={16} className="animate-spin mx-auto" /> : <><ChevronRight size={18} /> Approve & Deploy</>}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TripManagementView;
