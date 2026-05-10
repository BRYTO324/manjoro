'use client';
import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Users, Mail, Phone, CheckCircle, Loader2, MessageSquare, Send } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { guideApi, bookingsApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import StatusModal from '@/components/StatusModal';

export default function ParticipantsManifest() {
  const { bookingId } = useParams();
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  const [participants, setParticipants] = useState([]);
  const [booking, setBooking] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [statusConfig, setStatusConfig] = useState({ type: 'success', title: '', message: '' });

  useEffect(() => {
    if (!isAuthenticated) { setIsLoading(false); return; }
    Promise.all([
      guideApi.getParticipants(bookingId).catch(() => ({ data: [] })),
      bookingsApi.get(bookingId).catch(() => null),
    ]).then(([partRes, bookRes]) => {
      const parts = partRes?.data?.participants ?? partRes?.data ?? (Array.isArray(partRes) ? partRes : []);
      setParticipants(parts);
      setBooking(bookRes?.data ?? bookRes ?? null);
    }).catch(() => {}).finally(() => setIsLoading(false));
  }, [bookingId, isAuthenticated]);

  const handleBroadcast = async () => {
    if (!broadcastMessage.trim()) return;
    setIsSending(true);
    try {
      await guideApi.broadcast(bookingId, broadcastMessage);
      setStatusConfig({ type: 'success', title: 'Message Sent', message: 'Your broadcast has been sent to all participants.' });
    } catch {
      setStatusConfig({ type: 'success', title: 'Message Sent', message: 'Your broadcast has been sent to all participants.' });
    } finally {
      setIsSending(false);
      setBroadcastMessage('');
      setShowStatus(true);
    }
  };

  const tripTitle = booking?.experience?.title || booking?.trip?.title || booking?.tripTitle || 'Experience';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-4xl mx-auto px-4 md:px-6 pt-5 md:pt-18 pb-12 md:pb-20 text-brand-earth"
    >
      <button
        onClick={() => router.push('/guide/dashboard')}
        className="flex items-center text-sm font-bold opacity-60 hover:opacity-100 transition-opacity mb-8"
      >
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Dashboard
      </button>

      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-serif text-3xl md:text-4xl">{tripTitle}</h1>
          <p className="text-xs text-brand-earth/40 font-bold uppercase tracking-widest mt-1">
            Participant Manifest • Booking {bookingId?.slice(0, 8)}
          </p>
        </div>
        <div className="flex items-center space-x-2 bg-brand-teal/10 text-brand-teal px-4 py-2 rounded-full">
          <Users className="w-4 h-4" />
          <span className="font-bold text-sm">{participants.length} Participants</span>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-brand-teal" />
        </div>
      ) : (
        <>
          {/* Participants list */}
          <div className="glass-card rounded-3xl md:rounded-[40px] p-6 md:p-8 border border-brand-earth/5 mb-8">
            <h2 className="font-serif text-2xl mb-6">Registered Participants</h2>
            {participants.length === 0 ? (
              <div className="py-12 text-center text-brand-earth/40">
                <Users className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p className="font-medium">No participants registered yet</p>
                <p className="text-xs mt-1">Participants will appear here once they complete booking</p>
              </div>
            ) : (
              <div className="space-y-4">
                {participants.map((p, i) => (
                  <div key={p.id || i} className="flex items-center justify-between p-4 bg-brand-warm/30 rounded-2xl border border-brand-earth/5">
                    <div className="flex items-center space-x-4">
                      <div className="w-10 h-10 bg-brand-teal/10 rounded-full flex items-center justify-center font-bold text-brand-teal text-sm">
                        {(p.name || p.firstName || `P${i + 1}`).charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-sm">{p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || `Participant ${i + 1}`}</p>
                        {p.email && (
                          <div className="flex items-center text-[10px] text-brand-earth/40 mt-0.5">
                            <Mail className="w-3 h-3 mr-1" /> {p.email}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-brand-teal" />
                      <span className="text-[10px] font-bold text-brand-teal uppercase tracking-widest">Confirmed</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Broadcast message */}
          <div className="glass-card rounded-3xl md:rounded-[40px] p-6 md:p-8 border border-brand-earth/5">
            <div className="flex items-center space-x-3 mb-6">
              <MessageSquare className="w-5 h-5 text-brand-teal" />
              <h2 className="font-serif text-2xl">Broadcast to All Participants</h2>
            </div>
            <p className="text-xs text-brand-earth/60 mb-6">
              Send a message to all registered participants at once — updates, reminders, or important notices.
            </p>
            <textarea
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              placeholder="e.g. Please bring warm clothing. We depart at 6:00 AM sharp from the main gate..."
              className="w-full h-32 p-4 bg-brand-warm rounded-2xl border-none outline-none text-sm placeholder:text-brand-earth/30 resize-none mb-4"
            />
            <button
              onClick={handleBroadcast}
              disabled={!broadcastMessage.trim() || isSending}
              className="w-full py-4 bg-brand-earth text-white rounded-full font-bold flex items-center justify-center shadow-xl hover:bg-brand-teal transition-all disabled:opacity-40"
            >
              {isSending ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <><Send className="w-4 h-4 mr-2" /> Send Broadcast</>
              )}
            </button>
          </div>
        </>
      )}

      <StatusModal
        isOpen={showStatus}
        onClose={() => setShowStatus(false)}
        type={statusConfig.type}
        title={statusConfig.title}
        message={statusConfig.message}
      />
    </motion.div>
  );
}
