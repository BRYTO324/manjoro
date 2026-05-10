"use client";
import { useState, useEffect } from "react";
import { cn } from "@/admin/utils";
import { Eye, Activity, MapPin, Loader2, AlertCircle } from "lucide-react";
import { adminApi } from "@/admin/api";

const DisputeManagementView = () => {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedCase, setSelectedCase] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [resolveLoading, setResolveLoading] = useState(false);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    fetchDisputes();
  }, []);

  const fetchDisputes = async () => {
    setLoading(true);
    setError("");
    try {
      // Disputes come via admin dashboard or a dedicated endpoint
      const res = await adminApi.getDashboard();
      const data = res?.data;
      setDisputes(data?.recentDisputes || data?.disputes || []);
    } catch (err) {
      setError(err.message || "Failed to load disputes.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCase = async (dispute) => {
    setSelectedCase(dispute);
    setEvidence(null);
    setNotes("");
    if (dispute?.id) {
      setEvidenceLoading(true);
      try {
        const res = await adminApi.getDisputeEvidence(dispute.id);
        setEvidence(res?.data || null);
      } catch {
        // non-fatal — evidence may not exist yet
      } finally {
        setEvidenceLoading(false);
      }
    }
  };

  const handleResolve = async (resolution) => {
    if (!selectedCase?.id) return;
    if (!notes.trim()) {
      alert("Please add resolution notes before resolving.");
      return;
    }
    setResolveLoading(true);
    try {
      await adminApi.resolveDispute(selectedCase.id, resolution, notes);
      fetchDisputes();
      setSelectedCase(null);
    } catch (err) {
      alert(err.message || "Failed to resolve dispute.");
    } finally {
      setResolveLoading(false);
    }
  };

  const displayDisputes = disputes.length > 0 ? disputes : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 lg:h-[calc(100vh-200px)]">
      {/* Case list */}
      <div className="glass-card rounded-3xl overflow-hidden flex flex-col border-none shadow-xl shadow-slate-200/40 bg-white">
        <div className="p-6 border-b border-slate-100 bg-white flex justify-between items-center">
          <div>
            <h3 className="font-bold text-lg text-earth">Evidence Vault</h3>
            <p className="text-xs text-slate-400 mt-1">Review traveler/partner proof</p>
          </div>
          <span className="bg-coral/10 text-coral text-[10px] font-black px-2 py-1 rounded">
            {disputes.filter((d) => d.status === "OPEN").length || displayDisputes.length} QUEUED
          </span>
        </div>

        {error && (
          <div className="mx-4 mt-4 flex items-center gap-2 bg-red-50 text-red-600 text-xs font-medium px-3 py-2 rounded-xl">
            <AlertCircle size={14} /> {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-warm/20">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-24 bg-white rounded-[24px] animate-pulse" />
            ))
          ) : (
            displayDisputes.map((dispute, i) => {
              const traveler = dispute.travelerName || dispute.traveler?.firstName || "Traveler";
              const provider = dispute.providerName || dispute.provider?.firstName || "Provider";
              const isSelected = selectedCase?.id === dispute.id;
              return (
                <div
                  key={dispute.id || i}
                  onClick={() => handleSelectCase(dispute)}
                  className={cn(
                    "p-5 rounded-[24px] border transition-all cursor-pointer bg-white group",
                    isSelected
                      ? "border-primary shadow-2xl shadow-primary/5 scale-[1.02]"
                      : "border-earth/5 hover:border-slate-200"
                  )}
                >
                  <div className="flex justify-between items-start mb-3">
                    <span className="text-[10px] font-black text-primary px-3 py-1 bg-warm rounded-lg tracking-widest">
                      {typeof dispute.id === "string" && dispute.id.startsWith("DP-")
                        ? dispute.id
                        : `#${dispute.id?.substring(0, 6)}`}
                    </span>
                    <span className={cn(
                      "text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded",
                      dispute.status === "OPEN" ? "bg-coral text-white" : "bg-earth/10 text-earth"
                    )}>
                      {dispute.status?.replace("_", " ") || "OPEN"}
                    </span>
                  </div>
                  <h4 className="text-sm font-black text-earth leading-tight">
                    {traveler} <span className="text-slate-300 font-medium mx-1">vs</span> {provider}
                  </h4>
                  <p className="text-xs text-slate-500 mt-3 line-clamp-2 leading-relaxed italic">
                    "{dispute.lastMessage || dispute.reason || "No message"}"
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Detail panel */}
      <div className="lg:col-span-2 glass-card rounded-3xl overflow-hidden flex flex-col border-none shadow-xl shadow-slate-200/40 bg-white relative">
        {selectedCase ? (
          <>
            <div className="p-8 border-b border-slate-100 flex flex-col sm:flex-row gap-2 justify-between items-center bg-white sticky top-0 z-10 shadow-sm shadow-slate-500/5">
              <div className="flex items-center gap-5">
                <div className="w-14 h-14 rounded-2xl bg-warm flex flex-shrink-0 items-center justify-center font-black text-earth border-2 border-white shadow-xl">
                  {(selectedCase.travelerName || "T")[0].toUpperCase()}
                </div>
                <div>
                  <h4 className="text-lg font-black text-earth tracking-tight">
                    Adjudication: {selectedCase.travelerName || "Traveler"}
                  </h4>
                  <p className="text-xs text-slate-400 font-medium flex items-center gap-2">
                    <Activity size={14} className="text-coral" /> Active Mediation Thread
                  </p>
                </div>
              </div>
              <div className="flex gap-2 w-full md:w-auto md:flex-row">
                <button
                  onClick={() => handleResolve("RESOLVED_TRAVELER")}
                  disabled={resolveLoading}
                  className="w-full md:w-auto bg-coral text-white px-4 sm:px-6 py-2 sm:py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-coral/90 shadow-xl shadow-coral/20 disabled:opacity-60 flex items-center gap-2"
                >
                  {resolveLoading ? <Loader2 size={14} className="animate-spin" /> : "Full Refund"}
                </button>
                <button
                  onClick={() => handleResolve("RESOLVED_PROVIDER")}
                  disabled={resolveLoading}
                  className="w-full md:w-auto bg-earth text-white px-4 sm:px-6 py-2 sm:py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-earth/90 shadow-xl shadow-earth/20 disabled:opacity-60 flex items-center gap-2"
                >
                  {resolveLoading ? <Loader2 size={14} className="animate-spin" /> : "Rule for Partner"}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-10 space-y-6 sm:space-y-8 bg-warm/10">
              {/* Dispute reason */}
              <div className="flex gap-4">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black flex-none">
                  {(selectedCase.travelerName || "T")[0].toUpperCase()}
                </div>
                <div className="bg-white p-6 rounded-3xl rounded-tl-none shadow-xl border border-earth/5 max-w-[85%]">
                  <p className="text-[10px] text-primary font-black mb-2 uppercase tracking-widest">
                    Traveler: {selectedCase.travelerName || "—"}
                  </p>
                  <p className="text-sm text-earth leading-relaxed font-medium">
                    {selectedCase.reason || selectedCase.lastMessage || "No dispute reason provided."}
                  </p>
                  {/* Evidence */}
                  {evidenceLoading && (
                    <div className="mt-4 flex items-center gap-2 text-slate-400 text-xs">
                      <Loader2 size={14} className="animate-spin" /> Loading evidence...
                    </div>
                  )}
                  {evidence?.files?.length > 0 && (
                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {evidence.files.map((file, fi) => (
                        <div key={fi} className="aspect-square bg-slate-200 rounded-2xl overflow-hidden relative group cursor-pointer">
                          <div className="absolute inset-0 bg-earth/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <Eye size={20} className="text-white" />
                          </div>
                          <img src={file.url} className="w-full h-full object-cover" alt="Evidence" />
                        </div>
                      ))}
                    </div>
                  )}
                  <span className="text-[9px] font-bold text-slate-300 mt-4 block tracking-widest uppercase">
                    {selectedCase.createdAt
                      ? new Date(selectedCase.createdAt).toLocaleString()
                      : "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* Resolution notes input */}
            <div className="p-4 sm:p-8 border-t border-slate-100 bg-white">
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-center bg-warm/50 p-2 sm:p-3 rounded-2xl border border-earth/5">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add resolution notes before ruling..."
                  className="flex-1 bg-transparent border-none focus:ring-0 text-sm px-4 font-medium"
                />
                <button
                  onClick={() => handleResolve("CLOSED")}
                  disabled={resolveLoading || !notes.trim()}
                  className="bg-earth text-white px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-earth/90 transition-all shadow-xl shadow-earth/20 w-full sm:w-auto disabled:opacity-50"
                >
                  Close Case
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-20 opacity-30">
            <Activity size={64} className="mb-4 text-slate-300" />
            <h4 className="text-xl font-bold text-slate-400">No Case Selected</h4>
            <p className="text-sm text-slate-400 mt-2">
              Select a dispute from the list to begin adjudication
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default DisputeManagementView;
