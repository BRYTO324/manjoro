'use client';
import { useState, useRef, useEffect, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, ArrowLeft, MoreVertical, Phone, Video, Image as ImageIcon, X, Maximize, Loader2, MessageSquare } from 'lucide-react';
import { chatApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

function MessagesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated } = useAuth();

  const [rooms, setRooms] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  // Load chat rooms
  useEffect(() => {
    if (!isAuthenticated) { setIsLoadingRooms(false); return; }
    chatApi.getRooms()
      .then((res) => {
        const raw = res?.data?.rooms ?? res?.data ?? res?.rooms ?? res;
        const data = Array.isArray(raw) ? raw : [];
        setRooms(data);
        // Auto-select first room or room from query param
        const targetUserId = searchParams.get('userId');
        if (targetUserId && data.length > 0) {
          const match = data.find(r => r.participants?.some(p => p.id === targetUserId));
          if (match) setSelectedRoom(match);
          else setSelectedRoom(data[0]);
        } else if (data.length > 0) {
          setSelectedRoom(data[0]);
        }
      })
      .catch(() => setRooms([]))
      .finally(() => setIsLoadingRooms(false));
  }, [isAuthenticated]);

  // Load messages when room changes
  useEffect(() => {
    if (!selectedRoom) return;
    setIsLoadingMessages(true);
    chatApi.getMessages(selectedRoom.id)
      .then((res) => {
        const raw = res?.data?.messages ?? res?.data ?? res?.messages ?? res;
        const data = Array.isArray(raw) ? raw : [];
        setMessages(data);
      })
      .catch(() => setMessages([]))
      .finally(() => setIsLoadingMessages(false));
  }, [selectedRoom]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!inputText.trim() && !selectedImage) return;
    if (!selectedRoom) return;

    const otherParticipant = selectedRoom.participants?.find(p => p.id !== user?.id);
    if (!otherParticipant) return;

    setIsSending(true);
    const optimistic = {
      id: Date.now().toString(),
      senderId: user?.id,
      text: inputText,
      timestamp: new Date().toISOString(),
      isMe: true,
    };
    setMessages(prev => [...prev, optimistic]);
    setInputText('');
    setSelectedImage(null);

    try {
      await chatApi.sendMessage(otherParticipant.id, inputText);
    } catch {
      // message already shown optimistically
    } finally {
      setIsSending(false);
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setSelectedImage(url);
    }
  };

  // Get the other participant's info for the header
  const getOtherParticipant = (room) => {
    if (!room?.participants) return { firstName: 'User', avatarUrl: null };
    return room.participants.find(p => p.id !== user?.id) || room.participants[0];
  };

  const currentParticipant = selectedRoom ? getOtherParticipant(selectedRoom) : null;

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-80px)] gap-4 text-brand-earth/40">
        <MessageSquare className="w-12 h-12" />
        <p className="font-serif text-xl">Sign in to view messages</p>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-5xl mx-auto h-[calc(100vh-80px)] flex border-x border-brand-earth/10 shadow-2xl"
    >
      {/* Rooms sidebar */}
      <div className={`w-full md:w-80 border-r border-brand-earth/10 flex flex-col bg-white ${selectedRoom ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-brand-earth/10 bg-brand-warm/30">
          <h2 className="font-serif text-xl text-brand-earth">Messages</h2>
        </div>
        <div className="flex-1 overflow-y-auto">
          {isLoadingRooms ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-brand-teal" />
            </div>
          ) : rooms.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-brand-earth/40 px-6 text-center">
              <MessageSquare className="w-10 h-10 mb-3" />
              <p className="text-sm font-medium">No conversations yet</p>
              <p className="text-xs mt-1">Book an experience to start chatting with guides and drivers</p>
            </div>
          ) : (
            rooms.map((room) => {
              const other = getOtherParticipant(room);
              const name = other?.firstName ? `${other.firstName} ${other.lastName || ''}`.trim() : 'User';
              return (
                <button
                  key={room.id}
                  onClick={() => setSelectedRoom(room)}
                  className={`w-full flex items-center space-x-3 p-4 hover:bg-brand-warm/30 transition-colors text-left border-b border-brand-earth/5 ${selectedRoom?.id === room.id ? 'bg-brand-teal/5 border-l-2 border-l-brand-teal' : ''}`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={other?.avatarUrl || `https://picsum.photos/seed/${other?.id}/100/100`}
                      className="w-10 h-10 rounded-full object-cover"
                      alt={name}
                    />
                    <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-brand-teal rounded-full border-2 border-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-brand-earth truncate">{name}</p>
                    <p className="text-[10px] text-brand-earth/40 truncate">{room.lastMessage?.text || 'Start a conversation'}</p>
                  </div>
                  {room.unreadCount > 0 && (
                    <span className="w-5 h-5 bg-brand-teal text-white text-[9px] font-bold rounded-full flex items-center justify-center shrink-0">
                      {room.unreadCount}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Chat area */}
      {selectedRoom ? (
        <div className={`flex-1 flex flex-col bg-white ${selectedRoom ? 'flex' : 'hidden md:flex'}`}>
          {/* Header */}
          <div className="p-4 border-b border-brand-earth/10 flex items-center justify-between bg-brand-warm/30">
            <div className="flex items-center space-x-4">
              <button onClick={() => setSelectedRoom(null)} className="md:hidden p-2 hover:bg-brand-earth/5 rounded-full">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="relative">
                <img
                  src={currentParticipant?.avatarUrl || `https://picsum.photos/seed/${currentParticipant?.id}/100/100`}
                  className="w-10 h-10 rounded-full object-cover"
                  alt="participant"
                />
                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-brand-teal rounded-full border-2 border-white" />
              </div>
              <div>
                <h3 className="font-bold text-sm">
                  {currentParticipant?.firstName
                    ? `${currentParticipant.firstName} ${currentParticipant.lastName || ''}`.trim()
                    : 'User'}
                </h3>
                <p className="text-[10px] uppercase font-bold tracking-widest text-brand-teal">Online</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button className="p-2 hover:bg-brand-earth/5 rounded-full text-brand-earth/60"><Phone className="w-4 h-4" /></button>
              <button className="p-2 hover:bg-brand-earth/5 rounded-full text-brand-earth/60"><Video className="w-4 h-4" /></button>
              <button className="p-2 hover:bg-brand-earth/5 rounded-full text-brand-earth/60"><MoreVertical className="w-4 h-4" /></button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#F8FAFF]">
            {isLoadingMessages ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-brand-teal" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-brand-earth/40">
                <MessageSquare className="w-10 h-10 mb-3" />
                <p className="text-sm">No messages yet. Say hello!</p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMe = msg.senderId === user?.id || msg.isMe;
                return (
                  <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[70%] px-4 py-3 rounded-2xl shadow-sm ${isMe ? 'bg-brand-earth text-white rounded-tr-none' : 'bg-white text-brand-earth rounded-tl-none'}`}>
                      {msg.mediaUrl && (
                        <div
                          onClick={() => router.push(`/media-viewer?src=${encodeURIComponent(msg.mediaUrl)}`)}
                          className="cursor-pointer hover:opacity-90 transition-opacity group relative mb-2"
                        >
                          <img src={msg.mediaUrl} alt="shared" className="rounded-xl max-w-full h-auto shadow-md" />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-xl flex items-center justify-center">
                            <Maximize className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg" />
                          </div>
                        </div>
                      )}
                      {msg.text && <p className="text-sm">{msg.text}</p>}
                      <p className={`text-[9px] mt-1 text-right opacity-50 ${isMe ? 'text-white' : 'text-brand-earth'}`}>
                        {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : msg.timestamp}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="p-4 border-t border-brand-earth/10 bg-white">
            <AnimatePresence>
              {selectedImage && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="mb-4 relative w-24 h-24"
                >
                  <img src={selectedImage} className="w-full h-full object-cover rounded-2xl shadow-lg border-2 border-brand-teal" alt="preview" />
                  <button onClick={() => setSelectedImage(null)} className="absolute -top-2 -right-2 bg-brand-coral text-white p-1 rounded-full shadow-md">
                    <X className="w-3 h-3" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center space-x-2 md:space-x-4 bg-brand-warm/30 p-1.5 md:p-2 rounded-2xl">
              <input type="file" ref={fileInputRef} onChange={handleImageSelect} accept="image/*" className="hidden" />
              <button onClick={() => fileInputRef.current?.click()} className="p-2 md:p-3 text-brand-earth/40 hover:text-brand-teal transition-colors shrink-0">
                <ImageIcon className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                placeholder="Type your message..."
                className="flex-1 bg-transparent border-none outline-none px-2 md:px-4 py-2 text-sm min-w-0"
              />
              <button
                onClick={handleSend}
                disabled={(!inputText.trim() && !selectedImage) || isSending}
                className="p-2.5 md:p-3 bg-brand-earth text-white rounded-xl shadow-lg hover:bg-brand-earth/90 transition-all disabled:opacity-20 shrink-0"
              >
                {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 items-center justify-center bg-[#F8FAFF] text-brand-earth/40 flex-col gap-4">
          <MessageSquare className="w-12 h-12" />
          <p className="font-serif text-xl">Select a conversation</p>
        </div>
      )}
    </motion.div>
  );
}

export default function Messages() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-[calc(100vh-80px)]"><Loader2 className="w-8 h-8 animate-spin text-brand-teal" /></div>}>
      <MessagesContent />
    </Suspense>
  );
}
