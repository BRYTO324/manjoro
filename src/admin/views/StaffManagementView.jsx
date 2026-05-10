"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/admin/utils";
import {
   PauseCircle, Trash2, FileText, UserPlus, Shield, Loader2, AlertCircle
} from "lucide-react";
import { adminApi } from "@/admin/api";

const StaffManagementView = () => {
   const [staff, setStaff] = useState([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState("");
   const [showAddModal, setShowAddModal] = useState(false);
   const [actionLoading, setActionLoading] = useState(null);

   // Form state for add modal
   const [formData, setFormData] = useState({
      firstName: "", lastName: "", email: "", role: "ADMIN",
      region: "", jurisdiction: ""
   });

   useEffect(() => {
      fetchStaff();
   }, []);

   const fetchStaff = async () => {
      setLoading(true);
      setError("");
      try {
         const res = await adminApi.listStaff();
         // response shape: { success, data: { items, total } }
         const list = res?.data?.items ?? res?.data ?? [];
         setStaff(Array.isArray(list) ? list : []);
      } catch (err) {
         setError(err.message || "Failed to load staff.");
      } finally {
         setLoading(false);
      }
   };

   const handleAdd = async () => {
      if (!formData.firstName || !formData.lastName || !formData.email) {
         alert("Please fill all required fields.");
         return;
      }
      setActionLoading("add");
      try {
         await adminApi.addStaff(formData);
         setShowAddModal(false);
         setFormData({ firstName: "", lastName: "", email: "", role: "ADMIN", region: "", jurisdiction: "" });
         fetchStaff();
      } catch (err) {
         alert(err.message || "Failed to add staff.");
      } finally {
         setActionLoading(null);
      }
   };

   const handleDelete = async (id) => {
      if (!confirm("Are you sure you want to delete this staff member?")) return;
      setActionLoading(id);
      try {
         await adminApi.deleteStaff(id);
         fetchStaff();
      } catch (err) {
         alert(err.message || "Failed to delete staff.");
      } finally {
         setActionLoading(null);
      }
   };

   const handleToggleStatus = async (staffMember) => {
      setActionLoading(staffMember.id);
      try {
         const newRole = staffMember.role === "ADMIN" ? "SUPER_ADMIN" : "ADMIN";
         await adminApi.editStaff(staffMember.id, { role: newRole });
         fetchStaff();
      } catch (err) {
         alert(err.message || "Failed to update staff.");
      } finally {
         setActionLoading(null);
      }
   };
   return <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
         <div>
            <h2 className="text-2xl font-black text-earth tracking-tight">Staff Onboarding</h2>
            <p className="text-sm text-slate-400 font-medium">
               {loading ? "Loading..." : `${staff.length} staff members`}
            </p>
         </div>
         <div className="flex gap-3 w-full sm:w-auto">
            <button
               onClick={() => setShowAddModal(true)}
               className="flex-1 sm:flex-none bg-primary text-white px-4 sm:px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl shadow-primary/20 hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
            >
               <UserPlus size={16} /> Add New Officer
            </button>
         </div>
      </div>

      {error && (
         <div className="flex items-center gap-3 bg-red-50 border border-red-100 text-red-600 text-sm font-medium px-5 py-4 rounded-2xl">
            <AlertCircle size={18} className="shrink-0" /> {error}
            <button onClick={fetchStaff} className="ml-auto text-xs underline">Retry</button>
         </div>
      )}

      <div className="glass-card rounded-[32px] overflow-hidden bg-white shadow-xl shadow-slate-200/40 border-none">
         <div className="overflow-x-auto">
         <table className="w-full text-left border-collapse min-w-[850px]">
            <thead>
               <tr className="bg-warm/50 border-b border-earth/5">
                  <th className="p-6 text-[10px] font-black uppercase tracking-widest text-slate-400">Officer Info</th>
                  <th className="p-6 text-[10px] font-black uppercase tracking-widest text-slate-400">Location</th>
                  <th className="p-6 text-[10px] font-black uppercase tracking-widest text-slate-400">Assigned Task</th>
                  <th className="p-6 text-[10px] font-black uppercase tracking-widest text-slate-400">Status</th>
                  <th className="p-6 text-[10px] font-black uppercase tracking-widest text-slate-400">Actions</th>
               </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
               {loading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                     <tr key={i}>
                        <td colSpan={5} className="p-6">
                           <div className="h-8 bg-slate-100 rounded-lg animate-pulse" />
                        </td>
                     </tr>
                  ))
               ) : staff.length === 0 ? (
                  <tr>
                     <td colSpan={5} className="p-12 text-center text-slate-400 text-sm">
                        No staff members found.
                     </td>
                  </tr>
               ) : (
                  staff.map((s, i) => {
                     const name = [s.firstName, s.lastName].filter(Boolean).join(" ") || s.email;
                     const initials = name.split(" ").map(n => n[0]).join("").toUpperCase();
                     const displayStatus = s.role === "SUPER_ADMIN" ? "Super Admin" : "Admin";
                     return (
                        <tr key={s.id || i} className="hover:bg-warm/20 transition-colors group">
                           <td className="p-6">
                              <div className="flex items-center gap-4">
                                 <div className="w-10 h-10 rounded-xl bg-earth/5 flex items-center justify-center font-black text-earth">{initials}</div>
                                 <div>
                                    <p className="text-sm font-black text-earth leading-none">{name}</p>
                                    <p className="text-[10px] font-medium text-slate-400 mt-1">{s.email}</p>
                                 </div>
                              </div>
                           </td>
                           <td className="p-6">
                              <p className="text-xs font-bold text-earth">{s.region || "—"}</p>
                           </td>
                           <td className="p-6">
                              <span className="px-3 py-1 bg-brand/10 text-brand text-[10px] font-black rounded-lg uppercase tracking-widest">
                                 {s.jurisdiction || "General"}
                              </span>
                           </td>
                           <td className="p-6">
                              <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-success/10 text-success">
                                 {displayStatus}
                              </span>
                           </td>
                           <td className="p-6 text-right">
                              <div className="flex items-center justify-start gap-2">
                                 {actionLoading === s.id ? (
                                    <Loader2 size={16} className="animate-spin text-slate-400" />
                                 ) : (
                                    <>
                                       <button 
                                          onClick={() => handleToggleStatus(s)}
                                          className="p-2 rounded-xl transition-all border border-transparent hover:bg-amber-50 text-slate-400 hover:text-amber-600 hover:border-amber-100"
                                          title="Toggle Role"
                                       >
                                          <PauseCircle size={16} />
                                       </button>
                                       <button 
                                          onClick={() => handleDelete(s.id)}
                                          className="p-2 hover:bg-red-50 rounded-xl text-slate-400 hover:text-red-600 transition-all border border-transparent hover:border-red-100"
                                          title="Delete"
                                       >
                                          <Trash2 size={16} />
                                       </button>
                                    </>
                                 )}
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
         {showAddModal && <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
            <motion.div
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               onClick={() => setShowAddModal(false)}
               className="absolute inset-0 bg-earth/40 backdrop-blur-md"
            />
            <motion.div
               initial={{ scale: 0.9, opacity: 0, y: 20 }}
               animate={{ scale: 1, opacity: 1, y: 0 }}
               exit={{ scale: 0.9, opacity: 0, y: 20 }}
               className="relative max-w-lg w-full bg-white rounded-[40px] p-10 shadow-2xl space-y-8"
            >
               <div>
                  <h3 className="text-2xl font-black text-earth tracking-tight">Onboard New Officer</h3>
                  <p className="text-sm text-slate-400 font-medium mt-1">Assign roles and regional jurisdictions.</p>
               </div>

               <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">First Name</label>
                        <input
                           value={formData.firstName}
                           onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                           className="w-full px-5 py-3 bg-warm/50 border border-earth/5 rounded-2xl text-sm font-bold"
                           placeholder="e.g. John"
                        />
                     </div>
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Last Name</label>
                        <input
                           value={formData.lastName}
                           onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                           className="w-full px-5 py-3 bg-warm/50 border border-earth/5 rounded-2xl text-sm font-bold"
                           placeholder="e.g. Wick"
                        />
                     </div>
                  </div>
                  <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Work Email</label>
                     <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full px-5 py-3 bg-warm/50 border border-earth/5 rounded-2xl text-sm font-bold"
                        placeholder="support@aturtrip.com"
                     />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Role</label>
                        <select
                           value={formData.role}
                           onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                           className="w-full px-5 py-3 bg-warm/50 border border-earth/5 rounded-2xl text-sm font-bold"
                        >
                           <option value="ADMIN">Admin</option>
                           <option value="SUPER_ADMIN">Super Admin</option>
                        </select>
                     </div>
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Region (Optional)</label>
                        <input
                           value={formData.region}
                           onChange={(e) => setFormData({ ...formData, region: e.target.value })}
                           className="w-full px-5 py-3 bg-warm/50 border border-earth/5 rounded-2xl text-sm font-bold"
                           placeholder="e.g. Kenya"
                        />
                     </div>
                  </div>
                  <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Jurisdiction (Optional)</label>
                     <input
                        value={formData.jurisdiction}
                        onChange={(e) => setFormData({ ...formData, jurisdiction: e.target.value })}
                        className="w-full px-5 py-3 bg-warm/50 border border-earth/5 rounded-2xl text-sm font-bold"
                        placeholder="e.g. Stays, Guides, Drivers"
                     />
                  </div>
                  <button
                     onClick={handleAdd}
                     disabled={actionLoading === "add"}
                     className="w-full bg-earth text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl shadow-earth/20 hover:scale-[1.02] transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                     {actionLoading === "add" ? <Loader2 size={18} className="animate-spin" /> : "Provision Access"}
                  </button>
               </div>
            </motion.div>
         </div>}
      </AnimatePresence>
   </div>;
};
export default StaffManagementView;
