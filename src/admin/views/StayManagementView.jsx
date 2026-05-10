"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import {
  ShieldCheck, X, ChevronRight, Search, CheckCircle2, Eye,
  FileCheck, Hotel, Bed, Activity, FileText, ListChecks, Map,
  Loader2, AlertCircle, RefreshCw
} from "lucide-react";
import { adminApi, api } from "@/admin/api";

const StayManagementView = ({ context, onOpenChat, onPreviewImage, onDownloadImage }) => {
  const [stays, setStays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedStay, setSelectedStay] = useState(null);
  const [activeTab, setActiveTab] = useState("All");
  const [kycStep, setKycStep] = useState(1);
  const [kycLoading, setKycLoading] = useState(false);
  const [kycDocs, setKycDocs] = useState([]);
  const [search, setSearch] = useState("");

  useEffect(() => { fetchStays(); }, []);

  const fetchStays = async () => {
    setLoading(true); setError("");
    try {
      const res = await adminApi.listUsers({ role: "STAY_PROVIDER", limit: 50 });
      const list = res?.data?.items ?? res?.data ?? [];
      setStays(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || "Failed to load stays.");
    } finally { setLoading(false); }
  };

  const handleOpenKyc = async (stay) => {
    setSelectedStay(stay); setKycStep(1); setKycDocs([]);
    try {
      const res = await api.get(`/admin/users/${stay.id}`);
      setKycDocs(res?.data?.kycDocuments ?? []);
    } catch { /* non-fatal */ }
  };

  const handleKycDecision = async (status) => {
    if (!selectedStay) return;
    setKycLoading(true);
    try {
      await adminApi.approveKyc("stay", selectedStay.id, "government_id", status);
      fetchStays();
      setSelectedStay(null);
    } catch (err) {
      alert(err.message || "KYC action failed.");
    } finally { setKycLoading(false); }
  };

  const getKycStatus = (stay) => {
    const status = stay.stayProviderProfile?.verificationStatus ?? stay.kycStatus;
    if (status === "VERIFIED") return "Verified";
    if (status === "REJECTED") return "Rejected";
    if (status === "PENDING" || status === "UNDER_REVIEW") return "In Review";
    return "Pending";
  };

  const filteredStays = stays.filter(s => {
    if (context && s.country !== context.country) return false;
    if (activeTab === "Pending") return getKycStatus(s) === "In Review" || getKycStatus(s) === "Pending";
    if (activeTab === "Active") return s.status === "ACTIVE";
    if (search) {
      const name = (s.stayProviderProfile?.propertyName ?? s.firstName ?? "").toLowerCase();
      return name.includes(search.toLowerCase());
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex bg-warm p-1 rounded-xl">
          {["All", "Pending", "Active"].map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={cn("px-6 py-2 text-xs font-bold rounded-lg transition-all",
                activeTab === tab ? "bg-white shadow-sm text-primary" : "text-slate-500 hover:text-slate-900"
              )}>
              {tab === "All" ? "All Accommodations" : tab}
            </button>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full md:w-auto">
          <h4 className="text-earth font-black text-xs mr-4">{context ? `${context.country} Regional Feed` : "Global Marketplace"}</h4>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by property name..."
              className="pl-10 pr-4 py-2 bg-warm border-none rounded-xl text-xs font-medium focus:ring-2 focus:ring-primary/20 w-full sm:w-64" />
          </div>
          <button onClick={fetchStays} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"><RefreshCw size={16} /></button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchStays} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      <div className="glass-card rounded-3xl overflow-hidden border-none shadow-xl shadow-slate-200/40 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Stay Information</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Type</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">KYC Status</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Status</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i}><td colSpan={5} className="p-6"><div className="h-8 bg-slate-100 rounded-lg animate-pulse" /></td></tr>
                ))
              ) : filteredStays.length === 0 ? (
                <tr><td colSpan={5} className="p-12 text-center text-slate-400 text-sm">No stays found.</td></tr>
              ) : (
                filteredStays.map((stay, i) => {
                  const profile = stay.stayProviderProfile;
                  const name = profile?.propertyName ?? [stay.firstName, stay.lastName].filter(Boolean).join(" ") ?? stay.email;
                  const kycStatus = getKycStatus(stay);
                  const userStatus = stay.status ?? "ACTIVE";
                  return (
                    <tr key={stay.id || i} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="p-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-warm rounded-2xl flex items-center justify-center text-primary rotate-3 group-hover:rotate-0 transition-transform shadow-lg shadow-primary/5">
                            <Hotel size={24} />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-earth">{name}</p>
                            <p className="text-[10px] text-slate-400 flex items-center gap-1 font-medium mt-0.5">
                              <Map size={10} /> {profile?.address ?? stay.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-6">
                        <span className="text-xs font-bold text-slate-700">{profile?.propertyType ?? "—"}</span>
                      </td>
                      <td className="p-6">
                        <div className="flex items-center gap-2">
                          <span className={cn("w-1.5 h-1.5 rounded-full",
                            kycStatus === "Verified" ? "bg-success" : kycStatus === "In Review" ? "bg-brand" : "bg-alert"
                          )} />
                          <span className="text-xs font-bold text-slate-700">{kycStatus}</span>
                        </div>
                      </td>
                      <td className="p-6">
                        <span className={cn("px-3 py-1 rounded-full text-[10px] font-bold tracking-wider",
                          userStatus === "ACTIVE" ? "bg-success/10 text-success" :
                          userStatus === "SUSPENDED" ? "bg-amber-100 text-amber-600" : "bg-alert/10 text-alert"
                        )}>
                          {userStatus}
                        </span>
                      </td>
                      <td className="p-6">
                        <button onClick={() => handleOpenKyc(stay)}
                          className={cn("transition-all",
                            kycStatus === "In Review" || kycStatus === "Pending"
                              ? "px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90"
                              : "p-2 hover:bg-white rounded-lg shadow-sm border border-transparent hover:border-slate-100 text-slate-400 hover:text-primary"
                          )}>
                          {kycStatus === "In Review" || kycStatus === "Pending" ? "Review" : <Eye size={18} />}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {selectedStay && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:p-12">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedStay(null)} className="absolute inset-0 bg-earth/40 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }} className="relative max-w-5xl w-full bg-white rounded-[24px] sm:rounded-[40px] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
              <div className="p-4 sm:p-8 border-b border-slate-100 flex justify-between items-center bg-warm">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-brand rounded-2xl flex items-center justify-center text-white shadow-xl shadow-brand/20"><ShieldCheck size={32} /></div>
                  <div>
                    <h3 className="text-xl font-black text-earth tracking-tight">Stay Integrity Check</h3>
                    <p className="text-sm text-slate-400 font-medium">Verifying {selectedStay.stayProviderProfile?.propertyName ?? selectedStay.firstName}</p>
                  </div>
                </div>
                <button onClick={() => setSelectedStay(null)} className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-400"><X size={20} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-10 space-y-8">
                <div className="flex justify-between relative overflow-x-auto px-4 sm:px-10 py-4">
                  <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-100 -translate-y-1/2 z-0" />
                  {[{ label: "Documents", icon: FileCheck }, { label: "Health & Safety", icon: Activity }, { label: "Property Details", icon: Bed }, { label: "Final Approval", icon: CheckCircle2 }].map((step, i) => (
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

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                  <div className="lg:col-span-2">
                    <div className="bg-warm/50 rounded-[32px] p-8 border border-earth/5 min-h-[300px]">
                      {kycStep === 1 && (
                        <div className="space-y-6">
                          <h4 className="font-bold flex items-center gap-2 text-earth"><FileText size={18} /> KYC Documents</h4>
                          {kycDocs.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              {kycDocs.map((doc, di) => (
                                <div key={di} className="space-y-3">
                                  <div className="aspect-[4/3] bg-slate-200 rounded-3xl overflow-hidden relative group shadow-xl cursor-pointer">
                                    <img src={doc.documentUrl} className="w-full h-full object-cover" alt={doc.documentType} />
                                    <div className="absolute inset-0 bg-earth/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button onClick={() => onPreviewImage?.(doc.documentUrl, doc.documentType)} className="text-white"><Eye size={32} /></button>
                                    </div>
                                  </div>
                                  <p className="text-[10px] font-bold text-center text-slate-400 uppercase">{doc.documentType?.replace(/_/g, " ")}</p>
                                  <p className={cn("text-[10px] font-black text-center uppercase", doc.status === "VERIFIED" ? "text-success" : doc.status === "REJECTED" ? "text-alert" : "text-brand")}>{doc.status}</p>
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
                          <h4 className="font-bold flex items-center gap-2 text-earth"><Activity size={18} /> Provider Profile</h4>
                          <div className="space-y-3">
                            {[
                              ["Property Name", selectedStay.stayProviderProfile?.propertyName],
                              ["Property Type", selectedStay.stayProviderProfile?.propertyType],
                              ["Address", selectedStay.stayProviderProfile?.address],
                              ["Email", selectedStay.email],
                              ["Phone", selectedStay.phone],
                            ].map(([label, value]) => (
                              <div key={label} className="flex justify-between items-center p-4 bg-white rounded-2xl border border-slate-100">
                                <span className="text-xs font-bold text-slate-600">{label}</span>
                                <span className="text-xs font-black text-earth">{value ?? "—"}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {kycStep === 3 && (
                        <div className="space-y-6">
                          <h4 className="font-bold flex items-center gap-2 text-earth"><ListChecks size={18} /> Property Details</h4>
                          <div className="space-y-3">
                            {[
                              ["Description", selectedStay.stayProviderProfile?.description],
                              ["Latitude", selectedStay.stayProviderProfile?.latitude],
                              ["Longitude", selectedStay.stayProviderProfile?.longitude],
                              ["Verification Status", selectedStay.stayProviderProfile?.verificationStatus],
                            ].map(([label, value]) => (
                              <div key={label} className="flex justify-between items-start p-4 bg-white rounded-2xl border border-slate-100">
                                <span className="text-xs font-bold text-slate-600">{label}</span>
                                <span className="text-xs font-black text-earth text-right max-w-[60%]">{value ?? "—"}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {kycStep >= 4 && (
                        <div className="flex flex-col items-center justify-center min-h-[200px] text-center space-y-6">
                          <div className="w-24 h-24 bg-success/10 text-success rounded-full flex items-center justify-center animate-bounce"><CheckCircle2 size={48} /></div>
                          <div>
                            <h4 className="text-2xl font-black text-earth tracking-tight">Ready for Decision</h4>
                            <p className="text-sm text-slate-400 max-w-sm font-medium mt-2">Use the buttons below to approve or decline this stay provider.</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-8">
                    <div className="bg-slate-50 rounded-[32px] p-8 border border-slate-100 space-y-6">
                      <div>
                        <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Legal Actions</h5>
                        <div className="space-y-3">
                          <button onClick={() => onOpenChat?.(selectedStay.stayProviderProfile?.propertyName ?? selectedStay.firstName)}
                            className="w-full bg-white text-earth py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-slate-200 hover:bg-slate-50">
                            View Chat History
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-8 bg-warm border-t border-slate-100 flex flex-col sm:flex-row gap-3 sm:gap-4">
                {kycStep < 4 ? (
                  <>
                    <button onClick={() => setKycStep(p => Math.max(1, p - 1))} className="px-8 py-4 rounded-2xl font-bold bg-white border border-slate-200 text-slate-400 hover:text-earth transition-all">Previous</button>
                    <button onClick={() => setKycStep(p => p + 1)} className="flex-1 bg-primary text-white py-4 rounded-2xl font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2">Continue Check <ChevronRight size={18} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => handleKycDecision("REJECTED")} disabled={kycLoading} className="flex-1 bg-white border border-alert text-alert py-4 rounded-2xl font-bold hover:bg-alert/5 transition-all disabled:opacity-60">
                      {kycLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Decline Application"}
                    </button>
                    <button onClick={() => handleKycDecision("VERIFIED")} disabled={kycLoading} className="flex-1 bg-primary text-white py-4 rounded-2xl font-bold shadow-xl shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-60 flex items-center justify-center gap-2">
                      {kycLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : <><CheckCircle2 size={18} /> Approve & Go Live</>}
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

export default StayManagementView;
