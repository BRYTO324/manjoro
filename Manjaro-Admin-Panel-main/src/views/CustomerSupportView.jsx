"use client";
import { useState, useEffect } from "react";
import { cn } from "../lib/utils";
import {
  Search, MoreVertical, Headset, Loader2, AlertCircle, RefreshCw
} from "lucide-react";
import { adminApi } from "../lib/api";

const CustomerSupportView = ({ onPreviewImage, onDownloadImage }) => {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [resolveLoading, setResolveLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [replyText, setReplyText] = useState("");

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.listTickets();
      // response shape: { success, data: { items, total } }
      const list = res?.data?.items ?? res?.data ?? [];
      setTickets(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || "Failed to load tickets.");
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (ticketId) => {
    setResolveLoading(true);
    try {
      await adminApi.resolveTicket(ticketId);
      fetchTickets();
      setSelectedTicket(null);
    } catch (err) {
      alert(err.message || "Failed to resolve ticket.");
    } finally {
      setResolveLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status?.toUpperCase()) {
      case "PRIORITY":
      case "URGENT":
        return "bg-coral text-white";
      case "IN_PROGRESS":
      case "IN PROGRESS":
        return "bg-earth/10 text-earth";
      case "OPEN":
        return "bg-brand/10 text-brand";
      case "RESOLVED":
      case "CLOSED":
        return "bg-success/10 text-success";
      default:
        return "bg-slate-100 text-slate-500";
    }
  };

  // Fallback mock data if backend returns empty
  const displayTickets = tickets.length > 0 ? tickets : [];

  const filteredTickets = displayTickets.filter((t) => {
    if (!search) return true;
    const name = t.user ? `${t.user.firstName || ""} ${t.user.lastName || ""}`.toLowerCase() : "";
    const subject = (t.subject || "").toLowerCase();
    const id = (t.id || "").toLowerCase();
    return name.includes(search.toLowerCase()) || subject.includes(search.toLowerCase()) || id.includes(search.toLowerCase());
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 lg:h-[calc(100vh-180px)]">
      {/* Ticket list */}
      <div className="lg:col-span-1 glass-card rounded-3xl overflow-hidden flex flex-col bg-white border-none shadow-xl shadow-slate-200/40">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-bold text-lg">Support Tickets</h3>
          <div className="flex items-center gap-2">
            <span className="bg-coral/10 text-coral text-[10px] font-black px-2 py-1 rounded">
              {tickets.filter(t => t.status !== "RESOLVED" && t.status !== "CLOSED").length} ACTIVE
            </span>
            <button onClick={fetchTickets} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-400">
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-slate-50">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID or User..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border-none rounded-xl text-xs"
            />
          </div>
        </div>

        {error && (
          <div className="mx-4 mt-3 flex items-center gap-2 bg-red-50 text-red-600 text-xs font-medium px-3 py-2 rounded-xl">
            <AlertCircle size={14} /> {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-slate-50/30 p-4 space-y-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-28 bg-white rounded-2xl animate-pulse" />
            ))
          ) : filteredTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center opacity-40">
              <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mb-3">
                <Headset size={24} className="text-slate-300" />
              </div>
              <p className="text-sm font-bold text-slate-400">No tickets yet</p>
              <p className="text-[10px] text-slate-300 mt-1">Support requests will appear here</p>
            </div>
          ) : (
            filteredTickets.map((t, i) => {
              const userName = t.user
                ? `${t.user.firstName || ""} ${t.user.lastName || ""}`.trim() || t.user.email
                : "Unknown";
              const isSelected = selectedTicket?.id === t.id;
              return (
                <div
                  key={t.id || i}
                  onClick={() => { setSelectedTicket(t); setReplyText(""); }}
                  className={cn(
                    "p-4 rounded-2xl border transition-all cursor-pointer",
                    isSelected
                      ? "bg-white border-earth shadow-lg shadow-earth/5 scale-[1.02]"
                      : "bg-white border-white hover:border-slate-100"
                  )}
                >
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[10px] font-bold text-earth px-2 py-1 bg-warm rounded-lg">
                      {typeof t.id === "string" && t.id.startsWith("TIC-") ? t.id : `#${t.id?.substring(0, 6)}`}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">
                      {t.createdAt ? new Date(t.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 truncate">{t.subject || "No subject"}</h4>
                  <p className="text-[10px] font-medium text-slate-400 mt-1 uppercase tracking-widest">{userName}</p>
                  <p className="text-xs text-slate-500 mt-3 line-clamp-1 italic">"{t.lastMessage || t.description || "—"}"</p>
                  <div className="mt-4 flex justify-end">
                    <span className={cn("text-[8px] font-black uppercase px-2 py-0.5 rounded", getStatusColor(t.status))}>
                      {t.status?.replace("_", " ") || "OPEN"}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Chat / Detail panel */}
      <div className="lg:col-span-2 glass-card rounded-3xl overflow-hidden flex flex-col bg-white border-none shadow-xl shadow-slate-200/40 relative">
        {selectedTicket ? (
          <>
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white z-10">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-warm flex items-center justify-center font-bold text-earth">
                  {(selectedTicket.user?.firstName || "U")[0].toUpperCase()}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {selectedTicket.user
                      ? `${selectedTicket.user.firstName || ""} ${selectedTicket.user.lastName || ""}`.trim()
                      : "Unknown"}
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">
                    Active Ticket • {selectedTicket.subject || "No subject"}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button className="p-2 hover:bg-slate-50 rounded-lg text-slate-400 transition-all">
                  <MoreVertical size={18} />
                </button>
                {selectedTicket.status !== "RESOLVED" && selectedTicket.status !== "CLOSED" && (
                  <button
                    onClick={() => handleResolve(selectedTicket.id)}
                    disabled={resolveLoading}
                    className="bg-earth text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-earth/90 disabled:opacity-60 flex items-center gap-2"
                  >
                    {resolveLoading ? <Loader2 size={14} className="animate-spin" /> : "Resolve Ticket"}
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-10 space-y-6 bg-warm/20">
              {/* User message */}
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-slate-100 border-2 border-white shadow-sm flex items-center justify-center text-[10px] font-bold text-slate-400">
                  {(selectedTicket.user?.firstName || "U")[0].toUpperCase()}
                </div>
                <div className="bg-white p-4 rounded-3xl rounded-tl-none shadow-sm max-w-[70%] border border-earth/5">
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {selectedTicket.description || selectedTicket.lastMessage || "No message content."}
                  </p>
                  <span className="text-[8px] font-bold text-slate-300 mt-2 block tracking-widest uppercase">
                    {selectedTicket.createdAt ? new Date(selectedTicket.createdAt).toLocaleString() : "—"}
                  </span>
                </div>
              </div>

              {/* Resolved badge */}
              {(selectedTicket.status === "RESOLVED" || selectedTicket.status === "CLOSED") && (
                <div className="flex justify-center">
                  <span className="px-4 py-2 bg-success/10 text-success text-xs font-black rounded-full uppercase tracking-widest">
                    ✓ Ticket Resolved
                  </span>
                </div>
              )}
            </div>

            <div className="p-3 sm:p-6 bg-white border-t border-slate-100">
              <div className="flex gap-2 sm:gap-4 items-center bg-warm/50 p-1.5 sm:p-2 rounded-2xl border border-earth/5">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type your response here..."
                  className="flex-1 bg-transparent border-none focus:ring-0 text-sm px-2 sm:px-4 min-w-0"
                />
                <button
                  disabled={!replyText.trim()}
                  className="bg-earth text-white px-4 sm:px-6 py-2 sm:py-3 rounded-xl text-xs font-bold hover:bg-earth/90 transition-all shrink-0 disabled:opacity-50"
                >
                  Send Reply
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-10 opacity-40">
            <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-300 mb-4">
              <Headset size={32} />
            </div>
            <h4 className="font-bold text-slate-900">No Ticket Selected</h4>
            <p className="text-sm text-slate-500 mt-1">Select a conversation from the sidebar to start</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CustomerSupportView;
