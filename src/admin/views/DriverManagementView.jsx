"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import {
  ShieldCheck, X, ChevronRight, CheckCircle2, XCircle, Eye,
  Car, Shield, UserCog, FileCheck, Smartphone, MessageSquare,
  Loader2, AlertCircle, RefreshCw
} from "lucide-react";
import { adminApi, api } from "@/admin/api";

const DriverManagementView = ({ context, onOpenChat, onPreviewImage, onDownloadImage }) => {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [kycStep, setKycStep] = useState(1);
  const [kycLoading, setKycLoading] = useState(false);
  const [kycDocs, setKycDocs] = useState([]);

  useEffect(() => { fetchDrivers(); }, []);

  const fetchDrivers = async () => {
    setLoading(true); setError("");
    try {
      const res = await adminApi.listUsers({ role: "DRIVER", limit: 50 });
      const list = res?.data?.items ?? res?.data ?? [];
      setDrivers(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || "Failed to load drivers.");
    } finally { setLoading(false); }
  };

  const handleOpenKyc = async (driver) => {
    setSelectedDriver(driver); setKycStep(1); setKycDocs([]);
    try {
      const res = await api.get(`/admin/users/${driver.id}`);
      const docs = res?.data?.kycDocuments ?? [];
      setKycDocs(docs);
    } catch { /* non-fatal */ }
  };

  const handleKycDecision = async (status) => {
    if (!selectedDriver) return;
    setKycLoading(true);
    try {
      await adminApi.approveKyc("driver", selectedDriver.id, "government_id", status);
      fetchDrivers();
      setSelectedDriver(null);
    } catch (err) {
      alert(err.message || "KYC action failed.");
    } finally { setKycLoading(false); }
  };

  const handleSuspend = async (driver) => {
    try {
      await adminApi.actOnUser(driver.id, "suspend", "Suspended by admin");
      fetchDrivers();
    } catch (err) { alert(err.message || "Action failed."); }
  };

  const getKycStatus = (driver) => {
    const status = driver.driverProfile?.verificationStatus ?? driver.kycStatus;
    if (status === "VERIFIED") return "Verified";
    if (status === "REJECTED") return "Rejected";
    if (status === "PENDING" || status === "UNDER_REVIEW") return "In Review";
    return "Pending";
  };

  const filteredDrivers = context
    ? drivers.filter(d => (d.country || d.driverProfile?.homeCountry) === context.country)
    : drivers;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <h3 className="font-bold text-lg">{context ? `${context.country} - Ride Management` : "Ride Management"}</h3>
          <p className="text-xs text-slate-400 mt-1">
            {loading ? "Loading..." : `${filteredDrivers.length} driver${filteredDrivers.length !== 1 ? "s" : ""}`}
          </p>
        </div>
        <button onClick={fetchDrivers} className="bg-primary text-white px-6 py-3 rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-primary/90 shadow-lg shadow-primary/20 w-full sm:w-auto justify-center">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
          <AlertCircle size={18} className="shrink-0" /> {error}
          <button onClick={fetchDrivers} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      <div className="glass-card rounded-3xl overflow-hidden border-none shadow-xl shadow-slate-200/40 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Driver / Vehicle</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Contact</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">KYC Status</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Status</th>
                <th className="p-6 text-[10px] font-bold uppercase tracking-widest text-slate-400">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}><td colSpan={5} className="p-6"><div className="h-8 bg-slate-100 rounded-lg animate-pulse" /></td></tr>
                ))
              ) : filteredDrivers.length === 0 ? (
                <tr><td colSpan={5} className="p-12 text-center text-slate-400 text-sm">No drivers found.</td></tr>
              ) : (
                filteredDrivers.map((driver, i) => {
                  const name = [driver.firstName, driver.lastName].filter(Boolean).join(" ") || driver.email;
                  const profile = driver.driverProfile;
                  const vehicle = profile ? `${profile.vehicleMake ?? ""} ${profile.vehicleModel ?? ""}`.trim() : "—";
                  const kycStatus = getKycStatus(driver);
                  const userStatus = driver.status ?? "ACTIVE";
                  return (
                    <tr key={driver.id || i} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="p-6">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 min-w-10 min-h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold">
                            {name[0]?.toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">{name}</p>
                            <p className="text-[10px] text-slate-400 font-medium">{vehicle || "No vehicle"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-6">
                        <div className="flex flex-col">
                          <span className="text-xs font-medium text-slate-600">{driver.phone || "—"}</span>
                          <span className="text-[10px] font-mono text-slate-300 uppercase">{driver.id?.substring(0, 8)}</span>
                        </div>
                      </td>
                      <td className="p-6">
                        <div className="flex items-center gap-2">
                          <span className={cn("w-2 h-2 rounded-full",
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
                        <div className="flex gap-2">
                          <button onClick={() => handleOpenKyc(driver)}
                            className={cn("px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md",
                              kycStatus === "In Review" || kycStatus === "Pending"
                                ? "bg-primary text-white hover:bg-primary/90 shadow-primary/10"
                                : "p-2 hover:bg-white border border-transparent hover:border-slate-100 text-slate-400 hover:text-primary"
                            )}>
                            {kycStatus === "In Review" || kycStatus === "Pending" ? "Review" : <Eye size={18} />}
                          </button>
                          <button onClick={() => handleSuspend(driver)}
                            className="p-2 hover:bg-white rounded-lg border border-transparent hover:border-slate-100 text-slate-400 hover:text-alert transition-all">
                            <XCircle size={16} />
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
      </div>

      <AnimatePresence>
        {selectedDriver && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:p-12">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedDriver(null)} className="absolute inset-0 bg-earth/40 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative max-w-2xl w-full bg-white rounded-[24px] sm:rounded-[40px] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
              <div className="p-4 sm:p-8 border-b border-slate-100 flex justify-between items-center bg-warm">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-earth text-white rounded-2xl flex items-center justify-center text-xl font-black"><Shield size={24} /></div>
                  <div>
                    <h3 className="text-xl font-bold text-earth">KYC Review</h3>
                    <p className="text-sm text-slate-400">Verifying {[selectedDriver.firstName, selectedDriver.lastName].filter(Boolean).join(" ")}</p>
                  </div>
                </div>
                <button onClick={() => setSelectedDriver(null)} className="p-2 hover:bg-slate-200 rounded-full"><X size={20} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-10 space-y-8">
                <div className="flex justify-end -mb-6">
                  <button onClick={() => onOpenChat?.([selectedDriver.firstName, selectedDriver.lastName].filter(Boolean).join(" "))}
                    className="flex items-center gap-2 bg-warm hover:bg-slate-100 text-earth px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all">
                    <MessageSquare size={14} /> View Chat History
                  </button>
                </div>

                <div className="flex justify-between relative overflow-x-auto px-4 sm:px-10 py-4">
                  <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-100 -translate-y-1/2 z-0" />
                  {[{ label: "Identity", icon: UserCog }, { label: "Vehicle", icon: Car }, { label: "Biometrics", icon: Smartphone }, { label: "Background", icon: Shield }].map((step, i) => (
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
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {kycDocs.map((doc, di) => (
                            <div key={di} className="space-y-3">
                              <div className="aspect-video bg-slate-200 rounded-2xl overflow-hidden relative group">
                                <img src={doc.documentUrl} className="w-full h-full object-cover" alt={doc.documentType} />
                                <div className="absolute inset-0 bg-earth/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button onClick={() => onPreviewImage?.(doc.documentUrl, doc.documentType)} className="bg-white text-earth px-4 py-2 rounded-xl text-xs font-bold">View Fullscreen</button>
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
                      <h4 className="font-bold flex items-center gap-2 text-earth"><Car size={18} /> Vehicle Details</h4>
                      {selectedDriver.driverProfile ? (
                        <div className="space-y-3">
                          {[
                            ["Make", selectedDriver.driverProfile.vehicleMake],
                            ["Model", selectedDriver.driverProfile.vehicleModel],
                            ["Year", selectedDriver.driverProfile.vehicleYear],
                            ["Plate", selectedDriver.driverProfile.vehiclePlate],
                            ["Type", selectedDriver.driverProfile.vehicleType],
                            ["Capacity", selectedDriver.driverProfile.vehicleCapacity],
                          ].map(([label, value]) => (
                            <div key={label} className="flex justify-between items-center p-4 bg-white rounded-2xl border border-slate-100">
                              <span className="text-xs font-bold text-slate-600">{label}</span>
                              <span className="text-xs font-black text-earth">{value ?? "—"}</span>
                            </div>
                          ))}
                        </div>
                      ) : <p className="text-slate-400 text-sm text-center py-8">No vehicle profile found.</p>}
                    </div>
                  )}
                  {kycStep === 3 && (
                    <div className="space-y-6 text-center py-10">
                      <div className="w-16 h-16 bg-brand/10 text-brand rounded-full flex items-center justify-center mx-auto mb-4"><Smartphone size={32} /></div>
                      <h4 className="font-bold text-earth text-lg">Biometric Verification</h4>
                      <p className="text-sm text-slate-500">Biometric verification is handled by the mobile app during driver onboarding. Check KYC documents for selfie/liveness results.</p>
                    </div>
                  )}
                  {kycStep >= 4 && (
                    <div className="flex flex-col items-center justify-center py-10 text-center space-y-6">
                      <div className="w-20 h-20 bg-success/10 text-success rounded-full flex items-center justify-center animate-bounce"><ShieldCheck size={40} /></div>
                      <div>
                        <h4 className="text-xl font-bold text-earth tracking-tight">Ready for Decision</h4>
                        <p className="text-sm text-slate-500 max-w-sm mt-2">Review complete. Use the buttons below to approve or deny this driver's verification.</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-8 bg-warm border-t border-slate-100 flex flex-col sm:flex-row gap-3 sm:gap-4">
                {kycStep < 4 ? (
                  <>
                    <button onClick={() => setKycStep(p => Math.max(1, p - 1))} className="px-6 sm:px-8 py-3 sm:py-4 rounded-2xl font-bold bg-white border border-slate-200 text-slate-400 hover:text-earth transition-all">Previous</button>
                    <button onClick={() => setKycStep(p => p + 1)} className="flex-1 bg-earth text-white py-3 sm:py-4 rounded-2xl font-bold hover:bg-earth/90 transition-all flex items-center justify-center gap-2">Continue <ChevronRight size={18} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => handleKycDecision("REJECTED")} disabled={kycLoading} className="flex-1 bg-white border border-coral text-coral py-3 sm:py-4 rounded-2xl font-bold hover:bg-coral/5 transition-all disabled:opacity-60">
                      {kycLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Deny Verification"}
                    </button>
                    <button onClick={() => handleKycDecision("VERIFIED")} disabled={kycLoading} className="flex-1 bg-success text-white py-3 sm:py-4 rounded-2xl font-bold hover:bg-success/90 transition-all disabled:opacity-60">
                      {kycLoading ? <Loader2 size={16} className="animate-spin mx-auto" /> : "Verify & Approve"}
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

export default DriverManagementView;
