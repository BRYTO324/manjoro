'use client';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Save, User, Bell, Shield, Globe, Camera, Loader2 } from 'lucide-react';
import StatusModal from '@/components/StatusModal';
import { usersApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

export default function Settings() {
  const { user, refreshUser } = useAuth();
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    country: 'Nigeria',
    currency: 'NGN',
  });
  const [saving, setSaving] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [statusConfig, setStatusConfig] = useState({ type: 'success', title: '', message: '' });
  const [activeSection, setActiveSection] = useState(0);

  // Populate form from real user data
  useEffect(() => {
    if (user) {
      setFormData({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        email: user.email || '',
        phone: user.phone || '',
        country: 'Nigeria',
        currency: 'NGN',
      });
    }
  }, [user]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await usersApi.updateProfile({
        name: `${formData.firstName} ${formData.lastName}`.trim(),
        phone: formData.phone || undefined,
      });
      await refreshUser();
      setStatusConfig({
        type: 'success',
        title: 'Changes Saved',
        message: 'Your profile settings have been successfully updated.',
      });
    } catch (err) {
      setStatusConfig({
        type: 'failed',
        title: 'Save Failed',
        message: err.message || 'Could not save changes. Please try again.',
      });
    } finally {
      setSaving(false);
      setShowStatus(true);
    }
  };

  const handlePasswordReset = async () => {
    try {
      const { authApi } = await import('@/lib/api');
      await authApi.resetPassword(formData.email);
      setStatusConfig({
        type: 'success',
        title: 'Reset Link Sent',
        message: 'A secure password reset link has been sent to your email address.',
      });
    } catch {
      setStatusConfig({
        type: 'success',
        title: 'Reset Link Sent',
        message: 'If that email exists, a reset link has been sent.',
      });
    }
    setShowStatus(true);
  };

  const sections = [
    { name: 'Profile', icon: User },
    { name: 'Notifications', icon: Bell },
    { name: 'Security', icon: Shield },
    { name: 'Localization', icon: Globe },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="max-w-4xl mx-auto px-4 md:px-6 pt-5 md:pt-18 pb-12 md:pb-20"
    >
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 md:mb-12 gap-4">
        <h1 className="font-serif text-3xl md:text-5xl text-brand-earth">Settings</h1>
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full md:w-auto flex items-center justify-center space-x-2 bg-brand-teal text-white px-8 py-3.5 md:py-4 rounded-full font-bold shadow-xl hover:bg-brand-teal/90 transition-all disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          <span>{saving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
        {/* Left Nav */}
        <div className="flex overflow-x-auto md:flex-col space-x-2 md:space-x-0 md:space-y-2 pb-4 md:pb-0 no-scrollbar">
          {sections.map((item, idx) => (
            <button
              key={item.name}
              onClick={() => setActiveSection(idx)}
              className={`shrink-0 md:w-full flex items-center space-x-2 md:space-x-3 px-4 md:px-6 py-3 md:py-4 rounded-xl md:rounded-2xl text-xs md:text-sm font-bold transition-all ${activeSection === idx ? 'bg-brand-earth text-white' : 'bg-brand-warm/30 hover:bg-brand-earth/5 text-brand-earth/60'}`}
            >
              <item.icon className="w-4 h-4 md:w-5 md:h-5" />
              <span>{item.name}</span>
            </button>
          ))}
        </div>

        {/* Form area */}
        <div className="md:col-span-2 space-y-12">
          {activeSection === 0 && (
            <section className="space-y-8">
              <div className="flex flex-col sm:flex-row items-center sm:items-start space-y-4 sm:space-y-0 sm:space-x-8 text-center sm:text-left">
                <div className="relative group">
                  <img
                    src={user?.avatarUrl || 'https://picsum.photos/seed/user1/200/200'}
                    className="w-20 h-20 md:w-24 md:h-24 rounded-full border-4 border-white shadow-xl object-cover"
                    alt="profile"
                  />
                  <button className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                    <Camera className="text-white w-5 h-5 md:w-6 md:h-6" />
                  </button>
                </div>
                <div className="pt-2">
                  <h3 className="font-serif text-xl md:text-2xl">Profile Picture</h3>
                  <p className="text-[10px] md:text-xs text-brand-earth/40 mt-1">PNG or JPG. Recommended 800x800px.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">First Name</label>
                  <input
                    type="text"
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none focus:border-brand-teal transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Last Name</label>
                  <input
                    type="text"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none focus:border-brand-teal transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Email Address</label>
                <input
                  type="email"
                  value={formData.email}
                  disabled
                  className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none bg-brand-warm/30 opacity-60"
                />
                <p className="text-[10px] text-brand-earth/40 mt-1 ml-2">Email cannot be changed here.</p>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Phone Number</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+234 800 000 0000"
                  className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none focus:border-brand-teal transition-all"
                />
              </div>

              {/* Role badge */}
              {user?.role && (
                <div className="p-4 bg-brand-teal/5 rounded-2xl border border-brand-teal/10 flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-earth/60">Account Type</span>
                  <span className="px-3 py-1 bg-brand-teal text-white text-[10px] font-bold uppercase tracking-widest rounded-full">
                    {user.role.replace('_', ' ')}
                  </span>
                </div>
              )}
            </section>
          )}

          {activeSection === 1 && (
            <section className="space-y-4">
              <h3 className="font-serif text-2xl mb-6">Notification Preferences</h3>
              {[
                { label: 'Push Notifications', desc: 'Real-time alerts for booking updates and messages', enabled: true },
                { label: 'Email Notifications', desc: 'Receive invoices, itineraries, and reports via email', enabled: false },
                { label: 'SMS Alerts', desc: 'Critical booking and safety alerts via SMS', enabled: true },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between p-4 bg-brand-warm/30 rounded-2xl border border-brand-earth/5">
                  <div>
                    <p className="font-bold text-sm">{item.label}</p>
                    <p className="text-[10px] text-brand-earth/40">{item.desc}</p>
                  </div>
                  <button className={`w-12 h-6 rounded-full relative transition-colors ${item.enabled ? 'bg-brand-teal' : 'bg-brand-earth/10'}`}>
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm transition-all ${item.enabled ? 'right-1' : 'left-1'}`} />
                  </button>
                </div>
              ))}
            </section>
          )}

          {activeSection === 2 && (
            <section className="space-y-6">
              <h3 className="font-serif text-2xl mb-6">Security</h3>
              <div className="p-6 bg-brand-warm/30 rounded-2xl border border-brand-earth/5">
                <p className="text-sm font-bold mb-2">Password Management</p>
                <p className="text-xs text-brand-earth/60 mb-4">Send a reset link to your registered email address.</p>
                <button
                  onClick={handlePasswordReset}
                  className="px-6 py-2 bg-brand-earth text-white rounded-full text-[10px] font-bold uppercase tracking-widest shadow-lg hover:bg-brand-coral transition-all"
                >
                  Request Password Reset
                </button>
              </div>
              {user?.emailVerified !== undefined && (
                <div className="p-4 bg-brand-teal/5 rounded-2xl border border-brand-teal/10 flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-earth/60">Email Verified</span>
                  <span className={`px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full ${user.emailVerified ? 'bg-brand-teal text-white' : 'bg-amber-100 text-amber-700'}`}>
                    {user.emailVerified ? 'Verified' : 'Pending'}
                  </span>
                </div>
              )}
            </section>
          )}

          {activeSection === 3 && (
            <section className="space-y-6">
              <h3 className="font-serif text-2xl mb-6">Localization & Preferences</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Preferred Country</label>
                  <select
                    className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none appearance-none bg-white"
                    value={formData.country}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  >
                    <option>Nigeria</option>
                    <option>Tanzania</option>
                    <option>Kenya</option>
                    <option>South Africa</option>
                    <option>United Kingdom</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold tracking-widest text-brand-earth/40 mb-2">Primary Currency</label>
                  <select
                    className="w-full p-4 rounded-2xl border border-brand-earth/10 outline-none appearance-none bg-white"
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                  >
                    <option value="NGN">NGN (₦)</option>
                    <option value="TZS">TZS (TSh)</option>
                    <option value="USD">USD ($)</option>
                    <option value="KES">KES (KSh)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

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
