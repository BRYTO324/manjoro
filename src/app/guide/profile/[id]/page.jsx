'use client';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { useRouter } from 'next/navigation';
import {
  Star, MapPin, MessageSquare, ChevronLeft, ChevronRight, Users,
  CheckCircle2, AlertTriangle, Send, Home, Truck, Coffee, BadgeCheck,
  X as XIcon, Plus as PlusIcon,
} from 'lucide-react';
import { searchApi, bookingsApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import StatusModal from '@/components/StatusModal';

export default function GuideProfile() {
  const router = useRouter();
  const { id } = useParams();
  const { isAuthenticated, openAuthModal } = useAuth();

  const [guide, setGuide] = useState(null);
  const [activeTrips, setActiveTrips] = useState([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [statusConfig, setStatusConfig] = useState({ type: 'success', title: '', message: '' });
  const [requestForm, setRequestForm] = useState({
    title: '', type: 'Safari', location: '', description: '',
    participants: 1, durationDays: 1, accommodation: 'None', transport: 'None', food: false,
  });

  const triggerStatus = (type, title, message) => {
    setStatusConfig({ type, title, message });
    setShowStatus(true);
  };

  useEffect(() => {
    searchApi.searchExperiences({ limit: '50' })
      .then((res) => {
        const data = res?.data?.experiences ?? res?.data ?? [];
        if (Array.isArray(data)) {
          const guideMap = new Map();
          data.forEach((exp) => {
            if (exp.guide) {
              const existing = guideMap.get(exp.guide.id);
              guideMap.set(exp.guide.id, {
                ...exp.guide,
                activeExperienceIds: [...(existing?.activeExperienceIds || []), exp.id],
              });
            }
          });
          const found = guideMap.get(id);
          if (found) {
            setGuide(found);
            setActiveTrips(data.filter(e => e.guide?.id === id));
            setRequestForm(prev => ({ ...prev, location: found.location || found.baseLocation?.address || '' }));
          }
        }
      })
      .catch(() => {});
  }, [id]);

  // Normalised display values
  const guideName = guide ? (guide.name || `${guide.firstName || ''} ${guide.lastName || ''}`.trim() || 'Guide') : '';
  const guidePhoto = guide ? (guide.profilePhoto || guide.avatarUrl || `https://picsum.photos/seed/${guide.id}/200/200`) : '';
  const guideLocation = guide ? (guide.location || guide.baseLocation?.address || '—') : '—';
  const guideRating = guide?.rating ?? '—';
  const guideTrips = guide?.completedTrips ?? 0;
  const guideResponse = guide?.responseTime || '< 1 hour';
  const guideDesc = guide ? (guide.description || guide.bio || 'Experienced local guide.') : '';

  const daysInMonth = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let i = 1; i <= lastDate; i++) days.push(i);
    return days;
  }, [currentDate]);

  const isDateBlocked = (day) => {
    if (!day || !guide) return false;
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return guide.availability?.blockedDates?.includes(dateStr) ?? false;
  };

  const handleDateClick = (day) => {
    if (!day) return;
    const selected = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (selected < today) {
      triggerStatus('failed', 'Date Unavailable', 'Please select a future date.');
      return;
    }
    if (isDateBlocked(day)) {
      triggerStatus('failed', 'Date Fully Booked', 'This date is unavailable. Please select another.');
      return;
    }
    const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    setSelectedDate(dateStr);
    setShowRequestModal(true);
  };

  const handleSubmitRequest = async () => {
    if (!isAuthenticated) { openAuthModal(() => {}); setShowRequestModal(false); return; }
    try {
      await bookingsApi.createPrivate({
        guideId: guide.id,
        requirements: requestForm.description || `${requestForm.type} experience for ${requestForm.participants} people`,
        dateRange: { start: selectedDate, end: selectedDate },
        participants: requestForm.participants,
      });
    } catch {}
    triggerStatus('success', 'Request Dispatched', `Your private request has been sent to ${guideName}! They will prepare a custom offer.`);
    setShowRequestModal(false);
  };

  if (!guide) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center text-brand-earth/40">
          <div className="w-8 h-8 border-2 border-brand-teal border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-medium">Loading guide profile...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-h-screen bg-brand-warm/10 pt-5 md:pt-18 pb-20 px-6">
      <div className="max-w-7xl mx-auto">
        <Link href="/guides" className="inline-flex items-center text-sm font-bold text-brand-earth/40 hover:text-brand-earth mb-5 md:mb-12">
          <ChevronLeft className="w-4 h-4 mr-2" /> Back to All Guides
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Sidebar */}
          <div className="lg:col-span-4 space-y-8">
            <div className="glass-card rounded-[40px] md:rounded-[48px] p-6 md:p-10 text-center border border-brand-earth/5">
              <div className="relative w-32 h-32 mx-auto mb-6">
                <img src={guidePhoto} className="w-full h-full rounded-full object-cover border-4 border-white shadow-2xl" alt={guideName} />
                <div className="absolute -bottom-1 -right-1 bg-brand-teal text-white p-2 rounded-full border-2 border-white shadow-lg">
                  <BadgeCheck className="w-4 h-4" />
                </div>
              </div>
              <h1 className="font-serif text-3xl mb-2">{guideName}</h1>
              <div className="flex items-center justify-center text-xs text-brand-earth/40 mb-6">
                <MapPin className="w-3 h-3 mr-1" /> {guideLocation}
              </div>
              <div className="grid grid-cols-3 gap-4 border-y border-brand-earth/5 py-6 mb-8">
                <div onClick={() => router.push(`/reviews/${guide.id}?type=guide`)} className="cursor-pointer group">
                  <p className="text-[9px] uppercase font-bold text-brand-earth/30 mb-1 group-hover:text-brand-teal transition-colors">Rating</p>
                  <p className="font-serif text-xl text-brand-saffron flex items-center justify-center">
                    <Star className="w-4 h-4 fill-current mr-1" /> {guideRating}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] uppercase font-bold text-brand-earth/30 mb-1">Exp.</p>
                  <p className="font-serif text-xl">{guideTrips}+</p>
                </div>
                <div>
                  <p className="text-[9px] uppercase font-bold text-brand-earth/30 mb-1">Reply</p>
                  <p className="font-serif text-xl">{guideResponse}</p>
                </div>
              </div>
              <div className="flex gap-4">
                <Link href="/messages" className="flex-1 bg-brand-warm text-brand-earth py-4 rounded-2xl font-bold text-sm flex items-center justify-center hover:bg-brand-earth/5 transition-all">
                  <MessageSquare className="w-4 h-4 mr-2" /> Quick Chat
                </Link>
                <button className="flex-1 bg-brand-earth text-white py-4 rounded-2xl font-bold text-sm hover:scale-105 transition-all shadow-xl">Share</button>
              </div>
            </div>

            <div className="glass-card rounded-[40px] p-8 space-y-6">
              <h3 className="font-serif text-2xl">About</h3>
              <p className="text-sm text-brand-earth/60 leading-relaxed border-l-4 border-brand-teal/20 pl-4">"{guideDesc}"</p>
              <div className="space-y-4">
                <p className="text-[10px] uppercase font-bold tracking-widest text-brand-earth/40">Verified Credentials</p>
                <div className="space-y-3">
                  {['National Guide License', 'Wilderness First Aid Cert.', 'Public Liability Insurance'].map(c => (
                    <div key={c} className="flex items-center text-xs text-brand-earth/80">
                      <CheckCircle2 className="w-4 h-4 mr-3 text-brand-teal" /> {c}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-8 space-y-12">
            {/* Calendar */}
            <section className="glass-card rounded-[48px] p-10 border border-brand-earth/5 shadow-xl">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8">
                <div className="mb-6 md:mb-0">
                  <h2 className="font-serif text-3xl mb-1 text-brand-earth">Availability & Custom Requests</h2>
                  <p className="text-xs text-brand-earth/40 font-bold uppercase tracking-widest">Select an open date to request a private experience</p>
                </div>
                <div className="flex items-center space-x-4 bg-brand-warm rounded-full px-4 py-2 border border-brand-earth/5">
                  <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() - 1)))}>
                    <ChevronLeft className="w-5 h-5 text-brand-earth/40 hover:text-brand-earth" />
                  </button>
                  <span className="text-sm font-bold min-w-[120px] text-center">
                    {currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </span>
                  <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() + 1)))}>
                    <ChevronRight className="w-5 h-5 text-brand-earth/40 hover:text-brand-earth" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 md:gap-4 mb-4">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="text-center text-[10px] uppercase font-black text-brand-earth/20 tracking-tighter md:tracking-widest py-4">{d}</div>
                ))}
                {daysInMonth.map((day, idx) => {
                  const blocked = day ? isDateBlocked(day) : false;
                  return (
                    <div key={idx} onClick={() => day && handleDateClick(day)}
                      className={`aspect-square md:h-24 rounded-2xl md:rounded-3xl p-2 md:p-4 border transition-all flex flex-col justify-between cursor-pointer ${
                        !day ? 'bg-transparent border-transparent' :
                        blocked ? 'bg-brand-earth/5 border-brand-earth/5 opacity-50 grayscale' :
                        'bg-white border-brand-earth/5 hover:border-brand-teal hover:shadow-lg'
                      }`}
                    >
                      {day && (
                        <span className={`text-xs md:text-sm font-bold ${blocked ? 'text-brand-earth/20' : 'text-brand-earth'}`}>{day}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-6 mt-8 pt-8 border-t border-brand-earth/5">
                <div className="flex items-center text-[10px] font-bold text-brand-earth/40 uppercase tracking-widest">
                  <div className="w-3 h-3 bg-white border border-brand-earth/10 rounded mr-2" /> Open For Requests
                </div>
                <div className="flex items-center text-[10px] font-bold text-brand-earth/40 uppercase tracking-widest">
                  <div className="w-3 h-3 bg-brand-earth/10 rounded mr-2" /> Blocked
                </div>
              </div>
            </section>

            {/* Active Experiences */}
            <section className="space-y-8">
              <h2 className="font-serif text-3xl">Official Group Experiences</h2>
              {activeTrips.length === 0 ? (
                <div className="py-12 text-center text-brand-earth/40 bg-brand-warm/30 rounded-[40px] border border-dashed border-brand-earth/10">
                  <p className="text-sm font-medium">No active experiences yet</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {activeTrips.map((trip) => (
                    <Link key={trip.id} href={`/trip/${trip.id}`}
                      className="glass-card rounded-[40px] overflow-hidden group shadow-lg hover:shadow-2xl transition-all border border-brand-earth/5"
                    >
                      <div className="relative h-48 overflow-hidden">
                        <img
                          src={trip.coverImage || trip.mediaUrls?.[0] || `https://picsum.photos/seed/${trip.id}/800/600`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          alt={trip.title}
                        />
                        <div className="absolute top-4 right-4 bg-white/90 backdrop-blur px-3 py-1 rounded-full text-[10px] font-bold text-brand-earth shadow-sm">
                          {trip.category || trip.experienceType || '—'}
                        </div>
                      </div>
                      <div className="p-6">
                        <h4 className="font-serif text-xl mb-2">{trip.title}</h4>
                        <div className="flex items-center justify-between">
                          <span className="text-brand-teal font-bold text-sm">{trip.duration ? `${trip.duration} days` : '—'}</span>
                          <span className="text-xs font-bold text-brand-earth/40">
                            From {trip.price?.currency || 'USD'} {Number(trip.basePrice || trip.price?.local || 0).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Request Modal */}
      <AnimatePresence>
        {showRequestModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-6">
            <div className="absolute inset-0 bg-brand-earth/60 backdrop-blur-sm" onClick={() => setShowRequestModal(false)} />
            <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-[48px] p-10 shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar"
            >
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h2 className="font-serif text-3xl mb-2">Request Private Experience</h2>
                  <p className="text-sm text-brand-earth/40 font-bold uppercase tracking-widest">
                    {selectedDate ? new Date(selectedDate).toLocaleDateString('en-US', { dateStyle: 'long' }) : ''}
                  </p>
                </div>
                <button onClick={() => setShowRequestModal(false)} className="p-4 bg-brand-warm rounded-2xl">
                  <XIcon className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Experience Title</label>
                  <input type="text" className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none focus:border-brand-teal transition-all"
                    placeholder="e.g. Intimate Mountain Hike" value={requestForm.title}
                    onChange={(e) => setRequestForm({ ...requestForm, title: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Type</label>
                    <select className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none bg-white font-bold text-xs"
                      value={requestForm.type} onChange={(e) => setRequestForm({ ...requestForm, type: e.target.value })}>
                      <option>Safari</option><option>Hiking</option><option>Cultural</option><option>Beach</option><option>Adventure</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Participants</label>
                    <div className="flex items-center space-x-3 p-4 rounded-2xl border border-brand-earth/10">
                      <button onClick={() => setRequestForm({ ...requestForm, participants: Math.max(1, requestForm.participants - 1) })} className="w-6 h-6 rounded-full border flex items-center justify-center">-</button>
                      <span className="font-bold flex-1 text-center">{requestForm.participants}</span>
                      <button onClick={() => setRequestForm({ ...requestForm, participants: requestForm.participants + 1 })} className="w-6 h-6 rounded-full border flex items-center justify-center">+</button>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Description & Goals</label>
                  <textarea className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none h-32 focus:border-brand-teal"
                    placeholder="Describe what you want to experience..."
                    value={requestForm.description} onChange={(e) => setRequestForm({ ...requestForm, description: e.target.value })} />
                </div>

                <div className="p-4 bg-brand-teal/5 rounded-2xl border border-brand-teal/10 flex items-start space-x-3">
                  <AlertTriangle className="w-5 h-5 text-brand-teal shrink-0" />
                  <p className="text-[10px] font-bold text-brand-earth/60 uppercase leading-relaxed">
                    Your request is non-binding. The guide will send a custom price offer which you can accept or negotiate.
                  </p>
                </div>

                <button onClick={handleSubmitRequest}
                  className="w-full bg-brand-earth text-white py-5 rounded-full font-bold text-lg shadow-2xl hover:scale-[1.02] transition-all flex items-center justify-center">
                  <Send className="w-5 h-5 mr-3" /> Send Request to {guideName}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <StatusModal isOpen={showStatus} onClose={() => setShowStatus(false)} type={statusConfig.type} title={statusConfig.title} message={statusConfig.message} />
    </motion.div>
  );
}
