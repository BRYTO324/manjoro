"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import {
  X, ChevronRight, CheckCircle2, Eye, Globe, Shield,
  UserCheck, FileCheck, MessageSquare, Loader2, AlertCircle, RefreshCw
} from "lucide-react";
import { adminApi, api } from "@/admin/api";

const GuideManagementView = ({ context, onOpenChat }) => {
  const [guides, setGuides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedGuide, setSelectedGuide] = useState(null);
  const [kycStep, setKycStep] = useState(1);
  const [kycLoading, setKycLoading] = useState(false);
  const [kycDocs, setKycDocs] = useState([]);
  const [activeTab, setActiveTab] = useState("All");

  useEffect(() => { fetchGuides(); }, []);

  const fetchGuides = async () => {
    setLoading(true); setError("");
    try {
      const res = await adminApi.listUsers({ role: "GUIDE", limit: 50 });
      const list = res?.data?.items ?? res?.data ?? [];
      setGuides(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || "Failed to load guides.");
    } finally { setLoading(false); }
  };

  const handleOpenKyc = async (guide) => {
    setSelectedGuide(guide); setKycStep(1); setKycDocs([]);
    try {
      const res = await api.get(`/admin/users/${guide.id}`);
      setKycDocs(res?.data?.kycDocuments ?? []);
    } catch { /* non-fatal */ }
  };

  const handleKycDecision = async (status) => {
    if (!selectedGuide) return;
    setKycLoading(true);
    try {
      await adminApi.approveKyc("guide", selectedGuide.id, "government_id", status);
      fetchGuides();
      setSelectedGuide(null);
    } catch (err) {
      alert(err.message || "KYC action failed.");
    } finally { setKycLoading(false); }
  };

  const getKycStatus = (guide) => {
    const status = guide.guideProfile?.verificationStatus ?? guide.kycStatus;
    if (status === "VERIFIED") return "Verified";
    if (status === "REJECTED") return "Rejected";
    if (status === "PENDING" || status === "UNDER_REVIEW") return "In Review";
    return "Pending";
  };

  const filteredGuides = guides.filter(g => {
    if (context && (g.country || g.guideProfile?.country) !== context.country) return false;
    if (activeTab === "Pending") return getKycStatus(g) === "In Review" || getKycStatus(g) === "Pending";
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <h3 className="font-bold text-lg">{context ? `${context.country} - Guide Management` : "Guide Management"}</h3>
          <p className="text-xs text-slate-400 mt-1">{loading ? "Loading..." : `${filteredGuides.length} guide${filteredGuides.length !== 1 ? "s" : ""}`}</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="flex bg-warm p-1 rounded-xl overflow-x-auto flex-1 sm:flex-none">
            {["All", "Pending"].map((tab) => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={cn("px-4 py-2 text-xs font-bold rounded-lg transition-all",
                  activeTab === tab ? "bg-white shadow-sm text-primary" : "text-slate-400 hover:text-slate-600"
                )}>
                {tab}
              </button>
            ))}
          </div>
          <button onClick={fetchGuides} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"><RefreshCw size={16} /></button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchGuides} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 bg-white rounded-2xl animate-pulse shadow-sm" />
          ))
        ) : filteredGuides.length === 0 ? (
          <div className="text-center text-slate-400 text-sm py-12 bg-white rounded-2xl">No guides found.</div>
        ) : (
          filteredGuides.map((guide, i) => {
            const name = [guide.firstName, guide.lastName].filter(Boolean).join(" ") || guide.email;
            const kycStatus = getKycStatus(guide);
            const userStatus = guide.status ?? "ACTIVE";
            return (
              <motion.div key={guide.id || i} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
                className="glass-card p-4 sm:p-5 rounded-2xl bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary font-bold text-lg">
                    {name[0]?.toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">{name}</h4>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-slate-500 font-medium">{guide.guideProfile ? "Guide" : "User"}</span>
                      <span className="w-1 h-1 rounded-full bg-slate-300" />
                      <span className="text-xs text-slate-500 font-medium">{guide.email}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4 sm:gap-8 flex-wrap">
                  <div className="text-center">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">KYC</p>
                    <div className="flex items-center gap-1.5 justify-center">
                      <div className={cn("w-1.5 h-1.5 rounded-full",
                        kycStatus === "Verified" ? "bg-success" : kycStatus === "Rejected" ? "bg-coral" : "bg-brand"
                      )} />
                      <span className="text-[10px] font-bold text-slate-700">{kycStatus}</span>
                    </div>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">Status</p>
                    <span className={cn("px-3 py-1 rounded-full text-[11px] font-bold",
                      userStatus === "ACTIVE" ? "bg-success/10 text-success" :
                      userStatus === "SUSPENDED" ? "bg-amber-100 text-amber-600" : "bg-alert/10 text-alert"
                    )}>
                      {userStatus}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleOpenKyc(guide)} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-primary transition-colors">
                      <Eye size={18} />
                    </button>
                    {(kycStatus === "In Review" || kycStatus === "Pending") && (
                      <button onClick={() => handleOpenKyc(guide)} className="px-4 py-2 rounded-xl text-sm font-bold bg-primary text-white hover:bg-primary/90 transition-all">
                        Review
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <AnimatePresence>
        {selectedGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:p-12">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedGuide(null)} className="absolute inset-0 bg-earth/40 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative max-w-2xl w-full bg-white rounded-[24px] sm:rounded-[40px] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
              <div className="p-4 sm:p-8 border-b border-slate-100 flex justify-between items-center bg-warm">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-earth text-white rounded-2xl flex items-center justify-center text-xl font-black"><Shield size={24} /></div>
                  <div>
                    <h3 className="text-xl font-bold text-earth">KYC Review</h3>
                    <p className="text-sm text-slate-400">Verifying {[selectedGuide.firstName, selectedGuide.lastName].filter(Boolean).join(" ")}</p>
                  </div>
                </div>
                <button onClick={() => setSelectedGuide(null)} className="p-2 hover:bg-slate-200 rounded-full"><X size={20} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-10 space-y-8">
                <div className="flex justify-end -mb-6">
                  <button onClick={() => onOpenChat?.([selectedGuide.firstName, selectedGuide.lastName].filter(Boolean).join(" "))}
                    className="flex items-center gap-2 bg-warm hover:bg-slate-100 text-earth px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all">
                    <MessageSquare size={14} /> View Chat History
                  </button>
                </div>

                <div className="flex justify-between relative overflow-x-auto px-4 sm:px-10 py-4">
                  <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-100 -translate-y-1/2 z-0" />
                  {[{ label: "Documents", icon: FileCheck }, { label: "Database Check", icon: Globe }, { label: "Final Audit", icon: CheckCircle2 }].map((step, i) => (
                    <div key={i} className="relative z-10 flex flex-col items-center">
                      <div className={cn("w-10 h-10 rounded-full flex items-center justify-center transition-all duration-500",
                        kycStep > i + 1 ? "bg-success text-white" : kycStep === i + 1 ? "bg-earth text-white scale-125 shadow-lg shadow-earth/20" : "bg-white border-2 border-slate-100 text-slate-300"
                      )}>
                        {kycStep > i + 1 ? <CheckCircle2 size={20} /> : <step.icon size={20} />}
                      </div>
                      <span className={cn("text-[10px] font-bold mt-2 uppercase tracking-widest", kycStep === i + 1 ? "text-earth" : "text-slate-400")}>{step.label}</span>
                    </div>
                  ))}
                </div>

                <div className="bg-warm/50 rounded-[32px] p-8 border border-earth/5">
                  {kycStep === 1 && (
                    <div className="space-y-6">
                      <h4 className="font-bold flex items-center gap-2 text-earth"><FileCheck size={18} /> KYC Documents</h4>
                      {kycDocs.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {kycDocs.map((doc, di) => (
                            <div key={di} className="group relative aspect-video bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 cursor-pointer shadow-sm">
                              <img src={doc.documentUrl} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all" alt={doc.documentType} />
                              <div className="absolute bottom-0 left-0 right-0 p-3 bg-white/90 backdrop-blur-sm border-t border-slate-100">
                                <p className="text-[10px] font-bold uppercase truncate text-earth">{doc.documentType?.replace(/_/g, " ")}</p>
                                <div className="flex items-center gap-1 mt-1">
                                  <span className={cn("w-1.5 h-1.5 rounded-full", doc.status === "VERIFIED" ? "bg-success" : doc.status === "REJECTED" ? "bg-alert" : "bg-brand")} />
                                  <span className={cn("text-[8px] font-bold uppercase", doc.status === "VERIFIED" ? "text-success" : doc.status === "REJECTED" ? "text-alert" : "text-brand")}>{doc.status}</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-slate-400 text-sm">No KYC documents uploaded yet.</div>
                      )}
                    </div>
                  )}
                  {kycStep === 2 && (
                    <div className="space-y-6">
                      <h4 className="font-bold flex items-center gap-2 text-earth"><Globe size={18} /> Guide Profile</h4>
                      <div className="space-y-3">
                        {[
                          ["Bio", selectedGuide.guideProfile?.bio],
                          ["Languages", selectedGuide.guideProfile?.languages?.join(", ")],
                          ["Specializations", selectedGuide.guideProfile?.specializations?.join(", ")],
                          ["Verification Status", selectedGuide.guideProfile?.verificationStatus],
                        ].map(([label, value]) => (
                          <div key={label} className="flex justify-between items-start p-4 bg-white rounded-2xl border border-slate-100">
                            <span className="text-xs font-bold text-slate-600">{label}</span>
                            <span className="text-xs font-black text-earth text-right max-w-[60%]">{value ?? "—"}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {kycStep >= 3 && (
                    <div className="text-center py-10 space-y-6">
                      <div className="w-20 h-20 bg-success/10 text-success rounded-full flex items-center justify-center mx-auto"><UserCheck size={40} /></div>
                      <div>
                        <h4 className="text-xl font-bold text-earth">Ready for Decision</h4>
                        <p className="text-sm text-slate-500 mt-2 max-w-sm mx-auto">Use the buttons below to approve or decline this guide's verification.</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-8 bg-warm border-t border-slate-100 flex flex-col sm:flex-row gap-3 sm:gap-4">
                {kycStep < 3 ? (
                  <>
                    <button onClick={() => setKycStep(p => Math.max(1, p - 1))} className="px-8 py-4 rounded-2xl font-bold bg-white border border-slate-200 text-slate-400 hover:text-earth transition-all">Back</button>
                    <button onClick={() => setKycStep(p => p + 1)} className="flex-1 bg-primary text-white py-4 rounded-2xl font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2">Next Stage <ChevronRight size={18} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => handleKycDecision("REJECTED")} disabled={kycLoading} className="flex-1 bg-white border border-alert text-alert py-4 rounded-2xl font-bold hover:bg-alert/5 transition-all disabled:opacity-60">
                      {kycLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Decline & Blacklist"}
                    </button>
                    <button onClick={() => handleKycDecision("VERIFIED")} disabled={kycLoading} className="flex-1 bg-primary text-white py-4 rounded-2xl font-bold hover:bg-primary/90 transition-all disabled:opacity-60">
                      {kycLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Confirm Approval"}
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default GuideManagementView;
